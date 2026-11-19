import { lazy, Suspense } from 'react'
import { useParams, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getProject, getRevision } from './projects-api'

const Editor = lazy(() => import('./workbook/Editor').then(module => ({ default: module.Editor })))

export function ProjectEditor() {
  const { projectId } = useParams({ from: '/projects/$projectId' })
  return <LoadedProject key={projectId} projectId={projectId} />
}

function LoadedProject({ projectId }: { projectId: string }) {
  const loaded = useQuery({
    queryKey: ['project-editor', projectId],
    queryFn: async ({ signal }) => {
      const project = await getProject(projectId, signal)
      const revision = project.headRevisionId ? await getRevision(projectId, project.headRevisionId, signal) : null
      return { project, revision }
    },
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  })
  if (loaded.isPending) return <div className="frame projects" role="status">Opening saved workbook…</div>
  if (loaded.isError) return <div className="frame projects"><p role="alert">{loaded.error.message}</p><button className="outlined" onClick={() => void loaded.refetch()}>Retry opening</button> <Link to="/projects">Back to projects</Link></div>
  return <Suspense fallback={<div role="status">Loading editor…</div>}><Editor saved={loaded.data} /></Suspense>
}
