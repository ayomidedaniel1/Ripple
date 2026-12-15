import { afterEach, expect, test, vi } from 'vitest'
import { listProjects } from './projects-api'
import { fetchHealth } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  localStorage.clear()
})

test('hosted saves use a persistent browser credential, health stays public', async () => {
  vi.stubEnv('VITE_API_ORIGIN', 'https://api.example')
  const mock = vi.fn(async (_url: string, _options: RequestInit) => Response.json({ status: 'UP' }))
  vi.stubGlobal('fetch', mock)
  await fetchHealth(new AbortController().signal)
  await listProjects(0, new AbortController().signal)
  await listProjects(1, new AbortController().signal)
  localStorage.clear()
  await listProjects(0, new AbortController().signal)
  const token = (i: number) => new Headers(mock.mock.calls[i][1].headers).get('Authorization')
  expect(mock.mock.calls[0][0]).toBe('https://api.example/api/health')
  expect(token(0)).toBeNull()
  expect(mock.mock.calls[1][0]).toBe('https://api.example/api/projects?page=0')
  expect(token(1)).toMatch(/^Bearer [a-f0-9-]{36}$/)
  expect(token(2)).toBe(token(1))
  expect(token(3)).not.toBe(token(1))
})
