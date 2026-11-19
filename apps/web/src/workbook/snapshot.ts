import type { IWorkbookData } from '@univerjs/presets'

export const sdkVersion = '1.5.2' as const
const maximumBytes = 5 * 1024 * 1024

export interface WorkbookSnapshot {
  schemaVersion: 1
  univerVersion: typeof sdkVersion
  workbook: IWorkbookData
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseSnapshot(value: unknown): WorkbookSnapshot {
  if (!isObject(value) || value.schemaVersion !== 1 || value.univerVersion !== sdkVersion || !isObject(value.workbook)) {
    throw new Error('Saved workbook uses an unsupported snapshot version')
  }
  const workbook = value.workbook
  if (typeof workbook.id !== 'string' || !workbook.id || !Array.isArray(workbook.sheetOrder) || !isObject(workbook.sheets)) {
    throw new Error('Saved workbook is missing sheet identities')
  }
  for (const id of workbook.sheetOrder) {
    if (typeof id !== 'string' || !isObject(workbook.sheets[id]) || workbook.sheets[id].id !== id
      || typeof workbook.sheets[id].name !== 'string' || typeof workbook.sheets[id].rowCount !== 'number'
      || typeof workbook.sheets[id].columnCount !== 'number') {
      throw new Error('Saved workbook has invalid sheet metadata')
    }
  }
  // The API enforces version-specific size, identity and cell bounds. Preserve opaque SDK resources.
  return copySnapshot(value as unknown as WorkbookSnapshot)
}

// Accept only adapter-produced snapshots here. External JSON validation belongs at the persistence boundary.
export function copySnapshot(snapshot: WorkbookSnapshot): WorkbookSnapshot {
  if (snapshot.schemaVersion !== 1 || snapshot.univerVersion !== sdkVersion) {
    throw new Error('Unsupported snapshot version')
  }
  const workbook = snapshot.workbook
  if (!workbook.id || !workbook.sheetOrder?.length || workbook.sheetOrder.some(id => workbook.sheets?.[id]?.id !== id)) {
    throw new Error('Snapshot sheet identities are inconsistent')
  }
  const json = JSON.stringify(snapshot)
  if (new TextEncoder().encode(json).length > maximumBytes) {
    throw new Error('Snapshot exceeds the 5 MiB local limit')
  }
  return JSON.parse(json) as WorkbookSnapshot
}
