import { expect, test } from '@playwright/test'
import type { Locator } from '@playwright/test'

// Also runs against vite preview. This flow must not depend on the development adapter.
test('keyboard journey saves, pins and discards without browser errors', async ({ page }) => {
  test.setTimeout(120_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.location().url + ' ' + message.text())
  })
  async function press(target: Locator) {
    await expect(target).toBeEnabled()
    await target.press('Enter')
  }
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const profit = page.getByTestId('metric-Profit')
  await page.goto('/')
  await press(page.getByRole('link', { name: /Open projects/ }))
  await press(page.getByRole('link', { name: 'Open demo' }))
  await expect(profit).toHaveText('($5,000.00)')
  await press(button('Save revision'))
  await press(page.getByRole('link', { name: 'Open saved project' }))
  await press(button('Branch saved revision'))
  await expect(button('Save scenario')).toBeVisible()
  await press(button('CAC'))
  await expect(page.locator('[data-u-comp="editor"]:focus')).toHaveCount(1)
  await page.keyboard.press('F2')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('150')
  await page.keyboard.press('Enter')
  await expect(profit).toHaveText('($8,000.00)')
  await press(button('Save scenario'))
  await expect(button('Apply scenario')).toBeEnabled()
  await press(button('Profit'))
  await expect(page.getByTestId('selection-context')).toHaveText('Financials!B8')
  await press(button('Pin selected cells'))
  await expect(page.getByRole('table').first()).toContainText('($8,000.00)')
  await press(button('Save canvas'))
  await expect(page.getByText('Canvas layout saved', { exact: true })).toBeVisible()
  for (const width of [1024, 720, 390, 320]) {
    await page.setViewportSize({ width, height: 768 })
    if (width <= 1000) await press(button('Inspect'))
    await expect(page.getByTestId('selection-context')).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await press(button('Discard scenario'))
  await press(button('Confirm discard'))
  await expect(button('Branch saved revision')).toBeEnabled()
  await press(button('Inspect'))
  await expect(profit).toHaveText('($5,000.00)')
  await press(button('Canvas'))
  await expect(page.getByRole('table').first()).toContainText('($5,000.00)')
  expect(errors).toEqual([])
})
