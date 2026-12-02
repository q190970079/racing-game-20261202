// Deterministic random numbers for Midnight GP traffic and scenery.
// A seed fixes every race layout, so screenshot scenes replay identically.

/** mulberry32: small fast seeded generator returning values in [0, 1). */
export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh generator for one lap's traffic, derived from the race seed. */
export function lapRandom(seed, lap) {
  return createRandom((seed ^ Math.imul(lap, 0x9e3779b1)) >>> 0);
}
