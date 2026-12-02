import type { components } from '../api-schema'
import type { WorkbookAdapter, CellObservation } from '../workbook/adapter'
import type { Frame } from '../impact/engine'
import { columnName, referenceId } from '../dependencies/model'

export type Pin = components['schemas']['Pin']
export type CanvasConfig = components['schemas']['Canvas']
export type CanvasSave = components['schemas']['SaveCanvas']
export const maximumPins = 12
export const maximumPoints = 60

export function addresses(address: string): Array<{ address: string; row: number; column: number }> {
  const match = /^([A-Z]{1,3})([1-9]\d{0,6})(?::([A-Z]{1,3})([1-9]\d{0,6}))?$/.exec(address)
  if (!match) throw new Error('Select an A1 cell or one row/column range, such as B4:B8.')
  function column(value: string) { return [...value].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 }
  const firstColumn = column(match[1]), firstRow = Number(match[2]) - 1
  const lastColumn = column(match[3] ?? match[1]), lastRow = Number(match[4] ?? match[2]) - 1
  if (lastRow < firstRow || lastColumn < firstColumn || lastRow > 1048575 || lastColumn > 16383)
    throw new Error('Range is reversed or outside supported sheet limits.')
  if (firstRow !== lastRow && firstColumn !== lastColumn) throw new Error('Select a single row or column, not a rectangle.')
  const count = Math.max(lastRow - firstRow, lastColumn - firstColumn) + 1
  if (count > maximumPoints) throw new Error('Charts support at most 60 cells.')
  return Array.from({ length: count }, (_, i) => {
    const row = firstRow + (lastRow === firstRow ? 0 : i)
    const col = firstColumn + (lastColumn === firstColumn ? 0 : i)
    return { address: columnName(col) + (row + 1), row, column: col }
  })
}

export function numeric(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}
export function delta(before: number | null, after: number | null) {
  const difference = before === null || after === null ? null : after - before
  return difference !== null && Number.isFinite(difference) ? difference : null
}

type Reader = Pick<WorkbookAdapter, 'workbookId' | 'sheetDimensions' | 'read'>
export interface Point {
  address: string
  baseline: number | null
  current: number | null
  before: string
  after: string
  difference: number | null
  formula: string
}
export interface PinResult { sheetName: string; points: Array<Point>; issue: string | null }

export function resolvePin(pin: Pin, adapter: Reader, baseline: Frame): PinResult {
  try {
    if (pin.workbookId !== adapter.workbookId()) throw new Error('Source workbook is unavailable in this revision.')
    const dimensions = adapter.sheetDimensions(pin.sheetId)
    if (!dimensions) throw new Error('Source sheet is unavailable. Remove this pin or restore its sheet.')
    const cells = addresses(pin.address)
    if (pin.view === 'metric' && cells.length !== 1) throw new Error('Metric cards require one cell.')
    if (pin.view === 'line' && cells.length < 2) throw new Error('Line charts require two or more numeric cells.')
    let sheetName = ''
    const points = cells.map(cell => {
      if (cell.row >= dimensions.rows || cell.column >= dimensions.columns) throw new Error('Source range is outside the current sheet.')
      const current: CellObservation = adapter.read({ sheetId: pin.sheetId, address: cell.address })
      sheetName = current.sheetName
      const id = referenceId(pin.workbookId, { sheetId: pin.sheetId, startRow: cell.row, endRow: cell.row, startColumn: cell.column, endColumn: cell.column })
      const before = baseline.get(id)
      const a = before?.error ? null : numeric(before?.value)
      const b = numeric(current.value)
      return { address: cell.address, baseline: a, current: b, before: before?.display || 'Blank / absent',
        after: current.display || 'Blank', difference: delta(a, b), formula: current.formula }
    })
    const issue = pin.view !== 'metric' && points.some(p => p.current === null)
      ? 'Chart unavailable: every current cell must be numeric. Text, blank and formula-error cells are shown in the table.'
      : null
    return { sheetName, points, issue }
  } catch (error) { return { sheetName: '', points: [], issue: error instanceof Error ? error.message : String(error) } }
}

export function movePin(pins: Array<Pin>, index: number, offset: number): Array<Pin> {
  const target = index + offset
  if (target < 0 || target >= pins.length) return pins
  const next = [...pins]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}
