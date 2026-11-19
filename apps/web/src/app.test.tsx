import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { makeRouter } from './app'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })
function mount(path: string) {
  const router = makeRouter(createMemoryHistory({ initialEntries: [path] }))
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>)
}
test('loads the overview, reports API health and opens projects', async () => {
  vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(Response.json(url.startsWith('/api/projects') ? { projects: [], hasMore: false } : { status: 'UP' }))))
  mount('/')
  await screen.findByText('API connected')
  fireEvent.click(screen.getByRole('link', { name: /Open projects/ }))
  await screen.findByRole('heading', { name: 'Saved workbooks' })
})
test('a direct project link remains usable after a malformed health response and retries', async () => {
  let healthCalls = 0
  vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(Response.json(url.startsWith('/api/projects') ? { projects: [], hasMore: false } : ++healthCalls === 1 ? {} : { status: 'UP' }))))
  mount('/projects')
  await screen.findByText('API unavailable')
  screen.getByRole('heading', { name: 'Projects' })
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await screen.findByText('API connected')
})
