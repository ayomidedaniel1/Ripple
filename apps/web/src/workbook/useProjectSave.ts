import { useRef, useState } from 'react'
import type { RefObject } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiFailure, createProject, saveRevision } from '../projects-api'
import type { Project, SaveRevision } from '../projects-api'
import type { WorkbookAdapter } from './adapter'

interface SaveAttempt {
  projectId: string
  name: string
  generation: number
  body: SaveRevision
}

export function useProjectSave(adapter: RefObject<WorkbookAdapter | null>, generation: RefObject<number>, initialProject?: Project) {
  const cache = useQueryClient()
  const [project, setProject] = useState<Project | undefined>(initialProject)
  const [savedGeneration, setSavedGeneration] = useState(initialProject?.headRevisionId ? 0 : -1)
  const projectRef = useRef(initialProject)
  const projectId = useRef(initialProject?.id ?? crypto.randomUUID())
  const pending = useRef<SaveAttempt | null>(null)
  const [name, setName] = useState(initialProject?.name ?? 'Acquisition & runway')

  const mutation = useMutation({
    retry: false,
    onError: error => {
      // Validation failures confirm that no revision was committed. Let a corrected workbook be recaptured.
      if (error instanceof ApiFailure && (error.status === 400 || error.status === 413)) pending.current = null
    },
    mutationFn: async (asCopy: boolean) => {
      if (asCopy) {
        pending.current = null
        projectRef.current = undefined
        projectId.current = crypto.randomUUID()
      }
      if (!pending.current) {
        if (!adapter.current) throw new Error('Wait for the editor to load.')
        const snapshot = await adapter.current.saveSnapshot()
        pending.current = {
          projectId: projectId.current,
          name: asCopy ? name.slice(0, 110) + ' (copy)' : name,
          generation: generation.current,
          body: { id: crypto.randomUUID(), expectedRevisionId: projectRef.current?.headRevisionId ?? null, snapshot },
        }
      }
      const attempt = pending.current
      const savedProject = projectRef.current ?? await createProject({ id: attempt.projectId, name: attempt.name })
      projectRef.current = savedProject
      const revision = await saveRevision(attempt.projectId, attempt.body)
      const updated = { ...savedProject, headRevisionId: revision.id, revisionNumber: revision.revisionNumber, updatedAt: revision.createdAt }
      projectRef.current = updated
      pending.current = null
      setProject(updated)
      setName(updated.name)
      setSavedGeneration(attempt.generation)
      void cache.invalidateQueries({ queryKey: ['projects'] })
      return revision
    },
  })

  const conflict = mutation.error instanceof ApiFailure && mutation.error.status === 409
  return {
    project, projectId: projectId.current, name, setName,
    nameLocked: Boolean(projectRef.current || pending.current || mutation.isPending),
    dirty: savedGeneration !== generation.current,
    busy: mutation.isPending,
    error: mutation.error,
    conflict,
    save: () => mutation.mutate(false),
    saveCopy: () => mutation.mutate(true),
  }
}
