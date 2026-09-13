import type { RenderContext } from '@/lib/rendering/RenderContext'
import type { ShapedGlyph } from '@/lib/typography/HarfBuzz'
import { containsArabic, shapeArabicFallback } from '@/lib/typography/HarfBuzz'
import { nowMs } from '@/lib/diagnostics/DiagnosticsService'
import { resolvePagePt, type Pt } from '@/lib/units'
import { hashString } from '@/lib/utils'
import { wordAwareSoftWrap } from '@/lib/typography/wordWrap'
import { normalizeParagraph, splitIntoScriptRuns } from '@/lib/typography/bidi'
import {
  lineOriginX,
  resolveWrapContentWidth,
  type TextAlignment,
} from '@/lib/document/transform'

export type PositionedGlyph = ShapedGlyph & {
  x: number
  y: number
  paragraphIndex: number
  lineIndex: number
  glyphIndex: number
  /** Direction of the script run this glyph came from (C2 bidi). */
  runDirection?: 'rtl' | 'ltr'
}

export type LayoutLine = {
  glyphs: PositionedGlyph[]
  width: number
  y: number
  direction: 'rtl' | 'ltr'
}

export type LayoutResult = {
  lines: LayoutLine[]
  contentWidth: number
  contentHeight: number
  unitsPerEm: number
  scale: number
  direction: 'rtl' | 'ltr'
}

function splitParagraphs(text: string): string[] {
  return text.replace(/\r\n/g, '\n').split('\n')
}

function softWrap(
  glyphs: ShapedGlyph[],
  maxWidth: number,
  letterSpacing: number,
): ShapedGlyph[][] {
  const lines: ShapedGlyph[][] = []
  let current: ShapedGlyph[] = []
  let width = 0
  for (const g of glyphs) {
    const adv = Math.abs(g.xAdvance) + letterSpacing
    if (current.length > 0 && width + adv > maxWidth) {
      lines.push(current)
      current = []
      width = 0
    }
    current.push(g)
    width += adv
  }
  if (current.length) lines.push(current)
  return lines.length ? lines : [[]]
}

/**
 * Normalize RTL runs to visual LTR order (leftmost glyph first) for our placer.
 * HarfBuzz RTL buffers are usually right→left; some builds already reverse.
 * Use cluster order: logical/RTL buffer has rising clusters; visual LTR has falling.
 */
function toVisualLtrOrder(glyphs: ShapedGlyph[], dir: 'rtl' | 'ltr'): ShapedGlyph[] {
  if (dir !== 'rtl' || glyphs.length < 2) return glyphs
  const first = glyphs[0].cluster ?? 0
  const last = glyphs[glyphs.length - 1].cluster ?? 0
  if (first <= last) return [...glyphs].reverse()
  return glyphs
}

function resolveDirection(
  paragraph: string,
  docDir: 'rtl' | 'ltr' | undefined,
): 'rtl' | 'ltr' {
  if (docDir === 'rtl' || docDir === 'ltr') return docDir
  return containsArabic(paragraph) ? 'rtl' : 'ltr'
}

export async function runLayoutEngine(ctx: RenderContext): Promise<LayoutResult> {
  const t0 = nowMs()
  const doc = ctx.document
  const font = await ctx.fonts.load(doc.fontId)
  await ctx.fonts.ensureHarfBuzz(font)

  const docDir = doc.textDirection ?? 'rtl'
  const hbReady = !!font.hbFont
  const alignment: TextAlignment = doc.layout.alignment ?? 'start'
  const frameWidth = doc.blockTransform?.width ?? null
  const key = hashString(
    JSON.stringify({
      text: doc.text,
      fontId: doc.fontId,
      fontSize: doc.layout.fontSize,
      letterSpacing: doc.layout.letterSpacing,
      lineSpacing: doc.layout.lineSpacing,
      margins: doc.layout.margins,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      customPage: doc.customPage,
      textDirection: docDir,
      alignment,
      frameWidth,
      // Avoid serving an unjoined fallback cache after HarfBuzz becomes available.
      hbReady,
      // Bump when shaping cluster semantics change (e.g. mark cluster level).
      shapeCluster: 'mono-chars-v1',
      // Bump when wrap algorithm changes — C1 word-aware wrap replaces glyph-advance.
      wrapAlgo: 'word-aware-v1',
      // Bump when bidi shaping model changes — C2 per-run shaping.
      bidiModel: 'para-level-v1',
      // v0.2 frame wrap
      frameWrap: 'v1',
    }),
  )

  const cached = ctx.cache.layout.get(key) as LayoutResult | undefined
  if (cached) {
    ctx.diagnostics.record('layout', nowMs() - t0)
    return cached
  }

  const contentWidth = resolveWrapContentWidth(doc)
  // When using an explicit frame width, place lines from x=0 in block-local space
  // (groupTransform places the ink). Page-margin fallback keeps legacy left margin.
  const originMarginLeft =
    typeof frameWidth === 'number' && frameWidth > 0 ? 0 : (doc.layout.margins.left as number)
  const unitsPerEm = font.opentype.unitsPerEm || 1000
  const scale = (doc.layout.fontSize as number) / unitsPerEm
  const letterSpacingScaled = (doc.layout.letterSpacing as number) / scale

  const paragraphs = splitParagraphs(doc.text)
  const lines: LayoutLine[] = []
  let cursorY =
    typeof frameWidth === 'number' && frameWidth > 0 ? 0 : (doc.layout.margins.top as number)
  const lineHeight = (doc.layout.fontSize as number) * doc.layout.lineSpacing

  const hbFont = font.hbFont as
    | { shape: (text: string, dir?: 'rtl' | 'ltr') => ShapedGlyph[] }
    | undefined

  let primaryDir: 'rtl' | 'ltr' = docDir

  for (let pi = 0; pi < paragraphs.length; pi++) {
    const paragraph = paragraphs[pi]
    if (paragraph.length === 0) {
      cursorY += lineHeight
      continue
    }

    // C2: normalize then split into bidi script runs before shaping
    const normalizedPara = normalizeParagraph(paragraph)
    const dir = resolveDirection(normalizedPara, docDir)
    primaryDir = dir

    const scriptRuns = splitIntoScriptRuns(normalizedPara, dir)

    // Shape each script run separately and merge into a single visual-order array.
    // For a RTL base paragraph the runs are already returned left-to-right in
    // visual order (Arabic → placed rightmost, but the runs list is ordered by
    // byte position in the source string). We reverse the runs array for RTL
    // paragraphs so glyph placement proceeds right-to-left visually.
    const runsForPlacement = dir === 'rtl' ? [...scriptRuns].reverse() : scriptRuns

    // Track per-glyph run direction for C3 / writing-order
    type ShapedGlyphWithRunDir = ShapedGlyph & { runDirection: 'rtl' | 'ltr' }

    let shaped: ShapedGlyphWithRunDir[]
    try {
      if (!hbFont) throw new Error('no hb')
      const parts: ShapedGlyphWithRunDir[] = []
      for (const run of runsForPlacement) {
        let runGlyphs = hbFont.shape(run.text, run.direction)
        // Rebase cluster indices from run-relative to paragraph-absolute
        runGlyphs = runGlyphs.map((g) => ({ ...g, cluster: g.cluster + run.byteOffset }))
        // Normalize RTL run to visual LTR for placement
        runGlyphs = toVisualLtrOrder(runGlyphs, run.direction)
        parts.push(...runGlyphs.map((g) => ({ ...g, runDirection: run.direction })))
      }
      shaped = parts
    } catch {
      // Fallback: shape whole paragraph as one run (pre-C2 behavior)
      if (containsArabic(normalizedPara)) {
        console.warn(
          '[LayoutEngine] Arabic shaping fallback (unjoined letters). HarfBuzz WASM did not load.',
        )
      }
      const fallbackGlyphs = shapeArabicFallback(
        normalizedPara,
        (cp) => font.opentype.charToGlyphIndex(String.fromCodePoint(cp)),
        (gid) => font.opentype.glyphs.get(gid)?.advanceWidth ?? unitsPerEm * 0.5,
        dir,
      )
      shaped = fallbackGlyphs.map((g) => ({ ...g, runDirection: dir }))
    }

    const wrapped = wordAwareSoftWrap(shaped, contentWidth / scale, letterSpacingScaled, normalizedPara)

    for (let li = 0; li < wrapped.length; li++) {
      const lineGlyphs = wrapped[li]
      const positioned: PositionedGlyph[] = []
      const runWidth =
        lineGlyphs.reduce((w, g) => w + Math.abs(g.xAdvance) + letterSpacingScaled, 0) * scale

      let x = lineOriginX({
        alignment,
        direction: dir,
        marginLeft: originMarginLeft,
        contentWidth,
        runWidth,
      })
      const y = cursorY + (doc.layout.fontSize as number) * 0.8

      for (let gi = 0; gi < lineGlyphs.length; gi++) {
        const g = lineGlyphs[gi]
        const adv = Math.abs(g.xAdvance) * scale
        const ox = g.xOffset * scale
        const oy = g.yOffset * scale
        positioned.push({
          ...g,
          x: x + ox,
          y: y - oy,
          paragraphIndex: pi,
          lineIndex: li,
          glyphIndex: gi,
          runDirection: 'runDirection' in g ? (g as { runDirection: 'rtl' | 'ltr' }).runDirection : dir,
        })
        x += adv + (doc.layout.letterSpacing as number)
      }

      lines.push({ glyphs: positioned, width: runWidth, y, direction: dir })
      cursorY += lineHeight
    }
  }

  const result: LayoutResult = {
    lines,
    contentWidth,
    contentHeight: cursorY,
    unitsPerEm,
    scale,
    direction: primaryDir,
  }
  ctx.cache.layout.set(key, result)
  ctx.diagnostics.record('layout', nowMs() - t0)
  ctx.diagnostics.record('typography', nowMs() - t0)
  return result
}

export function pageSizeForDoc(doc: RenderContext['document']): { width: Pt; height: Pt } {
  const { widthPt, heightPt } = resolvePagePt(doc)
  return { width: widthPt, height: heightPt }
}
