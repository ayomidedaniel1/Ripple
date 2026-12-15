import { demoOnly } from '../release'
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'motion/react'
import { Bar, BarChart, Line, LineChart, ResponsiveContainer, XAxis, YAxis, CartesianGrid, ReferenceLine } from 'recharts'
import { request, ApiFailure } from '../projects-api'
import type { WorkbookAdapter } from '../workbook/adapter'
import type { Frame } from '../impact/engine'
import { LatestComparison } from '../impact/engine'
import { addresses, maximumPins, movePin, resolvePin } from './model'
import type { CanvasConfig, CanvasSave, Pin, PinResult } from './model'
import { comparisonDomain } from './chart'

const emptyPins: Array<Pin> = []
export function ImpactCanvas({ inert = false, adapter, baseline, projectId, baselineLabel, currentLabel, onDirty, onNavigate }: {
  inert?: boolean; adapter: WorkbookAdapter; baseline: Frame; projectId?: string; baselineLabel: string; currentLabel: string
  onNavigate?: (reference: { sheetId: string; address: string }) => void
  onDirty: (dirty: boolean) => void
}) {
  const client = useQueryClient()
  const key = ['impact-canvas', projectId]
  const saved = useQuery({
    queryKey: key, enabled: Boolean(projectId),
    queryFn: ({ signal }) => request<CanvasConfig>('/projects/' + projectId + '/canvas', { signal }),
    staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false,
  })
  const [draft, setDraft] = useState<Array<Pin> | null>(null)
  const pins = draft ?? saved.data?.pins ?? emptyPins
  const [message, setMessage] = useState('')
  const [selection, setSelection] = useState(adapter.getSelected())
  const [view, setView] = useState<Pin['view']>('metric')
  const [results, setResults] = useState<Array<PinResult>>([])
  const [resolvedPins, setResolvedPins] = useState<Array<Pin> | null>(null)
  const [checking, setChecking] = useState(true)
  const [calculationError, setCalculationError] = useState('')
  const [retry, setRetry] = useState(0)
  const [review, setReview] = useState<CanvasConfig | null>(null)
  const reduced = useReducedMotion()
  useEffect(() => { onDirty(draft !== null); return () => onDirty(false) }, [draft, onDirty])
  useEffect(() => adapter.subscribe(event => {
    if (event.kind === 'selection') setSelection(adapter.getSelected())
  }), [adapter])
  useEffect(() => {
    const generation = new LatestComparison()
    let timer: ReturnType<typeof setTimeout>
    function schedule() {
      const token = generation.invalidate()
      clearTimeout(timer)
      setChecking(true)
      setCalculationError('')
      timer = setTimeout(async () => {
        try {
          await adapter.settled()
          if (!generation.current(token)) return
          const next = pins.map(pin => resolvePin(pin, adapter, baseline))
          if (generation.current(token)) { setResults(next); setResolvedPins(pins); setChecking(false) }
        } catch (error) {
          if (generation.current(token)) { setCalculationError(String(error)); setChecking(false) }
        }
      }, 100)
    }
    const unsubscribe = adapter.subscribe(event => {
      if (event.kind === 'edit' || event.kind === 'start' || event.kind === 'applied') schedule()
    })
    schedule()
    return () => { generation.invalidate(); clearTimeout(timer); unsubscribe() }
  }, [adapter, baseline, pins, retry])
  const save = useMutation({
    mutationFn: (body: CanvasSave) => request<CanvasConfig>('/projects/' + projectId + '/canvas', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: config => { client.setQueryData(key, config); setDraft(null); setReview(null); setMessage('Canvas saved.') },
  })
  const loading = Boolean(projectId) && saved.isPending
  const disabled = loading || save.isPending
  function pinSelection() {
    try {
      if (!selection) throw new Error('Select a source cell or range in the workbook first.')
      if (pins.length >= maximumPins) throw new Error('This canvas supports up to 12 pins. Remove a pin before adding another.')
      const cells = addresses(selection.address.replaceAll('$', '').toUpperCase())
      const address = cells.length === 1 ? cells[0].address : cells[0].address + ':' + cells[cells.length - 1].address
      const first = adapter.read({ sheetId: selection.sheetId, address: cells[0].address })
      const pin: Pin = { id: crypto.randomUUID(), workbookId: adapter.workbookId(), sheetId: selection.sheetId,
        address, title: first.sheetName + '!' + address, view }
      const result = resolvePin(pin, adapter, baseline)
      if (result.issue) throw new Error(result.issue)
      if (pins.some(p => p.workbookId === pin.workbookId && p.sheetId === pin.sheetId && p.address === pin.address && p.view === view))
        throw new Error('That source and view are already pinned.')
      setDraft([...pins, pin]); setMessage(demoOnly ? 'Pin added for this session.' : 'Pin added. Save canvas to keep it after reload.')
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)) }
  }
  function update(index: number, patch: Partial<Pin>) {
    setDraft(pins.map((pin, i) => i === index ? { ...pin, ...patch } : pin))
  }
  async function inspectSaved() {
    try { setReview(await request<CanvasConfig>('/projects/' + projectId + '/canvas')) }
    catch (error) { setMessage(String(error)) }
  }
  return <section inert={inert} id="impact-canvas" className="impact-canvas" aria-label="Impact Canvas">
    <div className="canvas-heading">
      <div><h2>Impact Canvas</h2><p>{baselineLabel} compared with {currentLabel}. Sources follow sheet IDs and cell addresses.</p></div>
      <div className="canvas-actions">
        {demoOnly ? <span>Session only</span> : <>
        <span role="status">{loading ? 'Loading canvas layout…' : saved.isError ? 'Saved layout unavailable' : save.isPending ? 'Saving canvas…' : draft !== null ? 'Unsaved canvas layout' : projectId ? 'Canvas layout saved' : 'Preview only · save a project to keep pins'}</span>
        <button disabled={disabled || !projectId || !saved.data || draft === null} onClick={() => save.mutate({ expectedVersion: saved.data!.version, schemaVersion: 1, pins })}>Save canvas</button></>}
      </div>
    </div>
    <div className="canvas-composer">
      <p>Selected source: <strong>{selection ? selection.address : 'No selection'}</strong></p>
      <label>Pin view <select value={view} onChange={event => setView(event.target.value as Pin['view'])}>
        <option value="metric">Metric</option><option value="bar">Bar comparison</option><option value="line">Line series</option>
      </select></label>
      <button disabled={disabled || checking || !selection || pins.length >= maximumPins} onClick={pinSelection}>Pin selected cells</button>
      <p>Up to 12 pins. One cell for a metric; one row or column of up to 60 numeric cells for charts. Lines follow cell order, not time. Choose cells with compatible units.</p>
    </div>
    {message && <p role="status">{message}</p>}
    {loading && <p role="status">Loading saved canvas…</p>}
    {saved.isError && <p role="alert">Could not load canvas. {saved.error.message} <button onClick={() => void saved.refetch()}>Retry loading canvas</button></p>}
    {save.error && <div role="alert"><p>{save.error.message} Your local pins remain open.</p>
      {save.error instanceof ApiFailure && save.error.status === 409
        ? <button onClick={() => void inspectSaved()}>Review saved layout</button>
        : <button disabled={save.isPending} onClick={() => save.variables && save.mutate(save.variables)}>Retry canvas save</button>}
    </div>}
    {review && <div className="canvas-review"><h3>Saved layout · version {review.version}</h3>
      <p>{review.pins.map(pin => pin.title + ' (' + pin.address + ')').join(', ') || 'No pins'}</p>
      <button onClick={() => { client.setQueryData(key, review); setDraft(null); setReview(null); save.reset() }}>Replace local layout with saved layout</button>
      <button onClick={() => setReview(null)}>Keep local layout</button>
    </div>}
    {!loading && !saved.isError && pins.length === 0 && <div className="canvas-empty"><h3>Keep the outcomes in view.</h3><p>Select Profit in the workbook, then pin it here. Add a bar comparison to see the effect of your next CAC edit.</p></div>}
    {pins.length > 0 && <p role="status">{calculationError || (checking ? 'Calculating pinned results…' : 'Pinned results reflect settled workbook values.')}</p>}
    {calculationError && <button onClick={() => setRetry(n => n + 1)}>Retry pinned results</button>}
    <div className="canvas-grid">
      {pins.map((pin, index) => <motion.article key={pin.id} className="canvas-card" aria-label={pin.title}
        initial={reduced ? false : { opacity: 0.7 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : 0.12 }}>
        <div className="canvas-card-heading"><h3>{pin.title}</h3><button disabled={disabled} aria-label={'Remove ' + pin.title} onClick={() => setDraft(pins.filter(p => p.id !== pin.id))}>Remove</button></div>
        <p className="canvas-source">{results[index]?.sheetName ? results[index].sheetName : 'Sheet ID ' + pin.sheetId}!{pin.address}</p>
        <div className="canvas-actions">
          <button disabled={!results[index]?.sheetName} onClick={() => (onNavigate ?? (ref => adapter.navigate(ref)))(pin)}>Show in sheet</button>
          <button disabled={disabled || index === 0} aria-label={'Move ' + pin.title + ' earlier'} onClick={() => setDraft(movePin(pins, index, -1))}>Move earlier</button>
          <button disabled={disabled || index === pins.length - 1} aria-label={'Move ' + pin.title + ' later'} onClick={() => setDraft(movePin(pins, index, 1))}>Move later</button>
          <label>View <select aria-label={'View for ' + pin.title} disabled={disabled} value={pin.view} onChange={event => update(index, { view: event.target.value as Pin['view'] })}>
            <option value="metric" disabled={addresses(pin.address).length !== 1}>Metric</option>
            <option value="bar">Bar comparison</option><option value="line" disabled={addresses(pin.address).length < 2}>Line series</option>
          </select></label>
        </div>
        {calculationError ? <p>Current values unavailable.</p> : checking || resolvedPins !== pins ? <p>Waiting for settled values…</p> :
          results[index] && <PinContent pin={pin} result={results[index]} baselineLabel={baselineLabel} currentLabel={currentLabel} />}
      </motion.article>)}
    </div>
    {!demoOnly && <p className="canvas-note">Layout is shared across this project's scenarios. Save workbook edits separately. Inserting or deleting rows can change what an address refers to; review pins after structural edits.</p>}
  </section>
}

export function PinContent({ pin, result, baselineLabel, currentLabel }: {
  pin: Pin; result: PinResult; baselineLabel: string; currentLabel: string
}) {
  const description = useMemo(() => result.points.map(p => p.address + ': baseline ' + p.before + ', current ' + p.after).join('; '), [result])
  const chart = pin.view !== 'metric' && !result.issue && result.points.length > 0
  return <>
    {result.issue && <p role="status">{result.issue}</p>}
    {pin.view === 'metric' && result.points[0] && <p className="canvas-value">{result.points[0].after}</p>}
    {chart && <figure><div role="img" aria-label={pin.title + '. ' + description} className="canvas-chart">
      <div aria-hidden="true" style={{ width: '100%', height: '100%' }}>
        <ResponsiveContainer width="100%" height="100%">
          {pin.view === 'bar' ? <BarChart data={result.points} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="#d9ddd5" /><XAxis dataKey="address" /><YAxis width={65} domain={comparisonDomain} tickFormatter={n => Number(n).toLocaleString()} /><ReferenceLine y={0} stroke="#737d73" />
            <Bar dataKey="baseline" name="Baseline" fill="#59695d" isAnimationActive={false} />
            <Bar dataKey="current" name="Current" fill="#a63a0c" isAnimationActive={false} />
          </BarChart> : <LineChart data={result.points} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="#d9ddd5" /><XAxis dataKey="address" /><YAxis width={65} /><ReferenceLine y={0} stroke="#737d73" />
            <Line dataKey="baseline" name="Baseline" stroke="#59695d" strokeDasharray="5 3" strokeWidth={2} isAnimationActive={false} connectNulls={false} />
            <Line dataKey="current" name="Current" stroke="#a63a0c" strokeWidth={2} isAnimationActive={false} connectNulls={false} />
          </LineChart>}
        </ResponsiveContainer>
      </div>
    </div><figcaption>Green / dashed: baseline. Orange / solid: current. Missing numeric baseline values are omitted, never zero-filled.</figcaption></figure>}
    {result.points.length > 0 && <div className="canvas-table"><table>
      <caption>{pin.title} · {baselineLabel} vs {currentLabel}</caption>
      <thead><tr><th scope="col">Cell</th><th scope="col">Baseline</th><th scope="col">Current</th><th scope="col">Difference</th></tr></thead>
      <tbody>{result.points.map(point => <tr key={point.address}><th scope="row">{point.address}</th><td>{point.before}</td><td>{point.after}</td><td>{point.difference === null ? 'Not numeric' : point.difference.toLocaleString(undefined, { maximumFractionDigits: 4 })}</td></tr>)}</tbody>
    </table></div>}
  </>
}
