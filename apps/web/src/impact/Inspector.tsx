import { useEffect, useState } from 'react'
import { DependencyIndex } from '../dependencies'
import type { WorkbookAdapter } from '../workbook/adapter'
import { compare, LatestComparison, traceChanges } from './engine'
import type { Change, Frame } from './engine'

export interface ImpactTrace { path: string[]; root: Change['cell'] }
export function Inspector({ adapter, baseline, onTrace, onShowPath, onNavigate }: {
  onShowPath?: (trace: ImpactTrace) => void; onNavigate?: (reference: {sheetId: string; address: string}) => void
  adapter: WorkbookAdapter; baseline: Frame; onTrace: (trace: ImpactTrace | null) => void
}) {
  const [rows, setRows] = useState<Change[]>([])
  const [paths, setPaths] = useState(new Map<string, string[]>())
  const [sheetNames, setSheetNames] = useState(new Map<string, string>())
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
          let names = new Map<string, string>()
          if (changes.length) {
            try {
              const data = await adapter.dependencyData()
              names = new Map(data.sheets.map(sheet => [sheet.id, sheet.name]))
              explanations = traceChanges(new DependencyIndex(data), changes)
            }
            catch { notice = ' Reference paths unavailable.' }
          }
          if (!generation.current(token)) return
          setRows(changes)
          setPaths(explanations)
          setSheetNames(names)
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
        <strong>{row.cell.sheetName}!{row.cell.address}</strong><button onClick={()=> (onNavigate ?? (ref => adapter.navigate(ref)))(row.cell)}>Show changed cell in sheet</button>
        <p>{row.valueChanged ? 'Value changed' : 'Formula changed; value held'}</p>
        <p>Baseline {row.before?.display || 'Blank'} → Current {row.after?.display || 'Blank'}</p>
        {row.difference !== null && <p>Difference {row.difference.toLocaleString()} · {row.percent === null ? 'Percentage unavailable' : row.percent.toLocaleString(undefined,{maximumFractionDigits:2}) + '%'}</p>}
        {(row.formulaChanged || row.after?.error || row.before?.error) && <p><code>{row.before?.formula || 'Literal'} → {row.after?.formula || 'Literal'}</code></p>}
        {row.after?.error && <p>Formula returned error-like value {row.after.display}; verify the formula (text can resemble an error).</p>}
        {origin && path ? <><p>Possible path: {path.map(id => { const cell = baseline.get(id) ?? rows.find(change => change.cell.id === id)?.cell; if (cell) return cell.sheetName + '!' + cell.address; try { const parts: unknown = JSON.parse(id); return Array.isArray(parts) ? (sheetNames.get(String(parts[1])) ?? 'Sheet ID ' + String(parts[1])) + '!' + String(parts[2]) : id } catch { return id } }).join(' -> ')}</p><button onClick={() => (onShowPath ?? onTrace)({path, root:origin.cell})}>May depend on {origin.cell.sheetName}!{origin.cell.address} · Show path</button></> :
          <p>{row.cell.formula ? 'No verified path in this view.' : 'Direct workbook change'}</p>}
      </article>
    })}
    {rows.length > 100 && message !== 'Checking results…' && <p>Showing the first 100 changes.</p>}
  </section>
}
