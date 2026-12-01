import type { CellPosition } from '../dependencies/model'
import type { DependencyIndex } from '../dependencies'

export interface Observation extends CellPosition {
  id: string
  address: string
  sheetName: string
  formula: string
  value: string | number | boolean | null
  display: string
  error: boolean
}
export type Frame = ReadonlyMap<string, Readonly<Observation>>
export function compare(baseline: Frame, current: Frame) {
  const changes = []
  for (const id of new Set([...baseline.keys(), ...current.keys()])) {
    const before = baseline.get(id)
    const after = current.get(id)
    const a = before?.value ?? null
    const b = after?.value ?? null
    const formulaChanged = (before?.formula ?? '') !== (after?.formula ?? '')
    if (a === b && !formulaChanged && Boolean(before?.error) === Boolean(after?.error)) continue
    const difference = typeof a === 'number' && typeof b === 'number' ? b - a : null
    const percent = difference !== null && typeof a === 'number' && a !== 0 ? 100 * difference / Math.abs(a) : null
    changes.push({ cell: after ?? before!, before, after, formulaChanged, valueChanged: a !== b || Boolean(before?.error) !== Boolean(after?.error),
      difference: Number.isFinite(difference) ? difference : null, percent: Number.isFinite(percent) ? percent : null })
  }
  return changes
}
export type Change = ReturnType<typeof compare>[number]
export function traceChanges(index: DependencyIndex, changes: Change[]) {
  const paths = new Map<string, string[]>()
  for (const { cell } of changes.filter(c => !c.cell.formula || c.formulaChanged).slice(0, 32)) {
    const view = index.neighborhood(cell, 'dependents')
    const queue = [[cell.id]]
    const seen = new Set([cell.id])
    for (const path of queue) {
      for (const edge of view.edges) {
        if (edge.source !== path[path.length-1] || seen.has(edge.target)) continue
        seen.add(edge.target)
        const next = [...path, edge.target]
        queue.push(next)
        if (!paths.has(edge.target)) paths.set(edge.target, next)
      }
    }
  }
  return paths
}

// Invalidating immediately also cancels publication during the debounce interval.
export class LatestComparison {
  private version = 0
  invalidate() { return ++this.version }
  current(token: number) { return token === this.version }
}
