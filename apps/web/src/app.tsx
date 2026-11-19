import { createRootRoute, createRoute, createRouter, Link, Outlet } from '@tanstack/react-router'
import type { RouterHistory } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { fetchHealth } from './api'

function Connection() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => fetchHealth(signal),
    retry: false,
    refetchInterval: 30_000,
    staleTime: 10_000,
  })
  const state = health.isPending ? 'pending' : health.isError ? 'error' : 'online'
  const labels = { pending: 'Checking API', error: 'API unavailable', online: 'API connected' }
  return <div className="connection">
    <span className={'status ' + state} role="status"><i aria-hidden="true" />{labels[state]}</span>
    {health.isError && <button disabled={health.isFetching} onClick={() => void health.refetch()}>Retry</button>}
  </div>
}

function Layout() {
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header><div className="frame header-inner">
      <Link to="/" className="wordmark" aria-label="Ripple home">Ripple<span>.</span></Link>
      <nav aria-label="Main"><Link to="/" activeOptions={{ exact: true }}>Overview</Link><Link to="/projects">Projects</Link></nav>
      <Connection />
    </div></header>
    <main id="main" tabIndex={-1}><Outlet /></main>
  </>
}

function Overview() {
  return <section className="overview"><div className="frame editorial">
    <div className="hero-copy">
      <h1>What changes<br />when <em>CAC</em> rises?</h1>
      <p>Trace a spreadsheet assumption to the numbers that depend on it.</p>
      <Link to="/projects" className="action">Open projects <span aria-hidden="true">↗</span></Link>
    </div>
    <figure className="formula-figure">
      <figcaption>Formula anatomy <span>Example</span></figcaption>
      <div className="equation"><span>=</span>B4 <span>*</span> C4</div>
      <dl><div><dt>B4</dt><dd>Cost per acquisition</dd></div><div><dt>C4</dt><dd>New customers</dd></div><div className="result"><dt>D4</dt><dd>Acquisition spend</dd></div></dl>
    </figure>
  </div></section>
}

function Projects() {
  return <section className="frame projects">
    <h1>Projects</h1>
    <div className="project-list"><h2>Saved workbooks</h2>
      <div className="empty"><span aria-hidden="true" className="book-icon">▤</span>
        <div><h3>Project storage is coming next</h3><p>Saved workbooks will appear here once project storage is connected.</p></div>
      </div>
    </div>
  </section>
}

const root = createRootRoute({ component: Layout, notFoundComponent: () => <section className="frame projects"><h1>Page unavailable</h1><Link to="/">Return to overview</Link></section> })
const home = createRoute({ getParentRoute: () => root, path: '/', component: Overview })
const projects = createRoute({ getParentRoute: () => root, path: '/projects', component: Projects })
export function makeRouter(history?: RouterHistory) {
  return createRouter({ routeTree: root.addChildren([home, projects]), history })
}

declare module '@tanstack/react-router' {
  interface Register { router: ReturnType<typeof makeRouter> }
}
