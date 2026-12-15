import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function savedDemo(page: Page, name?: string) {
  await page.goto('/demo')
  await expect(page.getByTestId('metric-CAC')).toHaveText('$120.00')
  if (name) await page.getByLabel('Project name').fill(name)
  await page.getByRole('button', { name: 'Save revision', exact: true }).click()
  await expect(page.getByTestId('save-status')).toHaveText('Revision 1 saved')
  await page.getByRole('link', { name: 'Open saved project' }).click()
  await expect(page.getByRole('button', { name: 'Branch saved revision' })).toBeEnabled()
  return new URL(page.url()).pathname
}

test('long saved project title stays readable at all narrow widths', async ({ page }) => {
  const name = 'AcquisitionForecastConsolidatedWestAfricaEnterpriseAccountsOperatingAssumptionsQuarterlySensitivityAnalysisDecember2026'
  await savedDemo(page, name)
  const title = page.getByRole('heading', { name, exact: true })
  await expect(title).toBeVisible()
  for (const width of [320, 390, 900]) {
    await page.setViewportSize({ width, height: 900 })
    await expect.configure({ soft: true }).poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect.soft(await title.evaluate(element => element.getBoundingClientRect().right <= innerWidth)).toBe(true)
    await page.screenshot({ path: test.info().outputPath('project-' + width + '.png') })
  }
})

test('a lost branch acknowledgement retries the same draft', async ({ page }) => {
  const path = '/api' + await savedDemo(page) + '/scenarios'
  const ids: Array<string> = []
  await page.route(path, async route => {
    if (route.request().method() !== 'POST') return route.continue()
    ids.push(route.request().postDataJSON().id)
    if (ids.length !== 1) return route.continue()
    expect((await route.fetch()).status()).toBe(200)
    await route.abort('failed')
  })
  const branch = page.getByRole('button', { name: 'Branch saved revision' })
  await branch.click()
  await expect(page.getByText(/Your open workbook is retained/)).toBeVisible()
  await branch.click()
  await expect(page.getByRole('button', { name: 'Save scenario' })).toBeVisible()
  expect(await (await page.request.get(path)).json()).toHaveLength(1)
  expect(ids[0]).toBeTruthy()
  expect(ids).toEqual([ids[0], ids[0]])
})

test('pending scenario switch locks all editing and preserves a late SDK edit', async ({ page }) => {
  const project = await savedDemo(page)
  await page.getByRole('button', { name: 'Branch saved revision' }).click()
  await expect(page.getByRole('button', { name: 'Save scenario' })).toBeVisible()
  const id = new URL(page.url()).searchParams.get('scenario')!
  await page.goto(project)
  const select = page.locator('.scenario-controls select')
  await expect(select.locator('option')).toHaveCount(2)
  const path = '/api' + project + '/scenarios/' + id
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route(path, async route => { await pending; await route.continue() })
  const requested = page.waitForRequest(path)
  await select.selectOption(id)
  await requested
  try {
    expect.soft(await select.isDisabled()).toBe(true)
    expect.soft(await page.getByLabel('Scenario name').isDisabled()).toBe(true)
    expect.soft(await page.locator('.workbook-layout').evaluate(element => element.hasAttribute('inert'))).toBe(true)
    expect.soft(await page.locator('#impact-canvas').evaluate(element => Boolean(element.closest('[inert]')))).toBe(true)
    await page.evaluate(() => window.rippleEditor!.setValue({ sheetId: 'inputs', address: 'B4' }, 175))
    await expect(page.getByTestId('metric-CAC')).toHaveText('$175.00')
  } finally {
    release()
  }
  await expect(page.getByRole('alert')).toContainText(/switch canceled/i)
  await expect(page.getByTestId('metric-CAC')).toHaveText('$175.00')
  await expect(page.getByTestId('save-status')).toContainText('Unsaved changes')
  await expect(select).toHaveValue('')
  await expect(page.locator('.workbook-layout')).toHaveJSProperty('inert', false)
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

test('failed switch releases controls and dirty names and pins prevent switching', async ({ page }) => {
  const project = await savedDemo(page)
  await page.getByRole('button', { name: 'Branch saved revision' }).click()
  await expect(page.getByRole('button', { name: 'Save scenario' })).toBeVisible()
  const id = new URL(page.url()).searchParams.get('scenario')!
  await page.goto(project)
  const select = page.locator('.scenario-controls select')
  await expect(select.locator('option')).toHaveCount(2)
  await page.route('/api' + project + '/scenarios/' + id, route => route.abort(), { times: 1 })
  await select.selectOption(id)
  await expect(page.getByRole('alert')).toContainText('Your open workbook is retained')
  await expect(select).toBeEnabled()
  await select.selectOption(id)
  await expect(page.getByRole('button', { name: 'Save scenario' })).toBeVisible()
  await page.getByLabel('Scenario name').fill('Higher CAC')
  await expect(select).toBeDisabled()
  await page.getByRole('button', { name: 'Save scenario' }).click()
  await expect(select).toBeEnabled()
  await page.getByRole('button', { name: 'Pin selected cells' }).click()
  await expect(select).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Apply scenario' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Discard scenario' })).toBeDisabled()
  await expect(page.getByRole('region', { name: 'Impact Canvas' }).getByRole('table')).toHaveCount(1)
})
