import { expect, test } from 'vitest'
import type { IWorkbookData } from '@univerjs/presets'
import { copySnapshot, sdkVersion } from './snapshot'
import { createDemoWorkbook } from './demo'

test('captured snapshots are detached and preserve formula text', () => {
  const original = { schemaVersion: 1 as const, univerVersion: sdkVersion, workbook: createDemoWorkbook() as IWorkbookData }
  const copy = copySnapshot(original)
  copy.workbook.sheets.inputs.cellData![3][1].v = 500
  expect(original.workbook.sheets.inputs.cellData![3][1].v).toBe(120)
  expect(copy.workbook.sheets.results.cellData![7][1].f).toBe('=B5-SUM(B6:B7)')
})
test('snapshot boundary rejects oversized payloads', () => {
  const workbook = createDemoWorkbook() as IWorkbookData
  workbook.name = 'x'.repeat(5 * 1024 * 1024)
  expect(() => copySnapshot({ schemaVersion: 1, univerVersion: sdkVersion, workbook })).toThrow('5 MiB')
})
test('snapshot validation rejects unresolved sheets before replacing a workbook', () => {
  const workbook = createDemoWorkbook() as IWorkbookData
  workbook.sheetOrder.push('missing-sheet')
  expect(() => copySnapshot({ schemaVersion: 1, univerVersion: sdkVersion, workbook })).toThrow('sheet identities')
})
