import { expect, test } from 'vitest'
import { compare, LatestComparison } from './engine'
import type { Observation } from './engine'
function frame(value: Observation['value'], formula = '', error = false) {
  return new Map([['a',{id:'a', sheetName:'Test', workbookId:'book', sheetId:'s', address:'A1',row:0,column:0,value,formula,error,display:String(value)}]])
}
test('negative baseline uses magnitude, zero has no percentage', () => {
  expect(compare(frame(-5),frame(-8))[0]).toMatchObject({difference:-3,percent:-60})
  expect(compare(frame(0),frame(8))[0].percent).toBeNull()
})
test('rollback and no-op have no changes, changed formulas retain equal results', () => {
  expect(compare(frame(4),frame(4))).toEqual([])
  expect(compare(frame(4),frame(4,'=2+2'))[0]).toMatchObject({formulaChanged:true,valueChanged:false})
})
test('errors and deleted independent cells have no numeric difference', () => {
  expect(compare(frame(1),frame('#DIV/0!','=1/0',true))[0]).toMatchObject({difference:null,after:{error:true}})
  expect(compare(frame(1),new Map())).toHaveLength(1)
})
test('two later edits invalidate an outstanding async read', async () => {
  const generation = new LatestComparison()
  const first = generation.invalidate()
  const pending = Promise.resolve().then(() => generation.current(first))
  generation.invalidate()
  const latest = generation.invalidate()
  expect(await pending).toBe(false)
  expect(generation.current(latest)).toBe(true)
})
