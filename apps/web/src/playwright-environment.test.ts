// @vitest-environment node
import { expect, test } from 'vitest'
import { browserChannel, redoShortcut } from '../e2e/environment'

test('uses native redo shortcuts on Mac and Windows', () => {
  expect(redoShortcut('darwin')).toBe('Meta+Shift+z')
  expect(redoShortcut('win32')).toBe('Control+y')
})

test('selects an installed browser or falls back to Playwright Chromium', () => {
  expect(browserChannel('darwin', undefined, path => path.includes('Google Chrome'))).toBe('chrome')
  expect(browserChannel('win32', undefined, path => path.includes('msedge.exe'))).toBe('msedge')
  expect(browserChannel('linux', undefined, () => false)).toBeUndefined()
  expect(browserChannel('darwin', 'msedge', () => false)).toBe('msedge')
  expect(browserChannel('win32', 'chromium', () => true)).toBeUndefined()
  expect(() => browserChannel('win32', 'typo', () => true)).toThrow(/E2E_BROWSER/)
})
