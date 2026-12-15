import { existsSync } from 'node:fs'
import { win32 } from 'node:path'

export function browserChannel(platform: NodeJS.Platform, override?: string, installed: (path: string) => boolean = existsSync) {
  if (override === 'chromium') return undefined
  if (override === 'chrome' || override === 'msedge') return override
  if (override) throw new Error('E2E_BROWSER must be chrome, msedge or chromium')
  if (platform === 'darwin') {
    if (installed('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')) return 'chrome'
    if (installed('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge')) return 'msedge'
  }
  if (platform === 'win32') {
    const roots = [process.env['ProgramFiles(x86)'] ?? 'C:/Program Files (x86)', process.env.ProgramFiles ?? 'C:/Program Files', process.env.LOCALAPPDATA]
    if (roots.some(root => root && installed(win32.join(root, 'Microsoft/Edge/Application/msedge.exe')))) return 'msedge'
    if (roots.some(root => root && installed(win32.join(root, 'Google/Chrome/Application/chrome.exe')))) return 'chrome'
  }
  return undefined
}

export function redoShortcut(platform: NodeJS.Platform) {
  return platform === 'darwin' ? 'Meta+Shift+z' : 'Control+y'
}
