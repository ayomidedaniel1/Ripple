import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('demo and projects meet text contrast requirements', async ({ page }) => {
  for (const route of ['/', '/projects', '/demo']) {
    await page.goto(route)
    if (route === '/demo') await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: test.info().outputPath((route.slice(1) || 'home') + '.png'), fullPage: true })
    const audit = await new AxeBuilder({ page }).exclude('.univer-container').withRules(['color-contrast']).analyze()
    expect(audit.passes.length).toBeGreaterThan(0)
    const failures = audit.violations.flatMap(rule => rule.nodes.map(node => [node.target, node.failureSummary]))
    console.log(route, 'incomplete', audit.incomplete.flatMap(rule => rule.nodes).length)
    expect.soft(failures).toEqual([])
  }
})
