import { test, expect } from '@playwright/test'

test('hosted projects survive reload and cannot be opened by a second visitor', async ({ page, browser, baseURL }) => {
  test.skip(process.env.HOSTED_TEST !== '1', 'Requires a separate hosted API and an isolated database')
  const name = 'Browser isolation ' + crypto.randomUUID()
  await page.goto('/demo')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  await page.getByLabel('Project name').fill(name)
  await page.getByRole('button', { name: 'Save revision', exact: true }).click()
  await page.getByRole('link', { name: 'Open saved project' }).click()
  await expect(page.getByRole('button', { name: 'Branch saved revision' })).toBeEnabled()
  const url = page.url()
  await page.reload()
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  const visitor = await browser.newPage({ baseURL })
  try {
    await visitor.goto('/projects')
    await expect(visitor.getByText(/No saved projects yet/)).toBeVisible()
    await visitor.goto(url)
    await expect(visitor.getByRole('alert')).toContainText('Project or revision was not found')
  } finally {
    await visitor.close()
  }
  await page.goto('/projects')
  await expect(page.getByRole('link', { name })).toBeVisible()
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.getByText(/No saved projects yet/)).toBeVisible()
})
