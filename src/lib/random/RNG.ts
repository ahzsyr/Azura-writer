/**
 * Hierarchical deterministic RNG (Mulberry32).
 * document.seed → paragraph → line → glyph streams.
 * Never use Math.random in the render path.
 */

export type RNG = {
  next(): number
  nextRange(min: number, max: number): number
  nextSigned(amplitude: number): number
  fork(salt: number): RNG
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function mix(a: number, b: number): number {
  let h = (a ^ Math.imul(b, 0x9e3779b9)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

export function createRng(seed: number): RNG {
  const next = mulberry32(seed >>> 0)
  return {
    next,
    nextRange(min, max) {
      return min + next() * (max - min)
    },
    nextSigned(amplitude) {
      return (next() * 2 - 1) * amplitude
    },
    fork(salt) {
      return createRng(mix(seed, salt))
    },
  }
}

export type RngFactory = {
  root: RNG
  paragraph(i: number): RNG
  line(paragraphIndex: number, lineIndex: number): RNG
  glyph(paragraphIndex: number, lineIndex: number, glyphIndex: number): RNG
}

export function createRngFactory(seed: number): RngFactory {
  const root = createRng(seed)
  return {
    root,
    paragraph(i) {
      return root.fork(0x1000 + i)
    },
    line(paragraphIndex, lineIndex) {
      return root.fork(0x1000 + paragraphIndex).fork(0x2000 + lineIndex)
    },
    glyph(paragraphIndex, lineIndex, glyphIndex) {
      return root
        .fork(0x1000 + paragraphIndex)
        .fork(0x2000 + lineIndex)
        .fork(0x3000 + glyphIndex)
    },
  }
}
