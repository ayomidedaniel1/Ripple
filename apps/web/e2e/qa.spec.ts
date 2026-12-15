import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('editor remounts release observed targets and produce no console errors', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.addInitScript(() => {
    // Count live registrations without retaining observers or detached DOM nodes.
    const active = new Map<string, Array<[WeakRef<object>, WeakRef<Node>]>>()
    for (const Observer of [ResizeObserver, IntersectionObserver, MutationObserver]) {
      const proto = Observer.prototype
      const entries: Array<[WeakRef<object>, WeakRef<Node>]> = []
      active.set(Observer.name, entries)
      for (const method of ['observe', 'unobserve', 'disconnect']) {
        const original = Reflect.get(proto, method)
        if (!original) continue
        Reflect.set(proto, method, function (this: object, ...args: Node[]) {
          const result = Reflect.apply(original, this, args)
          for (let i = entries.length - 1; i >= 0; i--) {
            const [observer, target] = entries[i]
            if (observer.deref() === this && (method === 'disconnect' || target.deref() === args[0])) entries.splice(i, 1)
          }
          if (method === 'observe') entries.push([new WeakRef(this), new WeakRef(args[0])])
          return result
        })
      }
    }
    Object.assign(window, { liveTargets: () => Object.fromEntries([...active].map(([name, entries]) =>
      [name, entries.filter(([observer, node]) => observer.deref() && node.deref()).length])) })
  })
  const client = await page.context().newCDPSession(page)
  const counts = async () => {
    await client.send('HeapProfiler.collectGarbage')
    return page.evaluate(() => Reflect.get(window, 'liveTargets')())
  }
  await page.goto('/projects')
  const open = page.getByRole('link', { name: 'Open demo', exact: true })
  await expect(open).toBeVisible()
  const baseline = await counts()
  for (let i = 0; i < 3; i++) {
    await open.click()
    await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
    console.log('Mounted', await counts())
    await page.getByRole('link', { name: 'Projects', exact: true }).click()
    await expect(open).toBeVisible()
    await expect(page.locator('.univer-container')).toHaveCount(0)
    expect(await page.evaluate(() => !window.rippleEditor)).toBe(true)
    await expect.poll(counts, { timeout: 5000 }).toEqual(baseline)
    console.log('Unmounted', baseline)
  }
  expect(errors).toEqual([])
})

test('demo and projects meet text contrast requirements', async ({ page }) => {
  for (const route of ['/', '/projects', '/demo']) {
    await page.goto(route)
    if (route === '/demo') await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: '../../docs/evidence/prompt-11/' + (route.slice(1) || 'home') + '.png', fullPage: true })
    const audit = await new AxeBuilder({ page }).exclude('.univer-container').withRules(['color-contrast']).analyze()
    expect(audit.passes.length).toBeGreaterThan(0)
    const failures = audit.violations.flatMap(rule => rule.nodes.map(node => [node.target, node.failureSummary]))
    console.log(route, 'incomplete', audit.incomplete.flatMap(rule => rule.nodes).length)
    expect.soft(failures).toEqual([])
  }
})

test('API outage retains edits and requires a successful retry for a receipt', async ({ page }) => {
  await page.route('**/api/**', route => route.abort('connectionrefused'))
  await page.goto('/demo')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($5,000.00)')
  await page.evaluate(() => window.rippleEditor!.setValue({ sheetId: 'inputs', address: 'B4' }, 150))
  await page.getByRole('button', { name: 'Save revision', exact: true }).click()
  await expect(page.getByText(/first revision has not been confirmed/)).toBeVisible()
  await expect(page.getByTestId('save-status')).toHaveText('Unsaved workbook')
  await expect(page.getByTestId('metric-Profit')).toHaveText('($8,000.00)')
  await page.unroute('**/api/**')
  await page.getByRole('button', { name: 'Retry save' }).click()
  await expect(page.getByTestId('save-status')).toHaveText('Revision 1 saved')
  await page.getByRole('link', { name: 'Open saved project' }).click()
  await expect(page.getByRole('button', { name: 'Branch saved revision' })).toBeEnabled()
  await expect(page.getByTestId('metric-Profit')).toHaveText('($8,000.00)')
})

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

test('reopening a newly saved head from its own URL branches the correct revision', async ({ page }) => {
  await page.goto('/demo')
  const save = page.getByRole('button', { name: 'Save revision', exact: true })
  const reopen = page.getByRole('link', { name: 'Open saved project' })
  await save.click()
  await reopen.click()
  const branch = page.getByRole('button', { name: 'Branch saved revision' })
  await expect(branch).toBeEnabled()
  await page.evaluate(() => window.rippleEditor!.setValue({ sheetId: 'inputs', address: 'B4' }, 150))
  await save.click()
  await expect(page.getByTestId('save-status')).toHaveText('Revision 2 saved')
  await reopen.click()
  await expect(branch).toBeEnabled({ timeout: 10000 })
  await branch.click()
  await expect(page.getByText(/Baseline revision 2/)).toBeVisible()
  await expect(page.getByTestId('metric-Profit')).toHaveText('($8,000.00)')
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
