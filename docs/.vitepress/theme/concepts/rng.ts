// Erwin Lejeune — 2026-12-20
/**
 * Seeded randomness for the explainers.
 *
 * Math.random would make every visit different, which is fine for a
 * screensaver and bad for teaching: "watch what happens at the third
 * measurement" only works if there is the same third measurement for
 * everyone. mulberry32 is small, fast and good enough for pictures.
 */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A standard normal sample (Box–Muller) from a uniform generator. */
export function gaussian(uniform: () => number): number {
  const u = Math.max(uniform(), 1e-12)
  const v = uniform()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}
