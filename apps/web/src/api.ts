import { apiOrigin } from './hosted'

export interface HealthResponse {
  status: 'UP'
}

export async function fetchHealth(signal: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(apiOrigin() + '/api/health', { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error('API returned HTTP ' + response.status)
  const data: unknown = await response.json()
  if (typeof data !== 'object' || data === null || !('status' in data) || data.status !== 'UP') {
    throw new Error('Unexpected API health response')
  }
  return { status: data.status }
}
