import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets'
import type { IWorkbookData, IDisposable, CellValue, ICellData } from '@univerjs/presets'
import { UniverSheetsCorePreset, CalculationMode, SheetValueChangeType, SheetSkeletonChangeType } from '@univerjs/preset-sheets-core'
import enUS from '@univerjs/preset-sheets-core/locales/en-US'
import '@univerjs/preset-sheets-core/lib/index.css'
import { copySnapshot, sdkVersion } from './snapshot'
import type { WorkbookSnapshot } from './snapshot'

export interface CellReference { sheetId: string; address: string }
export interface CellObservation extends CellReference {
  sheetName: string
  formula: string
  value: CellValue | null | undefined
  display: string
  data: ICellData | null
}
export type WorkbookEvent = 'selection' | 'edit' | 'start' | 'end' | 'applied'
export interface AdapterEvent { kind: WorkbookEvent; generation: number; calculationWrite?: boolean }

export class WorkbookAdapter {
  private readonly runtime
  private workbook
  private disposed = false
  private generation = 0
  private readonly subscriptions: Array<IDisposable> = []
  private readonly listeners = new Set<(event: AdapterEvent) => void>()

  constructor(private readonly container: HTMLElement, initial: Partial<IWorkbookData>) {
    this.runtime = createUniver({
      locale: LocaleType.EN_US,
      locales: { [LocaleType.EN_US]: mergeLocales(enUS) },
      presets: [UniverSheetsCorePreset({ container })],
    })
    const api = this.runtime.univerAPI
    const formula = api.getFormula()
    formula.setInitialFormulaComputing(CalculationMode.FORCED)
    this.subscriptions.push(
      api.addEvent(api.Event.SelectionChanged, () => this.emit('selection')),
      api.addEvent(api.Event.SheetValueChanged, ({ payload }) => {
        this.generation++
        const calculationWrite = payload.id === SheetValueChangeType.SET_RANGE_VALUES && payload.params.sourceFormulaData !== undefined
        this.emit('edit', calculationWrite)
      }),
      api.addEvent(api.Event.SheetNameChanged, () => { this.generation++; this.emit('edit') }),
      api.addEvent(api.Event.SheetCreated, () => { this.generation++; this.emit('edit') }),
      api.addEvent(api.Event.SheetDeleted, () => { this.generation++; this.emit('edit') }),
      api.addEvent(api.Event.SheetMoved, () => { this.generation++; this.emit('edit') }),
      api.addEvent(api.Event.SheetHideChanged, () => { this.generation++; this.emit('edit') }),
      api.addEvent(api.Event.SheetTabColorChanged, () => { this.generation++; this.emit('edit') }),
      api.addEvent(api.Event.SheetSkeletonChanged, ({ payload }) => {
        if (payload.id !== SheetSkeletonChangeType.SET_WORKSHEET_ACTIVE && payload.id !== SheetSkeletonChangeType.SET_WORKSHEET_ROW_AUTO_HEIGHT) {
          this.generation++
          this.emit('edit')
        }
      }),
      formula.calculationStart(() => this.emit('start')),
      formula.calculationEnd(() => this.emit('end')),
      formula.calculationResultApplied(() => this.emit('applied')),
    )
    try {
      this.workbook = api.createWorkbook(structuredClone(initial))
    } catch (cause) {
      this.subscriptions.forEach(subscription => subscription.dispose())
      this.runtime.univer.dispose()
      throw cause
    }
  }

  private assertActive() {
    if (this.disposed) throw new Error('Workbook editor has been disposed')
  }

  private emit(kind: WorkbookEvent, calculationWrite = false) {
    if (!this.disposed) this.listeners.forEach(listener => listener({ kind, generation: this.generation, calculationWrite }))
  }

  subscribe(listener: (event: AdapterEvent) => void): () => void {
    this.assertActive()
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  async settled(): Promise<void> {
    this.assertActive()
    let observed: number
    do {
      observed = this.generation
      await this.runtime.univerAPI.getFormula().onCalculationResultApplied(10_000)
      this.assertActive()
    } while (observed !== this.generation)
  }

  getSelected(): CellReference | null {
    this.assertActive()
    const sheet = this.workbook.getActiveSheet()
    const range = sheet.getSelection()?.getActiveRange()
    return range ? { sheetId: sheet.getSheetId(), address: range.getA1Notation() } : null
  }

  select(reference: CellReference): void {
    this.assertActive()
    const sheet = this.workbook.getSheetBySheetId(reference.sheetId)
    if (!sheet) throw new Error('Sheet is unavailable')
    this.workbook.setActiveSheet(sheet)
    sheet.getRange(reference.address).activate()
  }

  read(reference: CellReference): CellObservation {
    this.assertActive()
    const sheet = this.workbook.getSheetBySheetId(reference.sheetId)
    if (!sheet) throw new Error('Sheet is unavailable')
    const range = sheet.getRange(reference.address)
    return {
      ...reference, sheetName: sheet.getSheetName(), formula: range.getFormula(),
      value: range.getRawValue() ?? null, display: range.getDisplayValue(),
      data: structuredClone(range.getCellData()),
    }
  }

  async setValue(reference: CellReference, value: CellValue): Promise<void> {
    this.assertActive()
    const sheet = this.workbook.getSheetBySheetId(reference.sheetId)
    if (!sheet) throw new Error('Sheet is unavailable')
    sheet.getRange(reference.address).setValue(value)
    await this.settled()
  }

  async undo(): Promise<void> { this.assertActive(); this.workbook.undo(); await this.settled() }
  async redo(): Promise<void> { this.assertActive(); this.workbook.redo(); await this.settled() }

  async renameSheet(sheetId: string, name: string): Promise<void> {
    this.assertActive()
    const sheet = this.workbook.getSheetBySheetId(sheetId)
    if (!sheet) throw new Error('Sheet is unavailable')
    sheet.setName(name)
    await this.settled()
  }

  async saveSnapshot(): Promise<WorkbookSnapshot> {
    await this.settled()
    return copySnapshot({ schemaVersion: 1, univerVersion: sdkVersion, workbook: this.workbook.save() })
  }

  async loadWorkbook(snapshot: WorkbookSnapshot): Promise<void> {
    this.assertActive()
    const copy = copySnapshot(snapshot)
    this.generation++
    this.runtime.univerAPI.disposeUnit(this.workbook.getId())
    this.workbook = this.runtime.univerAPI.createWorkbook(copy.workbook)
    await this.settled()
  }

  // Diagnostic query for the feasibility spike. No graph presentation or custom analyzer.
  async dependencies(reference: CellReference) {
    await this.settled()
    const range = this.workbook.getSheetBySheetId(reference.sheetId)?.getRange(reference.address).getRange()
    if (!range) throw new Error('Sheet is unavailable')
    const formula = this.runtime.univerAPI.getFormula()
    const target = { unitId: this.workbook.getId(), sheetId: reference.sheetId }
    return {
      tree: await formula.getCellDependencyTree({ ...target, row: range.startRow, column: range.startColumn }, 10_000),
      dependents: await formula.getRangeDependents([{ ...target, range }], 10_000),
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.listeners.clear()
    this.subscriptions.forEach(subscription => subscription.dispose())
    // Defer native focus cleanup, while retaining this mount's private container.
    queueMicrotask(() => { this.runtime.univer.dispose(); this.container.remove() })
  }
}
