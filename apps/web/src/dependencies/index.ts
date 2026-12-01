import { formulaCoverage } from './coverage'
import { cellRange, contains, rangeAddress, referenceId } from './model'
import type { CellPosition, Coverage, DependencyData, FormulaSource, ReferenceRange } from './model'

export interface DependencyNode {
  id: string
  reference: ReferenceRange
  address: string
  sheetName: string
  formula?: string
  coverage: Coverage
  range: boolean
}
export interface DependencyEdge { id: string; source: string; target: string; partial: boolean }
export interface Neighborhood {
  nodes: Array<DependencyNode>
  edges: Array<DependencyEdge>
  root: string
  cyclic: boolean
  truncated: boolean
  incompleteFormulas: number
}
interface IndexedFormula { source: FormulaSource; coverage: Coverage; references: Array<ReferenceRange> }

export class DependencyIndex {
  private readonly formulas = new Map<string, IndexedFormula>()
  private readonly inputs = new Map<string, ReferenceRange>()
  private readonly consumers = new Map<string, Set<string>>()
  private readonly sheets
  readonly incompleteFormulas: number

  constructor(private readonly data: DependencyData) {
    this.sheets = new Map(data.sheets.map(sheet => [sheet.id, sheet]))
    if (data.formulas.length > 2000) throw new Error('Dependency analysis is limited to 2,000 formulas.')
    let referenceCount = 0
    for (const source of data.formulas) {
      const coverage = formulaCoverage(source.formula)
      const references = new Map<string, ReferenceRange>()
      if (!source.available && coverage.referenceCount) coverage.reasons.push('The SDK returned no dependency tree.')
      for (const reference of source.references) {
        if (++referenceCount > 20_000) throw new Error('Dependency analysis is limited to 20,000 references.')
        const sheet = this.sheets.get(reference.sheetId)
        if (!sheet || ![reference.startRow, reference.endRow, reference.startColumn, reference.endColumn].every(Number.isInteger)
          || reference.startRow < 0 || reference.startColumn < 0 || reference.endRow < reference.startRow
          || reference.endColumn < reference.startColumn || reference.endRow >= sheet.rows || reference.endColumn >= sheet.columns) {
          coverage.reasons.push('A reference is unresolved or outside the current sheet.')
          continue
        }
        references.set(referenceId(data.workbookId, reference), reference)
      }
      if (coverage.referenceCount && references.size === 0) coverage.reasons.push('No static input ranges were resolved.')
      coverage.complete = coverage.reasons.length === 0
      const formulaId = referenceId(data.workbookId, cellRange(source))
      this.formulas.set(formulaId, { source, coverage, references: [...references.values()] })
      for (const [id, reference] of references) {
        this.inputs.set(id, reference)
        if (!this.consumers.has(id)) this.consumers.set(id, new Set())
        this.consumers.get(id)!.add(formulaId)
      }
    }
    this.incompleteFormulas = [...this.formulas.values()].filter(formula => !formula.coverage.complete).length
  }

  private node(reference: ReferenceRange): DependencyNode {
    const id = referenceId(this.data.workbookId, reference)
    const formula = this.formulas.get(id)
    return { id, reference, address: rangeAddress(reference), sheetName: this.sheets.get(reference.sheetId)?.name ?? reference.sheetId,
      formula: formula?.source.formula, coverage: formula?.coverage ?? { complete: true, reasons: [], referenceCount: 0 },
      range: reference.startRow !== reference.endRow || reference.startColumn !== reference.endColumn }
  }

  neighborhood(cell: CellPosition, direction: 'inputs' | 'dependents', maximumNodes = 60, maximumDepth = 4): Neighborhood {
    const rootRange = cellRange(cell)
    const root = referenceId(this.data.workbookId, rootRange)
    const nodes = new Map<string, DependencyNode>([[root, this.node(rootRange)]])
    const edges = new Map<string, DependencyEdge>()
    const queue = [{ reference: rootRange, depth: 0 }]
    const visited = new Set<string>()
    let truncated = false
    function link(source: string, target: string, partial: boolean) {
      const id = JSON.stringify([source, target])
      if (edges.size >= 120 && !edges.has(id)) { truncated = true; return }
      edges.set(id, { id, source, target, partial })
    }
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const { reference, depth } = queue[cursor]
      const current = referenceId(this.data.workbookId, reference)
      if (visited.has(current)) continue
      visited.add(current)
      const adjacent: Array<{ reference: ReferenceRange; partial: boolean }> = []
      const indexed = this.formulas.get(current)
      if (direction === 'inputs') {
        if (indexed) adjacent.push(...indexed.references.map(input => ({ reference: input, partial: !indexed.coverage.complete })))
        if (nodes.get(current)?.range) {
          for (const formula of this.formulas.values()) {
            if (contains(reference, formula.source)) adjacent.push({ reference: cellRange(formula.source), partial: !formula.coverage.complete })
          }
        }
      } else {
        for (const id of this.consumers.get(current) ?? []) {
          const formula = this.formulas.get(id)!
          adjacent.push({ reference: cellRange(formula.source), partial: !formula.coverage.complete })
        }
        if (!nodes.get(current)?.range) {
          for (const [id, input] of this.inputs) {
            if (id !== current && contains(input, { ...cell, sheetId: reference.sheetId, row: reference.startRow, column: reference.startColumn })) {
              adjacent.push({ reference: input, partial: false })
            }
          }
        }
      }
      for (const next of adjacent) {
        const id = referenceId(this.data.workbookId, next.reference)
        if (!nodes.has(id)) {
          if (depth >= maximumDepth || nodes.size >= maximumNodes) { truncated = true; continue }
          nodes.set(id, this.node(next.reference))
          queue.push({ reference: next.reference, depth: depth + 1 })
        }
        if (direction === 'inputs') link(id, current, next.partial)
        else link(current, id, next.partial)
      }
    }
    return { nodes: [...nodes.values()], edges: [...edges.values()], root, cyclic: hasCycle([...nodes.keys()], [...edges.values()]),
      truncated, incompleteFormulas: this.incompleteFormulas }
  }
}

export function hasCycle(nodes: Array<string>, edges: Array<DependencyEdge>): boolean {
  const outputs = new Map<string, Set<string>>()
  edges.forEach(edge => {
    if (!outputs.has(edge.source)) outputs.set(edge.source, new Set())
    outputs.get(edge.source)!.add(edge.target)
  })
  const active = new Set<string>()
  const visited = new Set<string>()
  function visit(node: string): boolean {
    if (active.has(node)) return true
    if (visited.has(node)) return false
    visited.add(node)
    active.add(node)
    for (const next of outputs.get(node) ?? []) if (visit(next)) return true
    active.delete(node)
    return false
  }
  return nodes.some(visit)
}
