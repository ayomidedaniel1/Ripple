import { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { ConfirmDialog } from './ConfirmDialog'
import { useMutation, useQuery } from '@tanstack/react-query'
import { request, getRevision, ApiFailure } from './projects-api'
import type { components } from './api-schema'
import { parseSnapshot } from './workbook/snapshot'
import type { Project, Revision } from './projects-api'
import type { WorkbookSnapshot } from './workbook/snapshot'
import type { WorkbookAdapter } from './workbook/adapter'

export type Scenario = components['schemas']['Scenario']
export type Draft = Omit<components['schemas']['Draft'], 'snapshot'> & { snapshot: WorkbookSnapshot }
export async function getDraft(path: string, signal?: AbortSignal): Promise<Draft> {
 const data = await request<components['schemas']['Draft']>(path, { signal })
 return { ...data, snapshot: parseSnapshot(data.snapshot) }
}
export interface ScenarioSession { draft: Draft; base: Revision }
export function Scenarios({ project, editor, onOpen, onClose, active, onBusy, onDirty, blocked = false, savingRevision = false }: {
 onDirty: (dirty: boolean) => void; blocked?: boolean; savingRevision?: boolean; project: Project; editor: WorkbookAdapter | null; active?: ScenarioSession;
 onOpen: (session: ScenarioSession) => void; onClose: () => void; onBusy: (busy: boolean) => void
}) {
 const root = '/projects/' + project.id + '/scenarios'
 const [name,setName] = useState(active?.draft.scenario.name ?? 'New scenario')
 const [dirty,setDirty] = useState(false)
 const [version,setVersion] = useState(active?.draft.scenario.version ?? 0)
 const [confirm,setConfirm] = useState(false)
 const generation = useRef(0)
 useEffect(() => editor?.subscribe(event => {
   if(event.kind === 'edit' && !event.calculationWrite) {setDirty(true);generation.current++}
 }),[editor])
 useEffect(() => { onDirty(dirty); return () => onDirty(false) }, [dirty, onDirty])
 const list = useQuery({queryKey:['scenarios',project.id],queryFn:()=>request<Array<Scenario>>(root)})
 const action = useMutation({
   mutationFn: async (operation: 'save' | 'apply' | 'discard') => {
     if(!active) return
     const id = active.draft.scenario.id
     if(operation === 'save') {
       if(!editor) throw new Error('Wait for workbook to load.')
       const captured = generation.current
       const snapshot = await editor.saveSnapshot()
       const body: Omit<components['schemas']['Edit'], 'snapshot'> & { snapshot: WorkbookSnapshot } = {version,name,snapshot}
       const saved = await request<Scenario>(root+'/'+id+'/save',{method:'POST',body:JSON.stringify(body)})
       setVersion(saved.version)
       setDirty(generation.current !== captured)
       return
     }
     await request<Scenario>(root+'/'+id+'/'+operation,{method:'POST',body:JSON.stringify({version})})
     setDirty(false)
     onDirty(false)
     onClose()
   },
   onSuccess:()=>void list.refetch()
 })
 const [opening, setOpening] = useState(false)
 const [openError, setOpenError] = useState('')
 const currentSwitch = useRef<AbortController | null>(null)
 const branchAttempt = useRef<components['schemas']['Branch'] | null>(null)
 const busy = opening || action.isPending
 useLayoutEffect(() => {
   onBusy(busy)
   return () => onBusy(false)
 }, [busy, onBusy])
 useLayoutEffect(() => () => currentSwitch.current?.abort(), [])
 useLayoutEffect(() => {
   if (blocked) generation.current++
 }, [blocked])

 async function branch(signal: AbortSignal) {
   if (!project.headRevisionId) throw new Error('Save a revision first.')
   const previous = branchAttempt.current
   if (!previous || previous.baseRevisionId !== project.headRevisionId || previous.name !== name) {
     branchAttempt.current = { id: crypto.randomUUID(), baseRevisionId: project.headRevisionId, name }
   }
   return request<Scenario>(root, { method: 'POST', body: JSON.stringify(branchAttempt.current), signal })
 }

 // A missing ID creates a branch. The empty select option returns to the baseline.
 async function open(id?: string) {
   if (currentSwitch.current || busy || savingRevision || blocked || dirty) return
   if (id === '') { onClose(); return }
   const controller = new AbortController()
   const { signal } = controller
   const captured = generation.current
   currentSwitch.current = controller
   setOpening(true)
   setOpenError('')
   try {
     const target = id ? list.data?.find(item => item.id === id) : await branch(signal)
     if (!target) throw new Error('The selected scenario is unavailable.')
     const [draft, base] = await Promise.all([
       getDraft(root + '/' + target.id, signal),
       getRevision(project.id, target.baseRevisionId, signal),
     ])
     if (signal.aborted) return
     if (draft.scenario.status !== 'OPEN') throw new Error('The selected scenario has closed.')
     // Inert controls stop new input. An earlier SDK edit may still commit during the reads.
     if (generation.current !== captured) throw new Error('Switch canceled. Save your changes before switching scenarios.')
     onOpen({ draft, base })
   } catch (error) {
     if (!signal.aborted) {
       setOpenError(error instanceof Error ? error.message : String(error))
       if (error instanceof ApiFailure && error.status === 409) branchAttempt.current = null
       void list.refetch()
     }
   } finally {
     currentSwitch.current = null
     if (!signal.aborted) setOpening(false)
   }
 }
 return <section className="scenario-controls" aria-label="Scenarios">
   {opening && <p role="status">Opening scenario…</p>}
   {blocked && <p>Save the canvas layout before switching, applying or discarding a scenario.</p>}
   <label>Scenario <select value={active?.draft.scenario.id ?? ''} disabled={blocked || savingRevision || dirty || busy} onChange={e=>void open(e.target.value)}>
    <option value="">Project baseline</option>
    {list.data?.filter(s=>s.status==='OPEN').map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
   </select></label>
   <label>Scenario name <input value={name} maxLength={120} disabled={busy} onChange={e=>{setName(e.target.value);generation.current++;if(active)setDirty(true)}} /></label>
   {!active && <button disabled={blocked || savingRevision || dirty || !project.headRevisionId || busy || !name.trim()} onClick={()=>void open()}>Branch saved revision</button>}
   {!active && dirty && <p>Save your revision and reopen the project before branching.</p>}
   {active && <>
    <span>Baseline revision {active.base.revisionNumber} · Current scenario</span>
    <span role="status">{action.isPending?'Saving…':dirty?'Unsaved scenario changes':'Scenario saved'}</span>
    <button disabled={!dirty || busy || !name.trim()} onClick={()=>action.mutate('save')}>Save scenario</button>
    <button disabled={blocked || savingRevision || dirty || busy} onClick={()=>action.mutate('apply')}>Apply scenario</button>
    <button disabled={blocked || busy} onClick={()=>setConfirm(true)}>Discard scenario</button>
    {confirm && <ConfirmDialog title="Discard scenario confirmation" confirmLabel="Confirm discard" busy={busy} onConfirm={()=>action.mutate('discard')} onCancel={()=>setConfirm(false)}><p>Discard {name} and return to baseline revision {active.base.revisionNumber}? Unsaved scenario edits will be lost.</p>{action.error && <p role="alert">{action.error.message}</p>}</ConfirmDialog>}
   </>}
   {(action.error || list.error || openError) && <p role="alert">{openError || action.error?.message || list.error?.message} Your open workbook is retained.</p>}
   {action.error && active && <a href={'/projects/'+project.id+'?scenario='+active.draft.scenario.id} target="_blank" rel="noopener">Inspect saved scenario in a new tab</a>}
   {action.error instanceof ApiFailure && action.error.status === 409 && <p>Compare the saved version before reloading. Reloading replaces local edits; no changes have been overwritten.</p>}
 </section>
}
