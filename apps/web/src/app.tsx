import { apiOrigin } from './hosted'
import { Overview } from './Overview'
import { demoOnly } from './release'
import { createRootRoute, createRoute, createRouter, lazyRouteComponent, Link, Outlet } from '@tanstack/react-router'
import type { RouterHistory } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { fetchHealth } from './api'
import { listProjects } from './projects-api'

function Connection() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => fetchHealth(signal),
    retry: false,
    refetchInterval: apiOrigin() ? false : 30_000,
    staleTime: 10_000,
  })
  const state = health.isPending ? 'pending' : health.isError ? 'error' : 'online'
  const labels = { pending: apiOrigin() ? 'Starting API…' : 'Checking API', error: 'API unavailable', online: 'API connected' }
  return <div className="connection">
    <span className={'status ' + state} role="status"><i aria-hidden="true" />{labels[state]}</span>
    {health.isError && <button disabled={health.isFetching} onClick={() => void health.refetch()}>Retry</button>}
  </div>
}

function Layout() {
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="site-header"><div className="frame header-inner">
      <Link to="/" className="wordmark" aria-label="Ripple home">Ripple<span>.</span></Link>
      <nav aria-label="Main"><Link to="/" activeOptions={{ exact: true }}>Overview</Link>{!demoOnly && <Link to="/projects">Projects</Link>}</nav>
      {demoOnly ? <span className="connection status">Browser demo</span> : <Connection />}
    </div></header>
    <main id="main" tabIndex={-1}><Outlet /></main>
  </>
}

function Projects() {
  const [page, setPage] = useState(0)
  const projects = useQuery({ queryKey: ['projects', page], queryFn: ({ signal }) => listProjects(page, signal), retry: false })
  return <section className="frame projects">
    <h1>Projects</h1>
    {apiOrigin() && <p>Saved workbooks are linked to this browser. Clearing site data removes access. Use sample data only.</p>}
    <div className="demo-entry"><div><h2>Acquisition & runway</h2><p>Explore CAC, customer growth and monthly cash burn across three sheets.</p></div><Link to="/demo" className="action">Open demo</Link></div>
    <div className="project-list"><h2>Saved workbooks</h2>
      {projects.isPending && <p role="status">Loading saved projects…</p>}
      {projects.isError && <div className="project-error"><p role="alert">{projects.error.message}</p><button className="outlined" onClick={() => void projects.refetch()}>Retry projects</button></div>}
      {projects.data && <><ul className="saved-projects">{projects.data.projects.map(project => <li key={project.id}>
        <Link to="/projects/$projectId" params={{ projectId: project.id }}>{project.name}</Link>
        <span>{project.headRevisionId ? 'Revision ' + project.revisionNumber : 'Awaiting first save'} · {new Date(project.updatedAt).toLocaleString()}</span>
      </li>)}</ul>
      {projects.data.projects.length === 0 && <p className="empty">No saved projects yet. Open the demo and save your workbook to start.</p>}
      <div className="pagination">{page > 0 && <button className="outlined" onClick={() => setPage(value => value - 1)}>Previous projects</button>}{projects.data.hasMore && <button className="outlined" onClick={() => setPage(value => value + 1)}>More projects</button>}</div></>}
    </div>
  </section>
}

const root = createRootRoute({ component: Layout, notFoundComponent: () => <section className="frame projects"><h1>Page unavailable</h1><Link to="/">Return to overview</Link></section> })
const home = createRoute({ getParentRoute: () => root, path: '/', component: Overview })
const projects = createRoute({ getParentRoute: () => root, path: '/projects', component: demoOnly ? Overview : Projects })
const demo = createRoute({ getParentRoute: () => root, path: '/demo', component: lazyRouteComponent(() => import('./workbook/Editor'), 'Editor') })
const projectEditor = createRoute({ getParentRoute: () => root, path: '/projects/$projectId', component: demoOnly ? Overview : lazyRouteComponent(() => import('./ProjectEditor'), 'ProjectEditor') })
export function makeRouter(history?: RouterHistory) {
  return createRouter({ routeTree: root.addChildren([home, projects, demo, projectEditor]), history })
}

declare module '@tanstack/react-router' {
  interface Register { router: ReturnType<typeof makeRouter> }
}
