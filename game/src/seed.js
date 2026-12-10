// The only randomness in the game: a seeded generator. The same seed
// always builds the same pass, the same quest and the same foes, so a
// screenshot taken today is the same frame tomorrow.

// mulberry32: small, fast, and fully determined by its starting number.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Turn a word into a seed number, so "?seed=khargol" is a real seed too.
export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Pick one item from a list with the seeded generator.
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

// Whole number from min to max, inclusive, from the seeded generator.
export function roll(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
