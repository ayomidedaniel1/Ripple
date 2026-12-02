import { describe, expect, it, vi } from 'vitest'
import { addresses, delta, movePin, numeric, resolvePin } from './model'
import type { Pin } from './model'
import type { CellObservation } from '../workbook/adapter'
import type { Observation } from '../impact/engine'

const pin: Pin = { id:'pin', workbookId:'book', sheetId:'sheet', address:'B8', title:'Profit', view:'bar' }
function reader(value: CellObservation['value'] = -8000) {
  return { workbookId: () => 'book', sheetDimensions: () => ({ rows:100, columns:20 }),
    read: vi.fn(({ address }: { address:string }) => ({ address, sheetId:'sheet', sheetName:'Financials', formula:'=A1', value, display:String(value ?? ''), data:null })) }
}
const observation: Observation = { id:'["book","sheet","B8"]', workbookId:'book', sheetId:'sheet', address:'B8', row:7, column:1, sheetName:'Financials', formula:'=A1', value:-5000, display:'-5000', error:false }
const baseline = new Map([[observation.id, observation]])

describe('bounded canvas sources', () => {
  it.each(['A1:B2','A1:A61','B3:B2','A0','XFE1','A1048577','Sheet!A1','A:A','A1,B1','A1#'])('rejects %s before reading cells', address => {
    const adapter = reader()
    expect(resolvePin({ ...pin, address }, adapter, baseline).issue).toBeTruthy()
    expect(adapter.read).not.toHaveBeenCalled()
  })
  it('expands rows and columns in cell order and handles multi-letter columns', () => {
    expect(addresses('Z2:AB2').map(p => p.address)).toEqual(['Z2','AA2','AB2'])
    expect(addresses('B8:B10').map(p => p.row)).toEqual([7,8,9])
  })
  it('compares actual observations without calculating formulas', () => {
    const result = resolvePin(pin, reader(), baseline)
    expect(result.points[0]).toMatchObject({ baseline:-5000, current:-8000, difference:-3000 })
    expect(baseline.get(observation.id)).toEqual(observation)
  })
  it.each([null, '', 'text', '#DIV/0!', true, Infinity, NaN])('does not coerce incompatible chart data %s', value => {
    expect(numeric(value)).toBeNull()
    expect(resolvePin(pin,reader(value),baseline).issue).toContain('every current cell must be numeric')
  })
  it('allows text metrics, zero values and unavailable baseline without fake zeros', () => {
    expect(resolvePin({...pin,view:'metric'},reader('Ready'),new Map()).issue).toBeNull()
    expect(resolvePin(pin,reader(0),new Map()).points[0]).toMatchObject({ baseline:null,current:0,difference:null })
    expect(delta(0,-5)).toBe(-5)
    expect(delta(Number.MAX_VALUE,-Number.MAX_VALUE)).toBeNull()
  })
  it('marks workbook, deleted sheet and out-of-sheet references unavailable', () => {
    expect(resolvePin({...pin,workbookId:'other'},reader(),baseline).issue).toContain('workbook')
    expect(resolvePin(pin,{...reader(),sheetDimensions:()=>null},baseline).issue).toContain('sheet')
    expect(resolvePin({...pin,address:'B101'},reader(),baseline).issue).toContain('outside')
  })
  it('requires single-cell metrics and multi-point lines', () => {
    expect(resolvePin({...pin,view:'line'},reader(),baseline).issue).toContain('two or more')
    expect(resolvePin({...pin,view:'metric',address:'B8:B9'},reader(),baseline).issue).toContain('one cell')
  })
  it('bounds reads to at most 720 cells for 12 largest pins', () => {
    const adapter = reader(10)
    for (let i=0;i<12;i++) resolvePin({...pin,address:'A1:A60',view:'line'},adapter,baseline)
    expect(adapter.read).toHaveBeenCalledTimes(720)
  })
  it('reorders without mutating the saved configuration', () => {
    const second={...pin,id:'second'}
    const pins=[pin,second]
    expect(movePin(pins,0,1)).toEqual([second,pin])
    expect(pins).toEqual([pin,second])
    expect(movePin(pins,0,-1)).toBe(pins)
  })
})
