import { expect, test } from '@playwright/test'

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
