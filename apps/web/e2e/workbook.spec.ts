import { redoShortcut } from './environment'
import { copySelectedCell } from './clipboard'
import { expect, test } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import type { WorkbookAdapter } from '../src/workbook/adapter'
declare global { interface Window { rippleEditor?: WorkbookAdapter } }

test('native input editing recalculates cross-sheet metrics, history and snapshot restore', async ({ page }) => {
  await page.goto('/projects')
  await page.getByRole('link', { name: 'Open demo' }).click()
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  const range = await page.evaluate(() => {
    window.rippleEditor!.select({ sheetId: 'inputs', address: 'B4:B5' })
    return window.rippleEditor!.getSelected()
  })
  expect(range).toEqual({ sheetId: 'inputs', address: 'B4:B5' })
  expect(await page.locator('.univer-container').count()).toBe(1)
  const baseline = await page.evaluate(() => window.rippleEditor!.saveSnapshot())
  // Programmatic navigation is public Facade. The edit below uses native keyboard events.
  await page.evaluate(() => window.rippleEditor!.select({ sheetId: 'inputs', address: 'B4' }))
  await page.locator('.univer-container canvas').last().click({ position: { x: 400, y: 120 } })
  await page.keyboard.press('F2')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('150')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($8,000.00)')
  await expect(page.getByTestId('metric-Runway')).toHaveText('30.0 months')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  await page.keyboard.press(redoShortcut(process.platform))
  await expect(page.getByTestId('metric-Profit')).toHaveText('($8,000.00)')
  await page.evaluate(snapshot => window.rippleEditor!.loadWorkbook(snapshot), baseline)
  await expect(page.getByTestId('metric-CAC')).toHaveText('$120.00')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  const capture = await page.evaluate(async () => {
    const editor = window.rippleEditor!
    const baseline = await editor.saveSnapshot()
    const bytes = JSON.stringify(baseline)
    await Promise.all([
      editor.setValue({ sheetId: 'inputs', address: 'B4' }, 130),
      editor.setValue({ sheetId: 'inputs', address: 'B4' }, 180),
    ])
    const result = editor.read({ sheetId: 'results', address: 'B8' })
    await editor.loadWorkbook(baseline)
    return { value: result.value, unchanged: bytes === JSON.stringify(baseline), restored: editor.read({ sheetId: 'results', address: 'B8' }).value }
  })
  expect(capture).toEqual({ value: -11000, unchanged: true, restored: -5000 })
  await page.getByRole('button', { name: 'Profit', exact: true }).click()
  await expect(page.getByTestId('selected-formula')).toHaveText('=B5-SUM(B6:B7)')
  await page.screenshot({ path: '../../docs/evidence/prompt-04/editor-desktop.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: '../../docs/evidence/prompt-04/editor-mobile.png', fullPage: true })
  await page.getByRole('link', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'Leave without saving' }).click()
  await expect(page.locator('.univer-container')).toHaveCount(0)
  expect(await page.evaluate(() => window.rippleEditor)).toBeUndefined()
  await page.getByRole('link', { name: 'Open demo' }).click()
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  await expect(page.locator('.univer-container')).toHaveCount(1)
})

test('public dependency and result-applied APIs work for a bounded reference fixture', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/demo')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  const evidence = await page.evaluate(async () => {
    const editor = window.rippleEditor!
    const snapshot = await editor.saveSnapshot()
    snapshot.workbook.sheetOrder = ['inputs', 'summary']
    snapshot.workbook.sheets = {
      inputs: { ...snapshot.workbook.sheets.inputs, cellData: { 0: { 0: { v: 2 } }, 1: { 0: { v: 3 } } } },
      summary: { ...snapshot.workbook.sheets.results, id: 'summary', name: 'Summary', cellData: {
        0: { 1: { f: "=SUM('Cost Inputs'!$A$1:$A$2)" }, 2: { f: '=B1*2' }, 3: { v: 99 }, 4: { f: '=INDIRECT("B1")' } },
        1: { 1: { f: "='Cost Inputs'!$A1" } },
        2: { 1: { f: "='Cost Inputs'!$A2" } },
        3: { 0: { v: 0 }, 1: { v: true }, 2: { f: '=1/0' } },
      } },
    }
    await editor.loadWorkbook(snapshot)
    const events: Array<{ kind: string; generation: number }> = []
    const off = editor.subscribe(event => events.push(event))
    const before = editor.read({ sheetId: 'summary', address: 'C1' }).value
    const query = await editor.dependencies({ sheetId: 'summary', address: 'B1' })
    const consumers = await editor.dependencies({ sheetId: 'inputs', address: 'A1' })
    const nextHop = await editor.dependencies({ sheetId: 'summary', address: 'B1' })
    const empty = await editor.dependencies({ sheetId: 'summary', address: 'F1' })
    await editor.setValue({ sheetId: 'inputs', address: 'A1' }, 4)
    const after = editor.read({ sheetId: 'summary', address: 'C1' }).value
    await editor.renameSheet('inputs', 'Renamed Inputs')
    const renamed = editor.read({ sheetId: 'summary', address: 'B1' })
    off()
    const count = events.length
    await editor.setValue({ sheetId: 'inputs', address: 'A1' }, 4)
    return { before, after, renamed, query, consumers, nextHop, empty, events, unsubscribed: count === events.length,
      zero: editor.read({ sheetId: 'summary', address: 'A4' }).value,
      error: editor.read({ sheetId: 'summary', address: 'C4' }).value,
      mixed: editor.read({ sheetId: 'summary', address: 'B3' }).value }
  })
  expect(evidence.before).toBe(10)
  expect(evidence.after).toBe(14)
  expect(evidence.renamed.value).toBe(7)
  expect(evidence.renamed.formula).toContain('Renamed Inputs')
  expect(evidence.query.tree?.rangeList).toEqual(expect.arrayContaining([expect.objectContaining({ sheetId: 'inputs', range: expect.objectContaining({ startRow: 0, endRow: 1, startColumn: 0, endColumn: 0 }) })]))
  expect(evidence.consumers.dependents.some(tree => tree.column === 1 && tree.row === 0)).toBe(true)
  expect(evidence.consumers.dependents.some(tree => tree.column === 2 && tree.row === 0)).toBe(false)
  expect(evidence.nextHop.dependents.some(tree => tree.column === 2 && tree.row === 0)).toBe(true)
  expect(evidence.consumers.dependents.some(tree => tree.column === 3 && tree.row === 0)).toBe(false)
  expect(evidence.empty.tree).toBeUndefined()
  expect(evidence.unsubscribed).toBe(true)
  expect(evidence.events.map(event => event.kind)).toContain('applied')
  expect(evidence.zero).toBe(0)
  expect(evidence.error).toBe('#DIV/0!')
  expect(evidence.mixed).toBe(3)
  await page.evaluate(async () => {
    await window.rippleEditor!.setValue({ sheetId: 'summary', address: 'B3' }, '')
    window.rippleEditor!.select({ sheetId: 'summary', address: 'B2' })
  })
  await page.locator('.univer-container canvas').last().click({ position: { x: 400, y: 64 } })
  await copySelectedCell(page, '4')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ControlOrMeta+v')
  await expect.poll(() => page.evaluate(() => window.rippleEditor!.read({ sheetId: 'summary', address: 'B3' }).value)).toBe(3)
  const copied = await page.evaluate(() => window.rippleEditor!.read({ sheetId: 'summary', address: 'B3' }).formula)
  expect(copied).toBe("='Renamed Inputs'!$A2")
  await writeFile('../../docs/evidence/prompt-04/sdk-spike.json', JSON.stringify({ ...evidence, copied }, null, 2))
  await test.info().attach('dependency-and-event-evidence', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' })
})

test('native cancel and clipboard paste preserve calculation and reference semantics', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/demo')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  await page.locator('.univer-container canvas').last().click({ position: { x: 400, y: 120 } })
  await page.keyboard.press('F2')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('999')
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => window.rippleEditor!.read({ sheetId: 'inputs', address: 'B4' }).value)).toBe(120)
  await page.evaluate(() => navigator.clipboard.writeText('140\n110'))
  await page.keyboard.press('ControlOrMeta+v')
  // Native paste of plain text replaces the target's number format.
  await expect(page.getByTestId('metric-CAC')).toHaveText('140')
  await expect(page.getByTestId('metric-Customers')).toHaveText('110')
  const noOp = await page.evaluate(async () => {
    const editor = window.rippleEditor!
    await editor.setValue({ sheetId: 'inputs', address: 'C12' }, 27)
    await editor.setValue({ sheetId: 'inputs', address: 'C12' }, 27)
    return editor.read({ sheetId: 'results', address: 'B8' }).value
  })
  expect(noOp).toBe(-7760)
})
