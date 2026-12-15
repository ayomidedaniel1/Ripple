import type { Coverage } from './model'

// This validates a deliberately small static-reference grammar. SDK ranges supply the resolved identities.
const functions = new Set(['SUM', 'MAX', 'MIN', 'IF', 'AVERAGE', 'COUNT', 'ROUND', 'ABS'])
const reference = /^(?:(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!)?\$?([A-Za-z]{1,3})\$?([1-9]\d*)(?::\$?([A-Za-z]{1,3})\$?([1-9]\d*))?(?![\p{L}\p{N}_.$!])/u

export function formulaCoverage(formula: string): Coverage {
  let text = formula.startsWith('=') ? formula.slice(1) : formula
  const reasons = new Set<string>()
  const groups: Array<'function' | 'group'> = []
  let operand = true
  let referenceCount = 0
  while (text.trim()) {
    text = text.trimStart()
    const string = /^"(?:[^"]|"")*"/.exec(text)
    const call = /^([A-Za-z_][\w.]*)\s*\(/.exec(text)
    const ref = reference.exec(text)
    // Only inspect reference tokens. Brackets in a string literal are ordinary text.
    if (text.startsWith('[') || ref?.[0].includes('[')) {
      reasons.add('External workbook references are not fully analyzed.')
    }
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(text)
    const boolean = /^(TRUE|FALSE)(?![\w.])/i.exec(text)
    if (call) {
      if (!operand) reasons.add('Adjacent expressions are outside the supported grammar.')
      if (!functions.has(call[1].toUpperCase())) reasons.add('Function ' + call[1].toUpperCase() + ' has unverified or dynamic references.')
      groups.push('function')
      operand = true
      text = text.slice(call[0].length)
    } else if (string || ref || number || boolean) {
      const token = string ?? ref ?? number ?? boolean!
      if (!operand) reasons.add('Intersection or adjacent expressions are outside the supported grammar.')
      if (ref) {
        if (/^'[^!]*:[^!]*'!/.test(ref[0])) reasons.add('Three-dimensional sheet references are unverified.')
        referenceCount++
        for (const [letters, digits] of [[ref[1], ref[2]], [ref[3], ref[4]]]) {
          if (!letters) continue
          const column = [...letters.toUpperCase()].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0)
          if (column > 16384 || Number(digits) > 1048576) reasons.add('Reference exceeds A1 cell bounds.')
        }
      }
      operand = false
      text = text.slice(token[0].length)
    } else if (text[0] === '(') {
      if (!operand) reasons.add('Unexpected grouping.')
      groups.push('group')
      operand = true
      text = text.slice(1)
    } else if (text[0] === ')') {
      if (!groups.pop() || operand) reasons.add('Unbalanced or empty expression.')
      operand = false
      text = text.slice(1)
    } else if (text[0] === ',') {
      if (operand || groups.at(-1) !== 'function') reasons.add('Reference unions or missing arguments are unverified.')
      operand = true
      text = text.slice(1)
    } else if (text[0] === '%') {
      if (operand) reasons.add('Unexpected percent operator.')
      text = text.slice(1)
    } else {
      const operator = /^(<>|<=|>=|[+\-*/^&=<>])/.exec(text)
      if (!operator) {
        reasons.add('Named, external, structured, spilled or unrecognized expression.')
        break
      }
      if (operand && operator[0] !== '+' && operator[0] !== '-') reasons.add('Unexpected operator.')
      operand = true
      text = text.slice(operator[0].length)
    }
  }
  if (operand || groups.length) reasons.add('Expression is unfinished.')
  return { complete: reasons.size === 0, reasons: [...reasons], referenceCount }
}
