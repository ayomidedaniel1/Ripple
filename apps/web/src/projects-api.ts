import { apiOrigin, workspaceHeaders } from './hosted'
import type { components } from './api-schema'
import { parseSnapshot } from './workbook/snapshot'
import type { WorkbookSnapshot } from './workbook/snapshot'

export type Project = components['schemas']['Project']
export type ProjectPage = components['schemas']['ProjectPage']
export type Revision = Omit<components['schemas']['Revision'], 'snapshot'> & { snapshot: WorkbookSnapshot }
export type SaveRevision = Omit<components['schemas']['SaveRevision'], 'snapshot'> & { snapshot: WorkbookSnapshot }
export type CreateProject = components['schemas']['CreateProject']

export class ApiFailure extends Error {
  constructor(message: string, readonly status: number, readonly currentRevisionId?: string | null) {
    super(message)
  }
}

export async function request<Response>(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(apiOrigin() + '/api' + path, {
    ...options,
    redirect: 'error',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...await workspaceHeaders() },
  })
  if (!response.ok) {
    const error: unknown = await response.json().catch(() => null)
    if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
      throw new ApiFailure(error.message, response.status,
        'currentRevisionId' in error && typeof error.currentRevisionId === 'string' ? error.currentRevisionId : null)
    }
    throw new ApiFailure('The request failed. Check the API connection and retry.', response.status)
  }
  // Wire shapes are generated from the Java OpenAPI document. Native workbook data is validated separately.
  return response.json() as Promise<Response>
}

export function listProjects(page: number, signal: AbortSignal): Promise<ProjectPage> {
  return request('/projects?page=' + page, { signal })
}

export function createProject(body: CreateProject): Promise<Project> {
  return request('/projects', { method: 'POST', body: JSON.stringify(body) })
}

export function getProject(id: string, signal?: AbortSignal): Promise<Project> {
  return request('/projects/' + encodeURIComponent(id), { signal })
}

export async function getRevision(projectId: string, revisionId: string, signal?: AbortSignal): Promise<Revision> {
  const data = await request<components['schemas']['Revision']>('/projects/' + encodeURIComponent(projectId) + '/revisions/' + encodeURIComponent(revisionId), { signal })
  return { ...data, snapshot: parseSnapshot(data.snapshot) }
}

export function saveRevision(projectId: string, body: SaveRevision): Promise<Revision> {
  return request('/projects/' + encodeURIComponent(projectId) + '/revisions', { method: 'POST', body: JSON.stringify(body) })
}
