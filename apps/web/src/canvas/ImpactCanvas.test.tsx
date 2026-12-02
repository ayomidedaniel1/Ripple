/** @vitest-environment jsdom */
import { render, screen, cleanup, act } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ImpactCanvas, PinContent } from './ImpactCanvas'
import type { WorkbookAdapter, AdapterEvent } from '../workbook/adapter'

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })
it('exposes baseline, current, source and differences as a real accessible table', () => {
  render(<PinContent pin={{id:'a',title:'Profit',view:'metric',workbookId:'b',sheetId:'s',address:'B8'}}
    result={{sheetName:'Financials',issue:null,points:[{address:'B8',baseline:-5000,current:-8000,before:'-$5,000',after:'-$8,000',difference:-3000,formula:'=B4-B6'}]}}
    baselineLabel="Baseline revision 1" currentLabel="Scenario: Higher CAC" />)
  expect(screen.getByRole('table').textContent).toContain('Baseline revision 1 vs Scenario: Higher CAC')
  expect(screen.getByRole('rowheader').textContent).toBe('B8')
  expect(screen.getByRole('cell',{name:'-3,000'})).toBeTruthy()
})
it('publishes only the newest settled result and disposes its subscriptions', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', vi.fn(() => ({matches:true,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn()})))
  const listeners = new Set<(event:AdapterEvent)=>void>()
  const completions: Array<()=>void> = []
  let value = 1
  const adapter = {
    getSelected:()=>null, workbookId:()=> 'b', sheetDimensions:()=>({rows:10,columns:10}),
    read:()=>({sheetId:'s',sheetName:'Sheet',address:'A1',formula:'',value,display:String(value),data:null}),
    subscribe:(listener:(event:AdapterEvent)=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener)}},
    settled:()=>new Promise<void>(resolve=>completions.push(resolve)),
  } as unknown as WorkbookAdapter
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
  client.setQueryData(['impact-canvas','p'],{version:1,schemaVersion:1,pins:[{id:'pin',workbookId:'b',sheetId:'s',address:'A1',title:'Result',view:'metric'}]})
  const {unmount}=render(<QueryClientProvider client={client}><ImpactCanvas adapter={adapter} baseline={new Map()} projectId="p" baselineLabel="Opening" currentLabel="Current" onDirty={()=>{}} /></QueryClientProvider>)
  await act(async()=>{await vi.advanceTimersByTimeAsync(100)})
  await act(async()=>{listeners.forEach(l=>l({kind:'edit',generation:2}));value=2;await vi.advanceTimersByTimeAsync(100)})
  await act(async()=>{completions[0]()})
  expect(screen.queryByRole('table')).toBeNull()
  await act(async()=>{completions[1]()})
  expect(screen.getByRole('cell',{name:'2'})).toBeTruthy()
  unmount()
  expect(listeners.size).toBe(0)
})
it('offers an honest empty preview without a project save claim', async()=>{
  vi.stubGlobal('matchMedia',vi.fn(()=>({matches:true,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn()})))
  const adapter={getSelected:()=>null,subscribe:()=>()=>{},settled:()=>Promise.resolve()} as unknown as WorkbookAdapter
  render(<QueryClientProvider client={new QueryClient()}><ImpactCanvas adapter={adapter} baseline={new Map()} baselineLabel="Opening" currentLabel="Current" onDirty={()=>{}} /></QueryClientProvider>)
  expect(screen.getByText('Keep the outcomes in view.')).toBeTruthy()
  expect(screen.getByRole('button',{name:'Save canvas'}).hasAttribute('disabled')).toBe(true)
})
