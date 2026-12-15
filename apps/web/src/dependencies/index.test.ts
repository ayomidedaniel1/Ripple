import { expect, test } from 'vitest'
import { formulaCoverage } from './coverage'
import { DependencyIndex } from './index'
import { cellRange, rangeAddress, referenceId } from './model'
import type { DependencyData, FormulaSource, ReferenceRange } from './model'

const position = { workbookId: 'book', sheetId: 's', row: 0, column: 0 }
function reference(row: number, column: number, sheetId = 's'): ReferenceRange {
  return { sheetId, startRow: row, endRow: row, startColumn: column, endColumn: column }
}
function formula(row: number, column: number, text: string, references: Array<ReferenceRange>): FormulaSource {
  return { ...position, row, column, formula: text, references, available: true }
}
function data(formulas: Array<FormulaSource>): DependencyData {
  return { workbookId: 'book', sheets: [{ id: 's', name: 'Main', rows: 1000, columns: 30 }, { id: 'quoted', name: "Cost 'EU' Inputs", rows: 1000, columns: 30 }], formulas }
}

test.each([
  '=A1+$B2+C$3+$D$4', "=SUM('Cost ''EU'' Inputs'!$A1:B$4,A1)+A1", '=IF(A1>0,MAX(B1,0),"Cash positive")',
  '=SUM(A1:A3)/2', '=ROUND(AVERAGE(A1,B1),2)', '=1E3+10%', '="INDIRECT(""A1"")"&A1',
])('recognizes the static grammar %s', expression => {
  expect(formulaCoverage(expression).complete).toBe(true)
})
test.each([
  '=INDIRECT("A1")', '=OFFSET(A1,0,1)', '=FILTER(A1:A4,B1:B4)', '=NOW()+A1', '=RAND()', '=Revenue*A1',
  '=[Other.xlsx]Sheet!A1', '=A1#', '=SUM({A1,B1})', '=SUM(A:A)', '=A1 B1', '=SUM(A1', '=A1+', '=XFE1',
  '=(A1,B1)', '=SUM(Table[Revenue])', '=@A1', "='Sheet1:Sheet3'!A1",
])('marks incomplete coverage %s', expression => {
  expect(formulaCoverage(expression).complete).toBe(false)
  expect(formulaCoverage(expression).reasons.length).toBeGreaterThan(0)
})

test('uses resolved SDK sheet identities and deduplicates absolute/mixed occurrences', () => {
  const source = formula(0, 1, "='Cost ''EU'' Inputs'!$A$1+'Cost ''EU'' Inputs'!A1", [reference(0, 0, 'quoted'), reference(0, 0, 'quoted')])
  const view = new DependencyIndex(data([source])).neighborhood({ ...position, column: 1 }, 'inputs')
  expect(view.edges).toHaveLength(1)
  expect(view.nodes.find(node => node.reference.sheetId === 'quoted')?.sheetName).toBe("Cost 'EU' Inputs")
  expect(view.nodes.every(node => JSON.parse(node.id)[0] === 'book')).toBe(true)
})

test('keeps ranges compressed and finds consumers for a cell inside the range', () => {
  const rectangle = { ...reference(0, 0), endRow: 999, endColumn: 1 }
  const index = new DependencyIndex(data([formula(0, 2, '=SUM(A1:B1000)', [rectangle])]))
  const view = index.neighborhood({ ...position, row: 499, column: 1 }, 'dependents')
  expect(view.nodes.map(node => node.address)).toEqual(['B500', 'A1:B1000', 'C1'])
  expect(view.nodes).toHaveLength(3)
  expect(view.edges).toHaveLength(2)
})

test('links formulas contained in ranges when investigating inputs', () => {
  const index = new DependencyIndex(data([
    formula(0, 0, '=D1', [reference(0, 3)]),
    formula(0, 2, '=SUM(A1:A2)', [{ ...reference(0, 0), endRow: 1 }]),
  ]))
  const view = index.neighborhood({ ...position, column: 2 }, 'inputs')
  expect(view.nodes.map(node => node.address)).toContain('D1')
})

test('finds cycles through range membership and terminates without duplicate nodes', () => {
  const view = new DependencyIndex(data([
    formula(0, 0, '=SUM(B1:B2)', [{ ...reference(0, 1), endRow: 1 }]),
    formula(0, 1, '=A1', [reference(0, 0)]),
  ])).neighborhood(position, 'inputs')
  expect(view.cyclic).toBe(true)
  expect(new Set(view.nodes.map(node => node.id)).size).toBe(view.nodes.length)
})

test('does not report unresolved or missing SDK trees as complete', () => {
  const unresolved = formula(0, 0, '=Missing!B1', [reference(0, 1, 'missing')])
  const missing = { ...formula(0, 1, '=A2', []), available: false }
  const view = new DependencyIndex(data([unresolved, missing])).neighborhood(position, 'inputs')
  expect(view.incompleteFormulas).toBe(2)
  expect(view.nodes[0].coverage.complete).toBe(false)
})

test('unsupported formulas make workbook coverage incomplete even when disconnected', () => {
  const index = new DependencyIndex(data([formula(2, 1, '=INDIRECT("A1")', [])]))
  const view = index.neighborhood(position, 'dependents')
  expect(view.edges).toHaveLength(0)
  expect(view.incompleteFormulas).toBe(1)
})

test('enforces depth and node budgets and does not render every formula', () => {
  const formulas = Array.from({ length: 500 }, (_, row) => formula(row + 1, 0, '=A' + (row + 1), [reference(row, 0)]))
  const index = new DependencyIndex(data(formulas))
  const view = index.neighborhood(position, 'dependents', 3, 4)
  expect(view.nodes).toHaveLength(3)
  expect(view.truncated).toBe(true)
  expect(() => new DependencyIndex(data(Array.from({ length: 2001 }, () => formulas[0])))).toThrow('2,000')
})

test('canonical identifiers and addresses preserve workbook and sheet identity', () => {
  expect(rangeAddress({ ...reference(0, 26), endRow: 1, endColumn: 27 })).toBe('AA1:AB2')
  expect(referenceId('book/one', cellRange(position))).not.toBe(referenceId('book', { ...reference(0, 0), sheetId: 'one/s' }))
})

test.each(["='[Other.xlsx]Cost Inputs'!A1", "=A1+'[Other.xlsx]O''Brien'!B3", "=A1+[Other.xlsx]Sheet!B3"])(
  'marks external references incomplete even when a local range resolves: %s', expression => {
    const local = expression.startsWith('=A1+')
    const source = formula(0, 1, expression, local ? [reference(0, 0)] : [])
    const view = new DependencyIndex(data([source])).neighborhood({ ...position, column: 1 }, 'inputs')
    expect(view.incompleteFormulas).toBe(1)
    expect(view.nodes.find(node => node.id === view.root)?.coverage.reasons.join(' ')).toMatch(/external/i)
    if (local) expect(view.edges).toMatchObject([{ partial: true }])
  },
)

test('bracketed text inside a string is not an external input', () => {
  expect(formulaCoverage('=A1&"[Sales.xlsx]Sheet!A1"').complete).toBe(true)
})
