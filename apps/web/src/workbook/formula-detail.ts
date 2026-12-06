import { formulaCoverage } from '../dependencies/coverage'

export function formulaDetail(formula: string, value: unknown) {
  const coverage = formula ? formulaCoverage(formula) : null
  // A displayed error token alone cannot distinguish an SDK error from text returned by a formula.
  const errorLike = Boolean(formula) && typeof value === 'string' && /^#(?:DIV\/0!|REF!|VALUE!|N\/A|NAME\?|NUM!|NULL!|SPILL!|CALC!|CYCLE!)$/.test(value)
  const textRemoved = formula.replace(/"(?:[^"]|"")*"/g, '""').replace(/'(?:[^']|'')*'!/g, 'Sheet!')
  return { coverage, errorLike, brokenReference: /#REF!/.test(textRemoved) }
}
