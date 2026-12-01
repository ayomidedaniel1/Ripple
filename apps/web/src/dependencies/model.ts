export interface CellPosition { workbookId: string; sheetId: string; row: number; column: number }
export interface ReferenceRange {
  sheetId: string
  startRow: number
  endRow: number
  startColumn: number
  endColumn: number
}
export interface FormulaSource extends CellPosition {
  formula: string
  references: Array<ReferenceRange>
  available: boolean
}
export interface DependencyData {
  workbookId: string
  sheets: Array<{ id: string; name: string; rows: number; columns: number }>
  formulas: Array<FormulaSource>
}
export interface Coverage { complete: boolean; reasons: Array<string>; referenceCount: number }

export function columnName(column: number): string {
  let result = ''
  for (let value = column + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    result = String.fromCharCode(65 + (value - 1) % 26) + result
  }
  return result
}
export function rangeAddress(range: ReferenceRange): string {
  const first = columnName(range.startColumn) + (range.startRow + 1)
  const last = columnName(range.endColumn) + (range.endRow + 1)
  return first === last ? first : first + ':' + last
}
export function referenceId(workbookId: string, range: ReferenceRange): string {
  return JSON.stringify([workbookId, range.sheetId, rangeAddress(range)])
}
export function cellRange(cell: CellPosition): ReferenceRange {
  return { sheetId: cell.sheetId, startRow: cell.row, endRow: cell.row, startColumn: cell.column, endColumn: cell.column }
}
export function contains(range: ReferenceRange, cell: CellPosition): boolean {
  return range.sheetId === cell.sheetId && cell.row >= range.startRow && cell.row <= range.endRow
    && cell.column >= range.startColumn && cell.column <= range.endColumn
}
