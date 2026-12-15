import { copySelectedCell } from './clipboard'
import { expect, test } from '@playwright/test'
import type { WorkbookAdapter } from '../src/workbook/adapter'
declare global { interface Window { rippleEditor?: WorkbookAdapter } }

test('real selection shows cross-sheet paths, highlights links and navigates with the keyboard', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  const list = page.locator('.dependency-list')
  await expect(list.getByRole('button', { name: 'Acquisition!B5', exact: true })).toBeVisible()
  await expect(list.getByRole('button', { name: 'Financials!B8', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Go to Financials!B8', exact: true }).hover()
  await expect.poll(() => page.locator('.react-flow__edge-path[style*="stroke-width: 3"]').count()).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Go to Financials!B8', exact: true }).click()
  await expect(page.getByTestId('selection-context')).toHaveText('Financials!B8')
  await page.getByRole('button', { name: 'Inputs', exact: true }).click()
  await expect(list.getByRole('button', { name: 'Cost Inputs!B4', exact: true })).toBeVisible()
  const target = list.getByRole('button', { name: 'Acquisition!B5', exact: true })
  await target.focus()
  await target.press('Enter')
  await expect(page.getByTestId('selection-context')).toHaveText('Acquisition!B5')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByTestId('selection-context')).toHaveText('Acquisition!B6')
  await page.getByRole('button', { name: 'Profit', exact: true }).click()
  await expect(list.getByRole('button', { name: 'Cost Inputs!B4', exact: true })).toBeVisible()
  await page.evaluate(() => window.rippleEditor!.setValue({ sheetId: 'acquisition', address: 'B5' }, "='Cost Inputs'!B8*2"))
  await expect(list.getByRole('button', { name: 'Cost Inputs!B4', exact: true })).toHaveCount(0)
  await expect(list.getByRole('button', { name: 'Cost Inputs!B8', exact: true })).toBeVisible()
  await page.evaluate(() => window.rippleEditor!.undo())
  await page.evaluate(() => window.rippleEditor!.navigate({ sheetId: 'results', address: 'B8' }))
  await expect(list.getByRole('button', { name: 'Cost Inputs!B4', exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('explorer-desktop.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole("navigation", { name: "Workspace views" }).getByRole("button", { name: "Inspect", exact: true }).click()
  await expect(page.locator(".dependency-graph .react-flow__node").first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expect.poll(() => page.locator('.dependency-graph').evaluate(graph => {
    const bounds = graph.getBoundingClientRect()
    return [...graph.querySelectorAll('.react-flow__node')].every(node => {
      const cell = node.getBoundingClientRect()
      return cell.left >= bounds.left && cell.right <= bounds.right
    })
  })).toBe(true)
  await page.screenshot({ path: test.info().outputPath('explorer-mobile.png'), fullPage: true })
})

test('SDK index resolves quoted ranges and copied mixed references while exposing cycles and unsupported formulas', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/demo')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  await page.evaluate(async () => {
    const editor = window.rippleEditor!
    const snapshot = await editor.saveSnapshot()
    snapshot.workbook.sheets.inputs.cellData![19] = { 0: { v: 2 } }
    snapshot.workbook.sheets.inputs.cellData![20] = { 0: { v: 3 } }
    snapshot.workbook.sheets.results.cellData![19] = { 1: { f: "=SUM('Cost Inputs'!$A$20:$A$21)" }, 2: { f: '=B20*2' }, 3: { v: 99 } }
    snapshot.workbook.sheets.results.cellData![20] = { 1: { f: "='Cost Inputs'!$A20" } }
    snapshot.workbook.sheets.results.cellData![22] = { 1: { f: '=INDIRECT("B20")' } }
    snapshot.workbook.sheets.results.cellData![24] = { 0: { f: '=B25' }, 1: { f: '=A25' } }
    await editor.loadWorkbook(snapshot)
    editor.navigate({ sheetId: 'results', address: 'B20' })
  })
  await page.getByRole('button', { name: 'Inputs', exact: true }).click()
  await expect(page.locator('.dependency-list').getByRole('button', { name: 'Cost Inputs!A20:A21', exact: true })).toBeVisible()
  await expect(page.locator('.dependency-scope')).toContainText('Incomplete workbook analysis')
  await page.evaluate(() => window.rippleEditor!.navigate({ sheetId: 'results', address: 'B21' }))
  await copySelectedCell(page, '2')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ControlOrMeta+v')
  await expect.poll(() => page.evaluate(() => window.rippleEditor!.read({ sheetId: 'results', address: 'B22' }).value)).toBe(3)
  const resolved = await page.evaluate(async () => {
    const editor = window.rippleEditor!
    await editor.settled()
    const source = await editor.dependencyData()
    const copied = source.formulas.find(formula => formula.sheetId === 'results' && formula.row === 21 && formula.column === 1)
    return { copied, value: editor.read({ sheetId: 'results', address: 'B22' }).value }
  })
  expect(resolved.value).toBe(3)
  expect(resolved.copied?.references).toContainEqual(expect.objectContaining({ sheetId: 'inputs', startRow: 20, endRow: 20, startColumn: 0, endColumn: 0 }))
  await page.evaluate(() => window.rippleEditor!.select({ sheetId: 'results', address: 'B23' }))
  await expect(page.locator('.dependency-list')).toContainText('Function INDIRECT has unverified or dynamic references')
  await page.evaluate(() => window.rippleEditor!.select({ sheetId: 'results', address: 'A25' }))
  await expect(page.locator('.dependency-scope')).toContainText('Cycle detected')
  await test.info().attach('copied-reference', { body: JSON.stringify(resolved, null, 2), contentType: 'application/json' })
})

test('malformed navigation cannot change the current sheet or selection', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  const violations = await page.evaluate(() => {
    const adapter = window.rippleEditor!
    const original = adapter.selectedPosition()
    const failures: string[] = []
    for (const address of ['A0', 'B3:B2', 'A1,B2', 'A9999999', 'A999999']) {
      try {
        adapter.navigate({ sheetId: 'results', address })
        failures.push('accepted ' + address)
      } catch {
        if (JSON.stringify(adapter.selectedPosition()) !== JSON.stringify(original)) failures.push('moved on ' + address)
      }
    }
    return failures
  })
  expect(violations).toEqual([])
})

test('quoted external workbook plus a local input warns in the actual graph', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  await page.evaluate(async () => {
    const cell = { sheetId: 'results', address: 'D4' }
    await window.rippleEditor!.setValue(cell, "=B8+'[External.xlsx]Sheet 1'!B3")
    window.rippleEditor!.select(cell)
  })
  await expect(page.getByTestId('selection-context')).toHaveText('Financials!D4')
  await expect(page.locator('.dependency-scope')).toContainText('Incomplete workbook analysis')
  await expect(page.locator('.workbook-context')).toContainText(/external workbook/i)
})
