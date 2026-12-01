import { useEffect, useState } from 'react'
import { DependencyIndex } from '../dependencies'
import type { WorkbookAdapter } from '../workbook/adapter'
import { compare, LatestComparison, traceChanges } from './engine'
import type { Change, Frame } from './engine'

export interface ImpactTrace { path: string[]; root: Change['cell'] }
export function Inspector({ adapter, baseline, onTrace }: {
  adapter: WorkbookAdapter; baseline: Frame; onTrace: (trace: ImpactTrace | null) => void
}) {
  const [rows, setRows] = useState<Change[]>([])
  const [paths, setPaths] = useState(new Map<string, string[]>())
  const [message, setMessage] = useState('Checking results…')
  const [retry, setRetry] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const generation = new LatestComparison()
    let timer: ReturnType<typeof setTimeout>
    function schedule() {
      const token = generation.invalidate()
      clearTimeout(timer)
      setMessage('Checking results…')
      setFailed(false)
      onTrace(null)
      timer = setTimeout(async () => {
        try {
          await adapter.settled()
          if (!generation.current(token)) return
          const changes = compare(baseline, adapter.observeCells())
          let explanations = new Map<string, string[]>()
          let notice = ''
          if (changes.length) {
            try { explanations = traceChanges(new DependencyIndex(await adapter.dependencyData()), changes) }
            catch { notice = ' Reference paths unavailable.' }
          }
          if (!generation.current(token)) return
          setRows(changes)
          setPaths(explanations)
          setMessage(changes.length ? changes.length + ' changed cells.' + notice : 'Matches opening baseline.')
        } catch (error) {
          if (generation.current(token)) { setMessage(String(error)); setFailed(true) }
        }
      }, 100)
    }
    const unsubscribe = adapter.subscribe(event => {
      if (event.kind === 'edit' || event.kind === 'start' || event.kind === 'applied') schedule()
    })
    schedule()
    return () => { generation.invalidate(); clearTimeout(timer); unsubscribe() }
  }, [adapter, baseline, retry, onTrace])
  return <section className="impact-panel" aria-label="Impact Inspector">
    <h2>Impact Inspector</h2><p role="status">{message}</p>
    {failed && <button onClick={() => setRetry(n => n + 1)}>Retry comparison</button>}
    {!failed && message !== 'Checking results…' && rows.slice(0,100).map(row => {
      const path = paths.get(row.cell.id)
      const origin = path && rows.find(change => change.cell.id === path[0])
      return <article key={row.cell.id} aria-label={row.cell.sheetName + '!' + row.cell.address}>
        <strong>{row.cell.sheetName}!{row.cell.address}</strong>
        <p>{row.valueChanged ? 'Value changed' : 'Formula changed; value held'}</p>
        <p>Baseline {row.before?.display || 'Blank'} → Current {row.after?.display || 'Blank'}</p>
        {row.difference !== null && <p>Difference {row.difference.toLocaleString()} · {row.percent === null ? 'Percentage unavailable' : row.percent.toLocaleString(undefined,{maximumFractionDigits:2}) + '%'}</p>}
        {(row.formulaChanged || row.after?.error || row.before?.error) && <p><code>{row.before?.formula || 'Literal'} → {row.after?.formula || 'Literal'}</code></p>}
        {row.after?.error && <p>Formula returned {row.after.display}</p>}
        {origin && path ? <button onClick={() => onTrace({path, root:origin.cell})}>May depend on {origin.cell.sheetName}!{origin.cell.address} · Show path</button> :
          <p>{row.cell.formula ? 'No verified path in this view.' : 'Direct workbook change'}</p>}
      </article>
    })}
    {rows.length > 100 && message !== 'Checking results…' && <p>Showing the first 100 changes.</p>}
  </section>
}
