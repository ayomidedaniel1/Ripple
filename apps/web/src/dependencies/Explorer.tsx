import { useEffect, useMemo, useState } from 'react'
import { Controls, Handle, MarkerType, Position, ReactFlow, useReactFlow, useStore } from '@xyflow/react'
import type { Node, NodeProps, Edge } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { WorkbookAdapter } from '../workbook/adapter'
import { DependencyIndex } from './index'
import type { DependencyNode, Neighborhood } from './index'
import type { CellPosition, DependencyData } from './model'

type FlowNode = Node<{ cell: DependencyNode; navigate: (cell: DependencyNode) => void; highlight: (id: string | null) => void }>
function DependencyCard({ data }: NodeProps<FlowNode>) {
  const cell = data.cell
  return <>
    <Handle type="target" position={Position.Left} />
    <button className="dependency-card nodrag nopan" onClick={() => data.navigate(cell)}
      onFocus={() => data.highlight(cell.id)} onBlur={() => data.highlight(null)}
      onMouseEnter={() => data.highlight(cell.id)} onMouseLeave={() => data.highlight(null)}
      aria-label={'Go to ' + cell.sheetName + '!' + cell.address}>
      <span>{cell.sheetName}</span><strong>{cell.address}</strong>
      <small>{cell.range ? 'Range' : cell.formula ? cell.coverage.complete ? 'Static formula' : 'Incomplete formula' : 'Input cell'}</small>
    </button>
    <Handle type="source" position={Position.Right} />
  </>
}
const nodeTypes = { dependency: DependencyCard }

function FitGraph() {
  const { fitView } = useReactFlow()
  const width = useStore(state => state.width)
  const height = useStore(state => state.height)
  useEffect(() => {
    if (width > 0 && height > 0) void fitView({ minZoom: .1, maxZoom: 1, padding: .15 })
  }, [fitView, width, height])
  return null
}

function highlightedPath(view: Neighborhood, target: string): Set<string> {
  const queue = [{ node: view.root, path: [] as Array<string> }]
  const seen = new Set<string>()
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const item = queue[cursor]
    if (item.node === target) return new Set(item.path)
    if (seen.has(item.node)) continue
    seen.add(item.node)
    for (const edge of view.edges) {
      if (edge.source === item.node) queue.push({ node: edge.target, path: [...item.path, edge.id] })
      else if (edge.target === item.node) queue.push({ node: edge.source, path: [...item.path, edge.id] })
    }
  }
  return new Set()
}

function layout(view: Neighborhood, direction: 'inputs' | 'dependents'): Map<string, { x: number; y: number }> {
  const depths = new Map([[view.root, 0]])
  const queue = [view.root]
  for (let cursor = 0; cursor < queue.length; cursor++) {
    for (const edge of view.edges) {
      const next = direction === 'inputs' ? edge.target === queue[cursor] ? edge.source : null : edge.source === queue[cursor] ? edge.target : null
      if (next && !depths.has(next)) { depths.set(next, depths.get(queue[cursor])! + 1); queue.push(next) }
    }
  }
  const rows = new Map<number, number>()
  return new Map(view.nodes.map(node => {
    const depth = depths.get(node.id) ?? 0
    const row = rows.get(depth) ?? 0
    rows.set(depth, row + 1)
    return [node.id, { x: depth * (direction === 'inputs' ? -250 : 250), y: row * 110 }]
  }))
}

export function Explorer({ adapter, trace, onNavigate }: { onNavigate?: (reference: {sheetId: string; address: string}) => void; adapter: WorkbookAdapter; trace: import('../impact/Inspector').ImpactTrace | null }) {
  const [data, setData] = useState<DependencyData | null>(null)
  const [focus, setFocus] = useState<CellPosition | null>(null)
  const [revision, setRevision] = useState(0)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [direction, setDirection] = useState<'inputs' | 'dependents'>('dependents')
  const [highlight, setHighlight] = useState<string | null>(null)
  useEffect(() => {
    if (trace) {
      setDirection('dependents')
      adapter.select(trace.root)
    }
  }, [adapter, trace])
  useEffect(() => adapter.subscribe(event => {
    if (event.kind === 'selection' || (event.kind === 'edit' && !event.calculationWrite)) {
      setPhase('loading')
      setRevision(value => value + 1)
    }
  }), [adapter])
  useEffect(() => {
    let cancelled = false
    setPhase('loading')
    const timer = setTimeout(() => {
      void adapter.dependencyData().then(result => {
        if (cancelled) return
        setFocus(adapter.selectedPosition())
        setData(result)
        setPhase('ready')
      }).catch(cause => {
        if (!cancelled) { setError(String(cause)); setPhase('error') }
      })
    }, 180)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [adapter, revision])
  const prepared = useMemo(() => {
    try { return { index: data ? new DependencyIndex(data) : null, error: '' } }
    catch (cause) { return { index: null, error: String(cause) } }
  }, [data])
  const index = prepared.index
  const view = useMemo(() => index && focus ? index.neighborhood(focus, direction) : null, [index, focus, direction])
  function navigate(cell: DependencyNode) {
    try { (onNavigate ?? (ref => adapter.navigate(ref)))({ sheetId: cell.reference.sheetId, address: cell.address }) }
    catch (cause) { setError(String(cause)); setPhase('error') }
  }
  const positions = useMemo(() => view ? layout(view, direction) : new Map(), [view, direction])
  const emphasized = view ? highlightedPath(view, highlight ?? view.root) : new Set<string>()
  const nodes: Array<FlowNode> = view?.nodes.map(cell => ({
    id: cell.id, type: 'dependency', position: positions.get(cell.id)!, data: { cell, navigate, highlight: setHighlight },
    className: (cell.id === view.root ? 'focused ' : '') + (!cell.coverage.complete ? 'partial' : ''),
    width: 210, height: 90, style: { width: 210, height: 90 },
  })) ?? []
  if (trace && view?.root === trace.root.id) {
    for (let i = 1; i < trace.path.length; i++) emphasized.add(JSON.stringify([trace.path[i-1], trace.path[i]]))
  }
  const edges: Array<Edge> = view?.edges.map(edge => ({
    ...edge, type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#ff995f' },
    style: { stroke: emphasized.has(edge.id) ? '#ff995f' : '#869086', strokeWidth: emphasized.has(edge.id) ? 3 : 1.5, strokeDasharray: edge.partial ? '5 4' : undefined },
    ariaLabel: 'Dependency from ' + edge.source + ' to ' + edge.target,
  })) ?? []
  return <section className="dependency-explorer" aria-label="Dependency explorer" tabIndex={-1}>
    <div className="dependency-heading"><h2>Dependencies</h2><div role="group" aria-label="Dependency direction">
      <button aria-pressed={direction === 'inputs'} onClick={() => setDirection('inputs')}>Inputs</button>
      <button aria-pressed={direction === 'dependents'} onClick={() => setDirection('dependents')}>Dependents</button>
    </div></div>
    {phase === 'loading' && <p role="status">Checking workbook references…</p>}
    {(phase === 'error' || prepared.error) && <p role="alert">{prepared.error || error} <button onClick={() => setRevision(value => value + 1)}>Retry analysis</button></p>}
    {phase === 'ready' && !view && !prepared.error && <p>Select a cell to inspect its references.</p>}
    {phase === 'ready' && view && <>
      <p className="dependency-scope" role="status">{view.incompleteFormulas ? 'Incomplete workbook analysis · ' + view.incompleteFormulas + ' formulas need further verification.' : 'Static references checked.'} {view.truncated ? 'View limited to 60 nodes, 120 links and four steps.' : 'Showing up to four steps from the selected cell.'} {view.cyclic && 'Cycle detected in this view.'}</p>
      <div className="dependency-graph" data-testid="dependency-graph">
        <ReactFlow key={view.root + direction} nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView
          fitViewOptions={{ minZoom: .1, maxZoom: 1, padding: .15 }} minZoom={.1} maxZoom={2} nodesDraggable={false}
          nodesConnectable={false} nodesFocusable={false} edgesFocusable panOnDrag deleteKeyCode={null}
          colorMode="dark" proOptions={{ hideAttribution: false }}>
          <Controls showInteractive={false} />
          <FitGraph />
        </ReactFlow>
      </div>
      {view.edges.length === 0 && <p>No links found in checked scope.{view.incompleteFormulas > 0 && ' Dynamic formulas may add connections.'}</p>}
      <details className="dependency-identity"><summary>Selected node identity</summary><code>{view.root}</code></details>
      <details className="dependency-list" open><summary>References and coverage</summary><ul>
        {view.nodes.map(cell => <li key={cell.id}><button onClick={() => navigate(cell)}
          onFocus={() => setHighlight(cell.id)} onBlur={() => setHighlight(null)}>
          {cell.sheetName}!{cell.address}</button>
          {cell.formula && <><code>{cell.formula}</code><span>{cell.coverage.complete ? 'Static reference coverage' : cell.coverage.reasons.join(' ')}</span></>}
        </li>)}
      </ul></details>
    </>}
  </section>
}
