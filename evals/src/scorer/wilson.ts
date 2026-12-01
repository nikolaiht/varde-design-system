/** The value of the standard normal distribution that a 95 % interval ends at. */
const Z = 1.96

/**
 * The Wilson score interval, at 95 %, of a share: `passed` of `total`. With nothing counted
 * nothing is known, and the interval is the whole of 0 to 1.
 */
export function wilson(passed: number, total: number): { low: number; high: number } {
  if (total === 0) return { low: 0, high: 1 }
  const share = passed / total
  const denominator = 1 + Z ** 2 / total
  const centre = (share + Z ** 2 / (2 * total)) / denominator
  const half = (Z * Math.sqrt((share * (1 - share)) / total + Z ** 2 / (4 * total ** 2))) / denominator
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) }
}
