export function apiOrigin(): string {
  return import.meta.env.VITE_API_ORIGIN || ''
}

const storageKey = 'ripple.workspace.v1'

function loadOrCreateKey(): string {
  const existing = localStorage.getItem(storageKey)
  if (existing) return existing
  const key = crypto.randomUUID()
  localStorage.setItem(storageKey, key)
  return key
}

export async function workspaceHeaders(): Promise<Record<string, string>> {
  if (!apiOrigin()) return {}
  try {
    // Serialize the first visit from simultaneous tabs on the same origin.
    const key = navigator.locks
      ? await navigator.locks.request(storageKey, loadOrCreateKey)
      : loadOrCreateKey()
    return { Authorization: 'Bearer ' + key }
  } catch {
    throw new Error('Allow site storage in this browser to save and reopen projects.')
  }
}
