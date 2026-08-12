import type { RenderContext } from '@/lib/rendering/RenderContext'
import type { LayoutResult, PositionedGlyph } from '@/lib/typography/LayoutEngine'
import type { GlyphGeometry } from '@/types/SceneGraph'
import { nowMs } from '@/lib/diagnostics/DiagnosticsService'
import { pt } from '@/lib/units'
import { hashString } from '@/lib/utils'
import type { Font as OpenTypeFont } from 'opentype.js'
import {
  roleFromCluster,
  splitParagraphs,
} from '@/lib/typography/GlyphClassification'
import { pathToSvgData } from '@/lib/svg/pathData'

function glyphPathToSvg(
  font: OpenTypeFont,
  glyphId: number,
  scale: number,
): { d: string; localBBox: { x1: number; y1: number; x2: number; y2: number } } | null {
  const glyph = font.glyphs.get(glyphId)
  if (!glyph) return null
  const fontSize = scale * font.unitsPerEm
  const path = glyph.getPath(0, 0, fontSize)
  const d = pathToSvgData(path, 2)
  if (!d) return null
  const bb = path.getBoundingBox()
  return {
    d,
    localBBox: { x1: bb.x1, y1: bb.y1, x2: bb.x2, y2: bb.y2 },
  }
}

export type GlyphEngineResult = {
  geometries: GlyphGeometry[]
  layout: LayoutResult
}

/**
 * Clean glyph placement — Writing Motion owns handwriting variation.
 * GlyphRole is annotated from shaped cluster Unicode (not string visual index).
 */
export async function runGlyphEngine(
  ctx: RenderContext,
  layout: LayoutResult,
): Promise<GlyphEngineResult> {
  const t0 = nowMs()
  const font = await ctx.fonts.load(ctx.document.fontId)
  const key = hashString(
    JSON.stringify({
      fontId: ctx.document.fontId,
      text: ctx.document.text,
      fontSize: ctx.document.layout.fontSize,
      letterSpacing: ctx.document.layout.letterSpacing,
      lineSpacing: ctx.document.layout.lineSpacing,
      margins: ctx.document.layout.margins,
      pageSize: ctx.document.pageSize,
      orientation: ctx.document.orientation,
      customPage: ctx.document.customPage,
      textDirection: ctx.document.textDirection ?? 'rtl',
      layoutScale: layout.scale,
      layoutLines: layout.lines.map((l) => ({
        y: l.y,
        n: l.glyphs.length,
        x0: l.glyphs[0]?.x ?? 0,
        x1: l.glyphs[l.glyphs.length - 1]?.x ?? 0,
      })),
      // Align with LayoutEngine shapeCluster — mark roles depend on clusters.
      shapeCluster: 'mono-chars-v1',
    }),
  )
  const cached = ctx.cache.glyphs.get(key) as GlyphEngineResult | undefined
  if (cached) {
    ctx.diagnostics.record('glyphs', nowMs() - t0)
    return cached
  }

  const paragraphs = splitParagraphs(ctx.document.text)
  const geometries: GlyphGeometry[] = []
  let idx = 0
  let lineNo = 0
  for (const line of layout.lines) {
    for (const g of line.glyphs) {
      const x = g.x
      const y = g.y
      const built = glyphPathToSvg(font.opentype, g.glyphId, layout.scale)
      if (!built) continue
      const { d: path, localBBox } = built
      const transform = {
        a: 1,
        b: 0,
        c: 0,
        d: 1,
        e: x,
        f: y,
      }
      const paragraph = paragraphs[g.paragraphIndex] ?? ''
      geometries.push({
        id: `g-${idx++}`,
        kind: 'glyph',
        path,
        transform,
        localBBox,
        bounds: {
          x: pt(x + localBBox.x1),
          y: pt(y + localBBox.y1),
          width: pt(Math.max(1, localBBox.x2 - localBBox.x1)),
          height: pt(Math.max(1, localBBox.y2 - localBBox.y1)),
        },
        glyphId: g.glyphId,
        cluster: g.cluster,
        role: roleFromCluster(paragraph, g.cluster),
        lineIndex: lineNo,
      })
    }
    lineNo++
  }

  const result = { geometries, layout }
  ctx.cache.glyphs.set(key, result)
  ctx.diagnostics.record('glyphs', nowMs() - t0)
  ctx.diagnostics.setMetric('glyphCount', geometries.length)
  return result
}

export type { PositionedGlyph }
