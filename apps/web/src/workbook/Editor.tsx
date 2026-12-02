import { useEffect, useRef, useState } from 'react'
import { WorkbookAdapter } from './adapter'
import type { CellObservation } from './adapter'
import { createDemoWorkbook, metrics } from './demo'
import type { Project, Revision } from '../projects-api'
import { Link } from '@tanstack/react-router'
import { useProjectSave } from './useProjectSave'
import { Explorer } from '../dependencies/Explorer'
import { Inspector } from '../impact/Inspector'
import type { ImpactTrace } from '../impact/Inspector'
import type { Frame } from '../impact/engine'
import { Scenarios } from '../scenarios'
import type { ScenarioSession } from '../scenarios'
import { ImpactCanvas } from '../canvas/ImpactCanvas'

declare global {
  interface Window { rippleEditor?: WorkbookAdapter }
}

export function Editor({ saved, scenario, onScenarioOpen, onScenarioClose }: { saved?: { project: Project; revision: Revision | null }; scenario?: ScenarioSession; onScenarioOpen?: (session:ScenarioSession)=>void; onScenarioClose?:()=>void }) {
  const host = useRef<HTMLDivElement>(null)
  const adapter = useRef<WorkbookAdapter | null>(null)
  const initialWorkbook = useRef(scenario?.base.snapshot.workbook ?? saved?.revision?.snapshot.workbook ?? createDemoWorkbook())
  const generation = useRef(0)
  const initialized = useRef(false)
  const saving = useProjectSave(adapter, generation, saved?.project)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState('Loading workbook…')
  const [ready, setReady] = useState(false)
  const [scenarioBusy, setScenarioBusy] = useState(false)
  const [canvasDirty, setCanvasDirty] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<CellObservation | null>(null)
  const [values, setValues] = useState<Array<CellObservation | null>>([])
  const [editor, setEditor] = useState<WorkbookAdapter | null>(null)
  const [baseline, setBaseline] = useState<Frame | null>(null)
  const [impactError, setImpactError] = useState('')
  const [trace, setTrace] = useState<ImpactTrace | null>(null)

  useEffect(() => {
    initialized.current = false
    setBaseline(null)
    setTrace(null)
    setImpactError('')
    let cancelled = false
    let instance: WorkbookAdapter | undefined
    let unsubscribe: (() => void) | undefined
    let openingTimeout: number | undefined
    let revision = 0
    async function refresh() {
      const token = ++revision
      try {
        await instance?.settled()
        if (cancelled || token !== revision || !instance || !initialized.current) return
        const selection = instance.getSelected()
        setSelected(selection ? instance.read(selection) : null)
        setValues(metrics.map(metric => instance!.hasSheet(metric.sheetId) ? instance!.read(metric) : null))
        setReady(true)
        setStatus('Calculated')
      } catch (cause) {
        if (!cancelled && token === revision) { setError(String(cause)); setReady(false) }
      }
    }
    // StrictMode's first setup is cancelled before it allocates an SDK instance.
    queueMicrotask(() => {
      if (cancelled || !host.current) return
      const container = document.createElement('div')
      container.className = 'univer-container'
      host.current.append(container)
      try {
        instance = new WorkbookAdapter(container, initialWorkbook.current)
        adapter.current = instance
        setEditor(instance)
        if (import.meta.env.DEV) window.rippleEditor = instance
        unsubscribe = instance.subscribe(event => {
          if (event.kind === 'edit' && !event.calculationWrite && initialized.current) generation.current++
          if (event.kind === 'edit' || event.kind === 'start') setStatus('Calculating…')
          void refresh()
        })
        // The SDK can report an idle session before forced opening calculation starts.
        let stopOpeningWait: (() => void) | undefined
        const hasFormulas = Object.values(initialWorkbook.current.sheets ?? {}).some(sheet =>
          Object.values(sheet.cellData ?? {}).some(row => Object.values(row).some(cell =>
            cell && typeof cell === 'object' && ('f' in cell || 'si' in cell))))
        const openingApplied = !hasFormulas ? Promise.resolve() : new Promise<void>(resolve => {
          stopOpeningWait = instance!.subscribe(event => {
            if (event.kind === 'applied') { stopOpeningWait?.(); resolve() }
          })
        })
        openingTimeout = window.setTimeout(() => {
          if (!cancelled && !initialized.current) setError('Opening calculation did not finish. Reload the workbook to retry.')
        }, 15000)
        void openingApplied.then(() => instance?.settled()).then(async () => {
          clearTimeout(openingTimeout)
          if (!cancelled && instance) {
            try { setBaseline(instance.observeCells()) } catch (cause) { setImpactError(String(cause)) }
            if (scenario) await instance.loadWorkbook(scenario.draft.snapshot)
            if (cancelled) return
            initialized.current = true
            if (instance.hasSheet(metrics[0].sheetId)) instance.select(metrics[0])
            void refresh()
          }
        }).catch(cause => { if (!cancelled) setError(String(cause)) })
      } catch (cause) { container.remove(); setError(String(cause)) }
    })
    return () => {
      cancelled = true
      clearTimeout(openingTimeout)
      unsubscribe?.()
      instance?.dispose()
      if (window.rippleEditor === instance) delete window.rippleEditor
      adapter.current = null
    }
  }, [attempt])

  return <section className="workbook-page">
    <div className="workbook-toolbar">
      <div><h1>{saving.project?.name ?? 'Acquisition & runway'}</h1><p>{status}</p></div>
      {!scenario && <div className="workbook-actions">
        {!saving.nameLocked && <label className="project-name">Project name<input maxLength={120} value={saving.name} onChange={event => saving.setName(event.target.value)} /></label>}
        <span role="status" data-testid="save-status">{saving.busy ? 'Saving revision…' : saving.project?.headRevisionId ? 'Revision ' + saving.project.revisionNumber + ' saved' + (saving.dirty ? ' · Unsaved changes' : '') : 'Unsaved workbook'}</span>
        <button disabled={!ready || saving.busy || Boolean(saving.error) || !saving.name.trim()} onClick={saving.save}>Save revision</button>
        {saving.project?.headRevisionId && <Link to="/projects/$projectId" params={{ projectId: saving.project.id }}>Open saved project</Link>}
      </div>}
    </div>
    {ready && <a className="canvas-jump" href="#impact-canvas">Impact Canvas</a>}
    {ready && saved && onScenarioOpen && onScenarioClose && <Scenarios project={saved.project} editor={editor} active={scenario} onOpen={onScenarioOpen} onClose={onScenarioClose} onBusy={setScenarioBusy} blocked={canvasDirty} />}
    {saving.error && <div role="alert" className="workbook-error"><p>{saving.error.message}</p><p>Your open workbook is retained. {saving.project?.headRevisionId ? 'Last saved revision ' + saving.project.revisionNumber + '.' : 'The first revision has not been confirmed.'}</p>
      {saving.conflict ? <><p>Review the latest saved workbook in a new tab, or save your edits as a new project.</p>
        <Link to="/projects/$projectId" params={{ projectId: saving.projectId }} target="_blank" rel="noopener">Review saved project</Link>
        <button disabled={saving.busy} onClick={saving.saveCopy}>Save as new project</button></>
        : <button disabled={saving.busy} onClick={saving.save}>Retry save</button>}
    </div>}
    {error && <div role="alert" className="workbook-error">{error}<button onClick={() => { setError(''); setReady(false); setAttempt(value => value + 1) }}>Reload demo</button></div>}
    <div className="workbook-layout" inert={scenarioBusy}>
      <div className="workbook-host" ref={host} style={{visibility: ready ? 'visible' : 'hidden'}} aria-label="Spreadsheet editor" />
      <aside className="workbook-context">
        <h2>Selected cell</h2>
        <p data-testid="selection-context">{selected ? selected.sheetName + '!' + selected.address : 'Select a cell'}</p>
        {selected && <><pre className="selected-formula">{selected.formula || 'Literal cell'}</pre><p>{selected.display}</p></>}
        <h2>Model outputs</h2><p>Edit CAC in Cost Inputs!B4.</p>
        <dl>{metrics.map((metric, index) => <div key={metric.label}>
          <dt><button onClick={() => adapter.current?.select(metric)} disabled={!ready || !values[index]}>{metric.label}</button></dt>
          <dd data-testid={'metric-' + metric.label}>{status === 'Calculating…' ? 'Calculating…' : values[index]?.display || '—'}</dd>
        </div>)}</dl>
        {editor && baseline && <Inspector adapter={editor} baseline={baseline} onTrace={setTrace} />}
        {impactError && <p role="alert">{impactError}</p>}
        {import.meta.env.DEV && <div className="diagnostics">
          <h2>Developer diagnostics</h2>
          <p data-testid="selected-address">{selected ? selected.sheetName + '!' + selected.address : 'Select a cell'}</p>
          <pre data-testid="selected-formula">{selected?.formula || 'Literal cell'}</pre>
          <p data-testid="selected-value">Value {String(selected?.value ?? 'empty')}</p>
        </div>}
      </aside>
      {editor && <Explorer key={attempt} adapter={editor} trace={trace} />}
    </div>
    {ready && editor && baseline && <ImpactCanvas adapter={editor} baseline={baseline} projectId={saving.project?.id}
      baselineLabel={scenario ? 'Baseline revision ' + scenario.base.revisionNumber : saved?.revision ? 'Baseline revision ' + saved.revision.revisionNumber : 'Opening demo baseline'}
      currentLabel={scenario ? 'Scenario: ' + scenario.draft.scenario.name : 'Current workbook'} onDirty={setCanvasDirty} />}
  </section>
}
