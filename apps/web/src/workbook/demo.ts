import { LocaleType } from '@univerjs/presets'
import type { IWorkbookData, IWorksheetData, ICellData } from '@univerjs/presets'

export const metrics = [
  { label: 'CAC', sheetId: 'inputs', address: 'B4' },
  { label: 'Customers', sheetId: 'acquisition', address: 'B4' },
  { label: 'Revenue', sheetId: 'results', address: 'B4' },
  { label: 'Profit', sheetId: 'results', address: 'B8' },
  { label: 'Runway', sheetId: 'results', address: 'B10' },
] as const

function sheet(id: string, name: string, rows: Array<[string, ICellData?]>): Partial<IWorksheetData> {
  return {
    id, name, rowCount: 60, columnCount: 12, defaultRowHeight: 28,
    columnData: { 0: { w: 310 }, 1: { w: 180 }, 2: { w: 160 } },
    cellData: Object.fromEntries(rows.map(([label, value], row) => {
      const cells: Record<number, ICellData> = { 0: { v: label, s: row === 0 ? 'heading' : 'label' } }
      if (value) cells[1] = value
      return [row, cells]
    })),
  }
}

export function createDemoWorkbook(): Partial<IWorkbookData> {
  return {
    id: 'ripple-demo', name: 'Acquisition & runway', appVersion: '1.5.2',
    locale: LocaleType.EN_US,
    sheetOrder: ['inputs', 'acquisition', 'results'],
    styles: {
      heading: { bl: 1, fs: 16, bg: { rgb: '#EBE9E2' } },
      label: { cl: { rgb: '#1C201D' } },
      money: { n: { pattern: '$#,##0.00;[Red]($#,##0.00)' } },
      number: { n: { pattern: '#,##0' } },
      percent: { n: { pattern: '0.0%' } },
      months: { n: { pattern: '0.0" months"' } },
      inputMoney: { bg: { rgb: '#FFF0E5' }, n: { pattern: '$#,##0.00' } },
    },
    sheets: {
      inputs: sheet('inputs', 'Cost Inputs', [
        ['Monthly operating assumptions'],
        ['Edit orange cells to explore acquisition costs'],
        ['Metric', { v: 'Monthly assumption' }],
        ['Customer acquisition cost (CAC)', { v: 120, s: 'inputMoney' }],
        ['New customer target', { v: 100, s: 'number' }],
        ['Revenue per customer', { v: 80, s: 'inputMoney' }],
        ['Existing customers', { v: 400, s: 'number' }],
        ['Gross margin', { v: 0.8, s: 'percent' }],
        ['Monthly fixed costs', { v: 25000, s: 'inputMoney' }],
        ['Cash balance', { v: 240000, s: 'inputMoney' }],
      ]),
      acquisition: sheet('acquisition', 'Acquisition', [
        ['Acquisition plan'],
        ['Fixed customer target · variable acquisition spend'],
        ['Metric', { v: 'This month' }],
        ['New customers', { f: "='Cost Inputs'!B5", s: 'number' }],
        ['Acquisition spend', { f: "='Cost Inputs'!$B$4*B4", s: 'money' }],
        ['Total customers', { f: "='Cost Inputs'!B7+B4", s: 'number' }],
      ]),
      results: sheet('results', 'Financials', [
        ['Monthly financial outlook'],
        ['All outcomes calculated by Univer'],
        ['Metric', { v: 'This month' }],
        ['Revenue', { f: "=Acquisition!B6*'Cost Inputs'!B6", s: 'money' }],
        ['Gross profit', { f: "=B4*'Cost Inputs'!B8", s: 'money' }],
        ['Acquisition spend', { f: '=Acquisition!B5', s: 'money' }],
        ['Fixed costs', { f: "='Cost Inputs'!B9", s: 'money' }],
        ['Profit', { f: '=B5-SUM(B6:B7)', s: 'money' }],
        ['Monthly burn', { f: '=MAX(0,-B8)', s: 'money' }],
        ['Cash runway', { f: '=IF(B9>0,\'Cost Inputs\'!B10/B9,"Cash positive")', s: 'months' }],
      ]),
    },
  }
}
