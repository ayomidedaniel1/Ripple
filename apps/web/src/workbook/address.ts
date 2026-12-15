export function parseCellRange(address: string) {
  const match = /^([A-Z]{1,3})([1-9]\d{0,6})(?::([A-Z]{1,3})([1-9]\d{0,6}))?$/.exec(address)
  if (!match) throw new Error('Select an A1 cell or range, such as B4:B8.')
  function column(value: string) { return [...value].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 }
  const firstColumn = column(match[1]), firstRow = Number(match[2]) - 1
  const lastColumn = column(match[3] ?? match[1]), lastRow = Number(match[4] ?? match[2]) - 1
  if (lastRow < firstRow || lastColumn < firstColumn || lastRow > 1048575 || lastColumn > 16383)
    throw new Error('Range is reversed or outside supported sheet limits.')
  return { firstColumn, firstRow, lastColumn, lastRow }
}
