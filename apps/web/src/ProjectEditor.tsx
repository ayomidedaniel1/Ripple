import { lazy, Suspense, useState } from 'react'
import { useParams, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getProject, getRevision } from './projects-api'
import { getDraft } from './scenarios'
import type { ScenarioSession } from './scenarios'

const Editor = lazy(() => import('./workbook/Editor').then(module => ({ default: module.Editor })))

export function ProjectEditor() {
  const { projectId } = useParams({ from: '/projects/$projectId' })
  return <LoadedProject key={projectId} projectId={projectId} />
}

function LoadedProject({ projectId }: { projectId: string }) {
  const [scenario,setScenario] = useState<ScenarioSession | undefined>()
  const [epoch,setEpoch] = useState(0)
  const loaded = useQuery({
    queryKey: ['project-editor', projectId],
    queryFn: async ({ signal }) => {
      const project = await getProject(projectId, signal)
      const revision = project.headRevisionId ? await getRevision(projectId, project.headRevisionId, signal) : null
      const scenarioId = new URLSearchParams(location.search).get('scenario')
      let restored: ScenarioSession | undefined
      if(scenarioId) {
        const draft = await getDraft('/projects/'+projectId+'/scenarios/'+encodeURIComponent(scenarioId), signal)
        if(draft.scenario.status === 'OPEN') restored = {draft,base:await getRevision(projectId,draft.scenario.baseRevisionId, signal)}
      }
      return { project, revision, restored }
    },
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  })
  if (loaded.isPending) return <div className="frame projects" role="status">Opening saved workbook…</div>
  if (loaded.isError) return <div className="frame projects"><p role="alert">{loaded.error.message}</p><button className="outlined" onClick={() => void loaded.refetch()}>Retry opening</button> <Link to="/projects">Back to projects</Link></div>
  function open(session: ScenarioSession) {
    history.replaceState(history.state,'','?scenario='+session.draft.scenario.id)
    setScenario(session)
    setEpoch(n=>n+1)
  }
  function close() { location.assign('/projects/'+projectId) }
  return <Suspense fallback={<div role="status">Loading editor…</div>}><Editor key={epoch} saved={loaded.data} scenario={scenario ?? loaded.data.restored} onScenarioOpen={open} onScenarioClose={close} /></Suspense>
}
