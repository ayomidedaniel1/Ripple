import { describe, expect, it } from 'vitest'
import { formulaDetail } from './formula-detail'

describe('honest formula details', () => {
  it('detects a broken reference without treating a quoted token as a reference', () => {
    expect(formulaDetail('=SUM(#REF!)', '#REF!').brokenReference).toBe(true)
    expect(formulaDetail('="#REF!"', '#REF!').brokenReference).toBe(false)
    expect(formulaDetail("='#REF!'!A1", 1).brokenReference).toBe(false)
  })
  it('does not label literal text as a formula error', () => {
    expect(formulaDetail('', '#DIV/0!').errorLike).toBe(false)
    expect(formulaDetail('=1/0', '#DIV/0!').errorLike).toBe(true)
  })
  it('keeps dynamic dependencies unverified and static references checked', () => {
    expect(formulaDetail('=INDIRECT("A1")', 1).coverage?.complete).toBe(false)
    expect(formulaDetail("='Cost Inputs'!$B$4*B2", 100).coverage?.complete).toBe(true)
  })
})
