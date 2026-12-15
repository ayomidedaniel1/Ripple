import { parseCellRange } from './address'
import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets'
import type { IWorkbookData, IWorksheetData, IDisposable, CellValue, ICellData } from '@univerjs/presets'
import { UniverSheetsCorePreset, CalculationMode, SheetValueChangeType, SheetSkeletonChangeType } from '@univerjs/preset-sheets-core'
import enUS from '@univerjs/preset-sheets-core/locales/en-US'
import '@univerjs/preset-sheets-core/lib/index.css'
import { copySnapshot, sdkVersion } from './snapshot'
import type { WorkbookSnapshot } from './snapshot'
import type { DependencyData } from '../dependencies/model'
import { cellRange, referenceId } from '../dependencies/model'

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
  private dependencyVersion = 0
  private dependencyQueue: Promise<void> = Promise.resolve()
  private dependencyCache?: { signature: string; data: DependencyData }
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
        if (payload.id === SheetSkeletonChangeType.SET_WORKSHEET_ACTIVE) this.emit('selection')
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
    if (kind === 'edit' && !calculationWrite) this.dependencyVersion++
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
    const { lastColumn, lastRow } = parseCellRange(reference.address)
    if (lastRow >= sheet.getMaxRows() || lastColumn >= sheet.getMaxColumns()) {
      throw new Error('Selection is outside the sheet.')
    }
    const range = sheet.getRange(reference.address)
    this.workbook.setActiveSheet(sheet)
    range.activate()
    // Restoring a sheet's remembered selection may not emit SelectionChanged in 1.5.2.
    this.emit('selection')
  }

  navigate(reference: CellReference): void {
    this.select(reference)
    const sheet = this.workbook.getActiveSheet()
    const range = sheet.getRange(reference.address).getRange()
    sheet.scrollToCell(range.startRow, range.startColumn, 0)
    // The Facade selects and scrolls. Restore browser keyboard focus to this mount's native grid.
    this.container.querySelector<HTMLCanvasElement>('section[data-range-selector] > canvas')?.focus({ preventScroll: true })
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

  hasSheet(id: string) {
    return Boolean(this.workbook.getSheetBySheetId(id))
  }

  workbookId(): string { this.assertActive(); return this.workbook.getId() }

  sheetDimensions(id: string): { rows: number; columns: number } | null {
    this.assertActive()
    const sheet = this.workbook.getSheetBySheetId(id)
    return sheet ? { rows: sheet.getMaxRows(), columns: sheet.getMaxColumns() } : null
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
    this.dependencyVersion++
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

  selectedPosition() {
    this.assertActive()
    const sheet = this.workbook.getActiveSheet()
    const selected = sheet.getSelection()?.getActiveRange()?.getRange()
    return selected ? { workbookId: this.workbook.getId(), sheetId: sheet.getSheetId(), row: selected.startRow, column: selected.startColumn } : null
  }

  dependencyData(): Promise<DependencyData> {
    const request = this.dependencyQueue.then(() => this.collectDependencies())
    // The native facade returns a shared dependency-result command. Serialize requests across invalidations.
    this.dependencyQueue = request.then(() => {}, () => {})
    return request
  }

  observeCells(): import('../impact/engine').Frame {
    this.assertActive()
    const snapshot = this.workbook.save()
    const cells = new Map<string, import('../impact/engine').Observation>()
    for (const sheetId of snapshot.sheetOrder) {
      const sheet = this.workbook.getSheetBySheetId(sheetId)!
      const grid: NonNullable<IWorksheetData['cellData']> = snapshot.sheets[sheetId].cellData ?? {}
      for (const r of Object.keys(grid)) {
        const rowData = grid[Number(r)]
        for (const [c, stored] of Object.entries(rowData)) {
          if (!stored || (stored.v == null && !stored.f && !stored.si && !stored.p)) continue
          if (cells.size >= 10000) throw new Error('Impact comparison supports up to 10,000 populated cells.')
          const position = { workbookId: snapshot.id, sheetId, row: Number(r), column: Number(c) }
          const range = sheet.getRange(position.row, position.column)
          const address = range.getA1Notation()
          const id = referenceId(snapshot.id, cellRange(position))
          const value = range.getRawValue() ?? null
          cells.set(id, Object.freeze({ ...position, address, id, sheetName: sheet.getSheetName(), formula: range.getFormula(),
            value, display: range.getDisplayValue(), error: Boolean(range.getFormula()) && typeof value === 'string' && /^#(?:DIV\/0!|REF!|VALUE!|N\/A|NAME\?|NUM!|NULL!|SPILL!|CALC!|CYCLE!)$/.test(value) }))
        }
      }
    }
    return cells
  }

  private async collectDependencies(): Promise<DependencyData> {
    await this.settled()
    const version = this.dependencyVersion
    const workbook = this.workbook.save()
    const sheets = workbook.sheetOrder.map(id => {
      const { name, rowCount, columnCount } = workbook.sheets[id]
      if (!name || !rowCount || !columnCount) throw new Error('The SDK snapshot lacks sheet names or dimensions.')
      return { id, name, rows: rowCount, columns: columnCount }
    })
    const formulas: DependencyData['formulas'] = []
    let populated = 0
    for (const sheetId of workbook.sheetOrder) {
      const sheet = this.workbook.getSheetBySheetId(sheetId)!
      const grid: NonNullable<IWorksheetData['cellData']> = workbook.sheets[sheetId].cellData ?? {}
      for (const row of Object.keys(grid)) {
        const cells = grid[Number(row)]
        for (const column of Object.keys(cells)) {
          const cell = cells[Number(column)]
          if (++populated > 100_000) throw new Error('Dependency analysis is limited to 100,000 populated cells.')
          if (cell?.f || cell?.si) {
            if (formulas.length >= 2000) throw new Error('Dependency analysis is limited to 2,000 formulas.')
            const formula = sheet.getRange(Number(row), Number(column)).getFormula()
            formulas.push({ workbookId: workbook.id, sheetId, row: Number(row), column: Number(column), formula, references: [], available: false })
          }
        }
      }
    }
    const signature = JSON.stringify([workbook.id, sheets, formulas.map(({ sheetId, row, column, formula }) => [sheetId, row, column, formula])])
    if (this.dependencyCache?.signature === signature) return this.dependencyCache.data
    const trees = await this.runtime.univerAPI.getFormula().getAllDependencyTrees(10_000)
    this.assertActive()
    if (version !== this.dependencyVersion) throw new Error('Workbook changed during analysis. Select the cell again to retry.')
    const byCell = new Map(trees.filter(tree => tree.unitId === workbook.id).map(tree => [
      referenceId(workbook.id, cellRange({ workbookId: workbook.id, sheetId: tree.subUnitId, row: tree.row, column: tree.column })), tree,
    ]))
    for (const formula of formulas) {
      const tree = byCell.get(referenceId(workbook.id, cellRange(formula)))
      formula.available = tree !== undefined
      formula.references = (tree?.rangeList ?? []).map(reference => ({
        sheetId: reference.unitId === workbook.id ? reference.sheetId : 'external:' + reference.unitId,
        startRow: reference.range.startRow, endRow: reference.range.endRow,
        startColumn: reference.range.startColumn, endColumn: reference.range.endColumn,
      }))
    }
    const data = { workbookId: workbook.id, sheets, formulas }
    this.dependencyCache = { signature, data }
    return data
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
