import { expect, test } from '@playwright/test'

test('profile a multi-sheet workbook with 500 additional SUM formulas', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  const metrics = await page.evaluate(async () => {
    const adapter = window.rippleEditor!
    const snapshot = await adapter.saveSnapshot()
    const sheet = snapshot.workbook.sheets.results!
    sheet.rowCount = 550
    for (let i = 30; i < 530; i++) {
      sheet.cellData![i] = Object.fromEntries(Array.from({ length: 10 }, (_, j) =>
        [j, j === 9 ? { f: '=SUM(A' + (i + 1) + ':I' + (i + 1) + ')' } : { v: i + j }]))
    }
    const start = performance.now()
    await adapter.loadWorkbook(snapshot)
    await adapter.settled()
    const loaded = performance.now()
    const frame = adapter.observeCells()
    const observed = performance.now()
    const data = await adapter.dependencyData()
    return { loadMs: loaded - start, frameMs: observed - loaded, dependencyMs: performance.now() - observed,
      cells: frame.size, formulas: data.formulas.length, last: adapter.read({ sheetId: 'results', address: 'J530' }).value }
  })
  expect(metrics.last).toBe(4797)
  expect(metrics.cells).toBeGreaterThanOrEqual(5000)
  expect(metrics.formulas).toBeGreaterThanOrEqual(500)
  const start = Date.now()
  await page.evaluate(() => window.rippleEditor!.setValue({ sheetId: 'inputs', address: 'B4' }, 150))
  await expect(page.getByTestId('metric-Profit')).toHaveText('($8,000.00)')
  console.log('Profile', metrics, 'edit to visible profit ms', Date.now() - start)
})
