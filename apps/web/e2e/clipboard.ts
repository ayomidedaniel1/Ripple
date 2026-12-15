import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

// Wait for Univer's asynchronous copy before moving the selection. Clear stale
// clipboard data first so a previous test cannot satisfy the assertion.
export async function copySelectedCell(page: Page, expectedText: string) {
  await page.evaluate(() => navigator.clipboard.writeText(''))
  await page.keyboard.press('ControlOrMeta+c')
  await expect.poll(() => page.evaluate(async () => (await navigator.clipboard.readText()).trim())).toBe(expectedText)
}
