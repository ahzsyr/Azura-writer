import type { Color, Opacity, Pt } from '@/lib/units'

export type PathData = string

export type Affine = {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
}

export type Rect = {
  x: Pt
  y: Pt
  width: Pt
  height: Pt
}

export type GlyphRole = 'letter' | 'diacritic' | 'punctuation' | 'other'

export type GlyphGeometry = {
  id: string
  kind: 'glyph'
  path: PathData
  transform: Affine
  bounds: Rect
  /** Path-local bounding box before transform (opentype / SVG path space). */
  localBBox?: { x1: number; y1: number; x2: number; y2: number }
  glyphId: number
  cluster: number
  /** Semantic role after shaping (cluster Unicode). Used for ink bindings. */
  role?: GlyphRole
  /** Layout line index within the block (0-based). Survives writing motion. */
  lineIndex?: number
}

export type StrokeGeometry = {
  id: string
  kind: 'stroke'
  path: PathData
  transform: Affine
  bounds: Rect
  widthProfile?: number[]
  strokeWidth: number
}

export type Geometry = GlyphGeometry | StrokeGeometry

export type Material = {
  id: string
  color: Color
  opacity: Opacity
  grain: number
  gloss: number
  bleed: number
  softEdge: number
}

export type InkItem = {
  geometryId: string
  materialId: string
  filterIds?: string[]
}

export type PaperLayer = {
  baseColor: Color
  pattern?: 'none' | 'lined' | 'grid' | 'exam' | 'dots'
  patternColor?: Color
  patternSpacingPt?: number
  noise?: number
  shadow?: number
  textureUrl?: string | null
  rotationDeg?: number
}

export type OverlayItem = {
  id: string
  kind: 'watermark' | 'signature' | 'header' | 'footer'
  path?: PathData
  text?: string
  opacity: Opacity
}

export type InkStyle = {
  penId: string
  nibType: string
  strokeWidth: number
  angleDeg: number
  gloss: number
  grain: number
  bleed: number
  softEdge: number
}

/** Photo / SVG signature drawn as a single scene image (not glyph paths). */
export type SceneInkImage = {
  href: string
  width: number
  height: number
  opacity: number
  mime?: string | null
}

export type SceneInkGroup = {
  blockId: string
  blockType: 'text' | 'signature' | 'date' | 'writer'
  geometryIds: string[]
  ink: InkItem[]
  materialIds: string[]
  filterIds: string[]
  blockTransform: { xPt: number; yPt: number; scale: number; rotationDeg: number }
  inkBounds: { x: number; y: number; width: number; height: number }
  strokeWidth: number
  /** Per-block pen look — must not reuse the active block's inkStyle for other layers. */
  inkStyle: InkStyle
  zIndex: number
  /** Writing direction for this block's Write animation */
  writeDir: 'rtl' | 'ltr'
  /** When set, SvgRenderer emits `<image>` instead of glyph paths. */
  image?: SceneInkImage | null
}

export type DocumentScene = {
  meta: {
    widthPt: Pt
    heightPt: Pt
    seed: number
    margins: { top: Pt; right: Pt; bottom: Pt; left: Pt }
    rotationDeg: number
    opacity: Opacity
    blockTransform: { xPt: number; yPt: number; scale: number; rotationDeg: number }
    inkBounds: { x: number; y: number; width: number; height: number }
  }
  paper: PaperLayer
  geometries: Record<string, Geometry>
  materials: Record<string, Material>
  ink: InkItem[]
  /** Per-block ink groups for selection, animation, and correct transforms */
  inkGroups?: SceneInkGroup[]
  inkStyle: InkStyle
  overlays: OverlayItem[]
  defs: {
    filters: Array<{ id: string; type: string; params: Record<string, number> }>
  }
  diagnostics?: {
    glyphCount: number
    nodeCount: number
  }
}

export const identityAffine = (): Affine => ({
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  e: 0,
  f: 0,
})

export function affineToSvg(t: Affine): string {
  return `matrix(${t.a} ${t.b} ${t.c} ${t.d} ${t.e} ${t.f})`
}
