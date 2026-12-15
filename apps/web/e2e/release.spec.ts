import { expect, test } from '@playwright/test'

test('a first visitor can trace the seed and pin a result without a working API', async ({ page }) => {
  test.setTimeout(90000)
  const requests: string[] = []
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/**', route => {
    requests.push(route.request().url())
    return route.abort('connectionrefused')
  })
  await page.goto('/')
  for (const name of ['Scenario', 'Canvas', 'Path']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect.poll(() => page.locator('.preview img').evaluate((node, name) =>
      node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0 && node.src.endsWith('/' + name.toLowerCase() + '.png')
    , name)).toBe(true)
  }
  for (const width of [320, 390, 900, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.screenshot({ path: test.info().outputPath('home-' + width + '.png'), fullPage: true })
  }
  await page.getByRole('link', { name: 'Try demo', exact: true }).click()
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  await page.getByRole('button', { name: 'Set CAC to $150' }).click()
  await expect(page.getByTestId('metric-Profit')).toHaveText('($8,000.00)')
  const profit = page.getByRole('article', { name: 'Financials!B8' })
  await profit.getByRole('button', { name: /Show path/ }).click()
  await expect(page.locator('.react-flow__edge-path[style*="stroke-width: 3"]')).toHaveCount(4)
  await page.getByRole('button', { name: 'Profit', exact: true }).click()
  await expect(page.getByTestId('selection-context')).toHaveText('Financials!B8')
  await page.getByRole('button', { name: 'Pin selected cells' }).click()
  await expect(page.locator('.canvas-table')).toContainText('($8,000.00)')
  if (process.env.PUBLIC_BUILD === '1') {
    expect(requests).toEqual([])
    await expect(page.getByRole('button', { name: 'Save revision' })).toHaveCount(0)
    await page.goto('/projects')
    await expect(page.getByRole('link', { name: 'Try demo', exact: true })).toBeVisible()
    expect(requests).toEqual([])
  }
  expect(errors).toEqual([])
})
