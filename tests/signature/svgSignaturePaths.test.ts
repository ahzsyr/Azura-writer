/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest'
import {
  estimatePathBBox,
  parseSvgSignaturePaths,
} from '@/lib/signature/svgSignaturePaths'

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

describe('estimatePathBBox', () => {
  it('reads coordinate extents', () => {
    expect(estimatePathBBox('M 10 20 L 40 50')).toEqual({
      x1: 10,
      y1: 20,
      x2: 40,
      y2: 50,
    })
  })

  it('returns null for empty path', () => {
    expect(estimatePathBBox('')).toBeNull()
    expect(estimatePathBBox('M')).toBeNull()
  })
})

describe('parseSvgSignaturePaths', () => {
  it('parses path elements into scaled geometries', () => {
    const url = svgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <path d="M 0 0 L 50 0 L 50 50 Z"/>
        <path d="M 60 10 L 90 40"/>
      </svg>`,
    )
    const result = parseSvgSignaturePaths(url, { widthPt: 160, heightPt: 80 })
    expect(result).not.toBeNull()
    expect(result!.pathCount).toBe(2)
    expect(result!.geometries).toHaveLength(2)
    for (const g of result!.geometries) {
      expect(g.kind).toBe('glyph')
      expect(g.glyphId).toBeGreaterThanOrEqual(0)
      expect(g.path.length).toBeGreaterThan(0)
      expect(g.transform.a).toBeGreaterThan(0)
      // Fitted into target box
      expect(g.bounds.x as number).toBeGreaterThanOrEqual(-1)
      expect((g.bounds.x as number) + (g.bounds.width as number)).toBeLessThanOrEqual(161)
    }
  })

  it('converts polygon points to path geometry', () => {
    const url = svgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg">
        <polygon points="0,0 20,0 20,10 0,10"/>
      </svg>`,
    )
    const result = parseSvgSignaturePaths(url, { widthPt: 100, heightPt: 50 })
    expect(result?.pathCount).toBe(1)
    expect(result!.geometries[0]!.path).toMatch(/^M /)
    expect(result!.geometries[0]!.path).toContain('Z')
  })

  it('returns null for empty or invalid SVG', () => {
    expect(
      parseSvgSignaturePaths(svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), {
        widthPt: 100,
        heightPt: 50,
      }),
    ).toBeNull()
    expect(
      parseSvgSignaturePaths('data:image/png;base64,xx', {
        widthPt: 100,
        heightPt: 50,
      }),
    ).toBeNull()
  })
})
