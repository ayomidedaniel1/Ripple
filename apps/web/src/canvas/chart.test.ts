import { expect, it } from 'vitest'
import { comparisonDomain } from './chart'
it('keeps zero in positive, negative, mixed and all-zero comparisons', () => {
  expect(comparisonDomain([-8000,-5000])).toEqual([-8000,0])
  expect(comparisonDomain([5000,8000])).toEqual([0,8000])
  expect(comparisonDomain([-5,8])).toEqual([-5,8])
  expect(comparisonDomain([0,0])).toEqual([0,1])
})
