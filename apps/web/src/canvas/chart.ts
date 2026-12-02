/** Bars encode magnitude from zero, including when every result is negative. */
export function comparisonDomain([minimum, maximum]: readonly [number, number]): [number, number] {
  const lower = Math.min(0, minimum)
  const upper = Math.max(0, maximum)
  return lower === upper ? [0, 1] : [lower, upper]
}
