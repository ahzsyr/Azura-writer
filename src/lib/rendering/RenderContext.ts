import type { CacheHub } from '@/lib/cache'
import type { WriterDocument } from '@/lib/document'
import type { DiagnosticsSink } from '@/lib/diagnostics/DiagnosticsService'
import type { RngFactory } from '@/lib/random/RNG'
import type { FontRegistry } from '@/lib/fonts/FontLoader'

export type RendererCapabilities = {
  supportsFilters: boolean
  supportsGradients: boolean
  supportsBlur: boolean
  supportsVectorPDF: boolean
  supportsGPU: boolean
}

/**
 * Render quality tier — controls effect intensity, DPI, and animation fidelity.
 * draft      → 72 DPI, effects at 25% — fast preview
 * standard   → 96 DPI, effects at 65% — editor default
 * high       → 144 DPI, effects at 100% — export quality
 * production → 300 DPI, effects at 100% — maximum fidelity for print/video
 */
export type QualityTier = 'draft' | 'standard' | 'high' | 'production'

export type RenderSettings = {
  showDiagnostics: boolean
  quality: QualityTier
}

export type RenderContext = {
  document: WriterDocument
  fonts: FontRegistry
  rng: RngFactory
  cache: CacheHub
  dpi: number
  pageUnit: 'pt'
  rendererCapabilities: RendererCapabilities
  settings: RenderSettings
  diagnostics: DiagnosticsSink
  /**
   * Motion-derived per-block pressure scale (average of per-glyph pressure
   * variation). 1.0 = neutral. Values >1 indicate heavier strokes; <1 lighter.
   * Used by ink effects (bleed, grain, pooling, dryInk, inkSkip) to modulate
   * their effective amount with handwriting pressure realism.
   */
  pressureScale?: number
  /**
   * Per-glyph time context for time-aware effects.
   * - `glyphIndex`: 0-based index of the current glyph being processed.
   * - `glyphTotal`: total glyph count in this block.
   * - `strokeProgress`: 0..1 — how far through the block's writing sequence we are.
   * Writing effects use this to vary pressure, bleed, and accumulation over time.
   */
  timeContext?: {
    glyphIndex: number
    glyphTotal: number
    strokeProgress: number
  }
}

export type InkEditorLayer = {
  blockId: string
  blockType: string
  writeDir: 'rtl' | 'ltr'
  zIndex: number
  bounds: { x: number; y: number; width: number; height: number }
  /** Path/image markup only — no outer group transform (parent HTML applies CSS). */
  innerMarkup: string
}

export type RenderOutput = {
  kind: 'svg'
  markup: string
  widthPt: number
  heightPt: number
  /** Raw SVG filter defs markup (contents of <defs>). */
  defsMarkup?: string
  /** Paper-only SVG for the editor (ink drawn in transformed HTML layers). */
  paperMarkup?: string
  /** Per-block ink for editor layers that share transforms with selection chrome. */
  inkLayers?: InkEditorLayer[]
}
