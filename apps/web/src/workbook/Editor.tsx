import { useEffect, useRef, useState } from 'react'
import { WorkbookAdapter } from './adapter'
import type { CellObservation } from './adapter'
import { createDemoWorkbook, metrics } from './demo'
import type { Project, Revision } from '../projects-api'
import { Link } from '@tanstack/react-router'
import { useProjectSave } from './useProjectSave'

declare global {
  interface Window { rippleEditor?: WorkbookAdapter }
}

export function Editor({ saved }: { saved?: { project: Project; revision: Revision | null } }) {
  const host = useRef<HTMLDivElement>(null)
  const adapter = useRef<WorkbookAdapter | null>(null)
  const initialWorkbook = useRef(saved?.revision?.snapshot.workbook ?? createDemoWorkbook())
  const generation = useRef(0)
  const initialized = useRef(false)
  const saving = useProjectSave(adapter, generation, saved?.project)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState('Loading workbook…')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<CellObservation | null>(null)
  const [values, setValues] = useState<Array<CellObservation>>([])

  useEffect(() => {
    let cancelled = false
    let instance: WorkbookAdapter | undefined
    let unsubscribe: (() => void) | undefined
    let revision = 0
    async function refresh() {
      const token = ++revision
      try {
        await instance?.settled()
        if (cancelled || token !== revision || !instance) return
        const selection = instance.getSelected()
        setSelected(selection ? instance.read(selection) : null)
        setValues(metrics.map(metric => instance!.read(metric)))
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
        if (import.meta.env.DEV) window.rippleEditor = instance
        unsubscribe = instance.subscribe(event => {
          if (event.kind === 'edit' && !event.calculationWrite && initialized.current) generation.current++
          if (event.kind === 'edit' || event.kind === 'start') setStatus('Calculating…')
          void refresh()
        })
        void instance.settled().then(() => {
          if (!cancelled) { initialized.current = true; instance?.select(metrics[0]); void refresh() }
        }).catch(cause => { if (!cancelled) setError(String(cause)) })
      } catch (cause) { container.remove(); setError(String(cause)) }
    })
    return () => {
      cancelled = true
      unsubscribe?.()
      instance?.dispose()
      if (window.rippleEditor === instance) delete window.rippleEditor
      adapter.current = null
    }
  }, [attempt])

  return <section className="workbook-page">
    <div className="workbook-toolbar">
      <div><h1>{saving.project?.name ?? 'Acquisition & runway'}</h1><p>{status}</p></div>
      <div className="workbook-actions">
        {!saving.nameLocked && <label className="project-name">Project name<input maxLength={120} value={saving.name} onChange={event => saving.setName(event.target.value)} /></label>}
        <span role="status" data-testid="save-status">{saving.busy ? 'Saving revision…' : saving.project?.headRevisionId ? 'Revision ' + saving.project.revisionNumber + ' saved' + (saving.dirty ? ' · Unsaved changes' : '') : 'Unsaved workbook'}</span>
        <button disabled={!ready || saving.busy || Boolean(saving.error) || !saving.name.trim()} onClick={saving.save}>Save revision</button>
        {saving.project?.headRevisionId && <Link to="/projects/$projectId" params={{ projectId: saving.project.id }}>Open saved project</Link>}
      </div>
    </div>
    {saving.error && <div role="alert" className="workbook-error"><p>{saving.error.message}</p><p>Your open workbook is retained. {saving.project?.headRevisionId ? 'Last saved revision ' + saving.project.revisionNumber + '.' : 'The first revision has not been confirmed.'}</p>
      {saving.conflict ? <><p>Review the latest saved workbook in a new tab, or save your edits as a new project.</p>
        <Link to="/projects/$projectId" params={{ projectId: saving.projectId }} target="_blank" rel="noopener">Review saved project</Link>
        <button disabled={saving.busy} onClick={saving.saveCopy}>Save as new project</button></>
        : <button disabled={saving.busy} onClick={saving.save}>Retry save</button>}
    </div>}
    {error && <div role="alert" className="workbook-error">{error}<button onClick={() => { setError(''); setReady(false); setAttempt(value => value + 1) }}>Reload demo</button></div>}
    <div className="workbook-layout">
      <div className="workbook-host" ref={host} aria-label="Spreadsheet editor" />
      <aside className="workbook-context">
        <h2>Model outputs</h2><p>Edit CAC in Cost Inputs!B4.</p>
        <dl>{metrics.map((metric, index) => <div key={metric.label}>
          <dt><button onClick={() => adapter.current?.select(metric)} disabled={!ready}>{metric.label}</button></dt>
          <dd data-testid={'metric-' + metric.label}>{status === 'Calculating…' ? 'Calculating…' : values[index]?.display || '—'}</dd>
        </div>)}</dl>
        {import.meta.env.DEV && <div className="diagnostics">
          <h2>Developer diagnostics</h2>
          <p data-testid="selected-address">{selected ? selected.sheetName + '!' + selected.address : 'Select a cell'}</p>
          <pre data-testid="selected-formula">{selected?.formula || 'Literal cell'}</pre>
          <p data-testid="selected-value">Value {String(selected?.value ?? 'empty')}</p>
        </div>}
      </aside>
    </div>
  </section>
}
