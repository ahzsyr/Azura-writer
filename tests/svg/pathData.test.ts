import { describe, expect, it } from 'vitest'
import opentype from 'opentype.js'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  hasUnsafePathSeparators,
  normalizeSvgPathData,
  pathToSvgData,
  serializePathCommands,
} from '@/lib/svg/pathData'

describe('svg pathData', () => {
  it('separates glued command letters and minus signs', () => {
    const raw = 'M0 0Q-0.71 0-0.620Q-0.52-0.01-0.29 0'
    expect(hasUnsafePathSeparators(raw)).toBe(true)
    const fixed = normalizeSvgPathData(raw)
    expect(hasUnsafePathSeparators(fixed)).toBe(false)
    expect(fixed).toBe('M0 0 Q-0.71 0 -0.620 Q-0.52 -0.01 -0.29 0')
  })

  it('serializes Q commands with spaces between all tokens', () => {
    const d = serializePathCommands(
      [
        { type: 'M', x: 0, y: 0 },
        { type: 'Q', x1: -0.71, y1: 0, x: -0.62, y: 0 },
        { type: 'Q', x1: -0.52, y1: -0.01, x: -0.29, y: 0 },
        { type: 'Z' },
      ],
      2,
    )
    expect(d).toBe('M 0 0 Q -0.71 0 -0.62 0 Q -0.52 -0.01 -0.29 0 Z')
    expect(hasUnsafePathSeparators(d)).toBe(false)
  })

  it('produces browser-safe path data from real font glyphs', () => {
    const fontPath = join(
      process.cwd(),
      'public/fonts/PlaypenSansArabic-Regular.ttf',
    )
    if (!existsSync(fontPath)) return
    const font = opentype.parse(readFileSync(fontPath).buffer)
    let checked = 0
    for (let i = 0; i < Math.min(font.glyphs.length, 80); i++) {
      const glyph = font.glyphs.get(i)
      if (!glyph?.getPath) continue
      const path = glyph.getPath(0, 0, 1000)
      if (!path.commands.length) continue
      checked++
      const compact = path.toPathData(2)
      const safe = pathToSvgData(path, 2)
      expect(hasUnsafePathSeparators(safe)).toBe(false)
      expect(safe.length).toBeGreaterThan(0)
      if (hasUnsafePathSeparators(compact)) {
        expect(safe).not.toBe(compact)
      }
    }
    expect(checked).toBeGreaterThan(10)
  })
})
