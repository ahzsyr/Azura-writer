import type { RenderContext } from '@/lib/rendering/RenderContext'
import { runLayoutEngine, type LayoutResult } from '@/lib/typography/LayoutEngine'
import { runGlyphEngine, type GlyphEngineResult } from '@/lib/typography/GlyphEngine'

/** TextEngine: shaping + layout + glyph outlines. No pens/paper knowledge. */
export async function runTextEngine(ctx: RenderContext): Promise<GlyphEngineResult> {
  const layout: LayoutResult = await runLayoutEngine(ctx)
  return runGlyphEngine(ctx, layout)
}

export { runLayoutEngine, runGlyphEngine }
