/**
 * Core type definitions for AZURA Writer documents.
 *
 * This file contains ONLY type definitions — no runtime functions.
 * See blocks.ts, pages.ts, defaults.ts, migrate.ts, serialize.ts for implementations.
 */
import type { Color, Opacity, Pt, PageSizeName } from '@/lib/units'
import type { DocEffectStep } from '@/lib/effects/docEffects'
import type { StylePresetId } from '@/lib/styles/presets'
import type { BookMeta } from './book'
import type { SafeAreaConfig } from '@/lib/guides/types'

export type Orientation = 'portrait' | 'landscape'

export type WritingMotionPreset =
  | 'none'
  | 'natural'
  | 'neat'
  | 'expressive'
  | 'fast'
  | 'calligraphic'
  | 'messy'
  | 'slow'
  | 'custom'

export type WritingMotionConfig = {
  enabled: boolean
  preset: WritingMotionPreset
  amount: number
  baselineDrift: number
  rotationVariation: number
  scaleVariation: number
  spacingVariation: number
  pressureVariation: number
  frequency: number
  seed: number
}

export type ArabicMarksStyle = {
  enabled: boolean
  color: Color
  opacity: number
  inheritEffects: boolean
}

export type LayoutSettings = {
  fontSize: Pt
  letterSpacing: Pt
  lineSpacing: number
  margins: { top: Pt; right: Pt; bottom: Pt; left: Pt }
  paperPadding: Pt
  rotationDeg: number
  opacity: Opacity
  inkColor: Color
  arabicMarks: ArabicMarksStyle
  /** @deprecated Use writingMotion.amount — kept for .wrdoc compat */
  randomness: number
  seed: number
  penPressure: number
  /** 0..1 — drives writingSpeed effect */
  writingSpeed: number
  /**
   * @deprecated v4 projection from block.style.alignment (engine adapter only).
   * Not serialized in .wrdoc — use block.style.alignment.
   */
  alignment?: 'start' | 'center' | 'end'
}

/** Handwriting block transform on the page (paper stays fixed). */
export type BlockTransform = {
  xPt: number
  yPt: number
  scale: number
  rotationDeg: number
  width?: number
  height?: number
}

export type TextBlockStyle = {
  fontId: string
  fontSize: Pt
  penId: string
  penParamOverrides: Record<string, number>
  inkColor: Color
  opacity: Opacity
  letterSpacing: Pt
  lineSpacing: number
  penPressure: number
  textDirection: 'rtl' | 'ltr'
  alignment: 'start' | 'center' | 'end'
  writingAngleDeg: number
  arabicMarks: ArabicMarksStyle
}

export type DateFormat =
  | 'DD MMMM YYYY'
  | 'D MMMM YYYY'
  | 'DD/MM/YYYY'
  | 'DD-MM-YYYY'
  | 'MMMM D, YYYY'
  | 'D MMM YYYY'
  | 'Arabic'

export type BlockType = 'text' | 'signature' | 'date' | 'writer'

export type TextBlockRole = 'paragraph' | 'quote' | 'poem' | 'verse'

type WriterBlockBase = {
  id: string
  pageId: string
  blockTransform: BlockTransform
  style: TextBlockStyle
  writingMotion: WritingMotionConfig
  effects: DocEffectStep[]
  /** Stable template slot name, if this block was stamped from a template preset. */
  templateSlot?: string
  /** Original template geometry/style snapshot for modified badges and resets. */
  templateOrigin?: {
    blockTransform: BlockTransform
    style: Partial<TextBlockStyle>
    writingMotion?: WritingMotionConfig
    effects?: DocEffectStep[]
  }
  locked?: boolean
  visible?: boolean
  zIndex: number
  /** Optional per-block writer attribution. */
  writer?: string
  /** When set, blocks with the same groupId move/transform together. */
  groupId?: string | null
}

export type WriterTextBlock = WriterBlockBase & {
  type: 'text'
  role?: TextBlockRole
  text: string
}

export type SignatureImageMime =
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp'
  | 'image/svg+xml'

export type WriterSignatureBlock = WriterBlockBase & {
  type: 'signature'
  /** Label / fallback handwriting text when no image is set. */
  text: string
  /**
   * Uploaded signature photo or SVG as a data URL (v1–v3 compat).
   * v4: use AssetRef; imageUrl is resolved by AssetRepository at load time.
   */
  imageUrl?: string | null
  imageMime?: SignatureImageMime | null
  imageNaturalWidth?: number | null
  imageNaturalHeight?: number | null
  /** Display width in points (height follows aspect ratio). */
  imageWidthPt?: number | null
}

export type WriterDateBlock = WriterBlockBase & {
  type: 'date'
  date: string
  format: DateFormat
  dateSource: 'fixed' | 'today'
}

export type WriterMetaBlock = WriterBlockBase & {
  type: 'writer'
  text: string
  /** Prefix before the writer name; default "Written by". */
  writerLabel?: string
}

export type WriterBlock =
  | WriterTextBlock
  | WriterSignatureBlock
  | WriterDateBlock
  | WriterMetaBlock

export type PagePaperOverrides = {
  paperId?: string
  baseColor?: string
  noise?: number
  shadow?: number
  patternSpacingPt?: number
  uploadedPaperUrl?: string | null
  /**
   * Paper fiber direction in degrees (0 = horizontal, 90 = vertical).
   * Modulates directional bleed effect; undefined = isotropic bleed.
   */
  fiberDirectionDeg?: number
}

export type PageGuidesOverrides = Partial<{
  showGrid: boolean
  showRulers: boolean
  showSafeArea: boolean
  showCenterGuides: boolean
  showThirds: boolean
  showMargins: boolean
  snapEnabled: boolean
  snapToGrid: boolean
  gridStepPt: number
  snapThresholdPt: number
  safeArea: SafeAreaConfig
}>

export type DocumentPage = {
  id: string
  name: string
  pageNumber: number
  locked: boolean
  visible: boolean
  paperOverrides?: PagePaperOverrides
  guidesOverrides?: PageGuidesOverrides
}

export type NamedMotionProfile = {
  id: string
  name: string
  config: WritingMotionConfig
}

/**
 * A named combination of motion preset, base pressure, and slant that
 * captures how a specific writer holds the pen.
 * Persisted in WriterDocument; applied to new blocks on creation.
 */
export type WriterHandProfile = {
  id: string
  name: string
  /** Snapshot of the WritingMotionConfig associated with this hand. */
  motion: WritingMotionConfig
  /** Base pen pressure (0..1). */
  pressure: number
  /** Writing slant in degrees (0 = upright, positive = forward lean). */
  slantDeg: number
}

export type NamedStylePreset = {
  id: string
  name: string
  snapshot: Partial<WriterDocument>
}

export type CopiedBlockStyle = {
  style: TextBlockStyle
  writingMotion: WritingMotionConfig
  effects: DocEffectStep[]
}

// ---------------------------------------------------------------------------
// Asset references (v4)
// ---------------------------------------------------------------------------

/**
 * Reference to a binary asset stored in AssetRepository (IndexedDB).
 * The AssetRepository resolver produces a URL for the renderer.
 * In Phase A the resolver returns a data URL as a compatibility adapter.
 */
export type AssetRef = { assetId: string }

/**
 * Custom font reference for WriterDocument v4.
 * Binary font data lives in AssetRepository; only metadata on the document.
 */
export type CustomFontRef = {
  id: string
  family: string
  assetId: string
}

// ---------------------------------------------------------------------------
// WriterDocument
// ---------------------------------------------------------------------------

/**
 * The persisted document.
 * `blocks[]` are authoritative for all rendering.
 *
 * Fields marked @deprecated are ROOT PROJECTION fields retained for
 * engine-adapter compatibility in v1–v3 files. In v4 serialization these
 * fields are OMITTED and rehydrated at load time from the active block
 * (via `activateBlock`). Do not write to them directly — mutate the block.
 */
export type WriterDocument = {
  docName: string
  book: BookMeta

  /**
   * @deprecated v4 projection. Not serialized in .wrdoc v4.
   * Runtime value is derived from the active block by activateBlock.
   */
  text: string

  /**
   * @deprecated v4 projection. Not serialized in .wrdoc v4.
   * Use block.style.textDirection.
   */
  textDirection: 'rtl' | 'ltr'

  /**
   * @deprecated v4 projection. Not serialized in .wrdoc v4.
   * Use block.style.fontId.
   */
  fontId: string

  /** v1–v3 compat: dataUrl on each entry. v4 uses CustomFontRef (assetId). */
  customFonts: Array<{ id: string; name: string; dataUrl: string }>

  /**
   * @deprecated v4 projection. Not serialized in .wrdoc v4.
   * Use block.style.penId.
   */
  penId: string

  /**
   * @deprecated v4 projection. Not serialized in .wrdoc v4.
   * Use block.style.penParamOverrides.
   */
  penParamOverrides: Record<string, number>

  /**
   * @deprecated v4 projection. Not serialized in .wrdoc v4.
   * Use block.effects.
   */
  effects: DocEffectStep[]

  paperId: string
  paperOverrides: Partial<{
    baseColor: string
    noise: number
    shadow: number
    patternSpacingPt: number
    /** Paper fiber direction in degrees. Modulates directional bleed. */
    fiberDirectionDeg: number
  }>
  uploadedPaperUrl: string | null

  /**
   * Layout settings. `margins` and `paperPadding` are page-level.
   * All other per-block fields (fontSize, inkColor, …) are
   * @deprecated projections populated by activateBlock at runtime.
   */
  layout: LayoutSettings

  /**
   * @deprecated v4 projection. Not serialized in .wrdoc v4.
   * Use block.blockTransform.
   */
  blockTransform: BlockTransform

  /**
   * @deprecated v4 projection. Not serialized in .wrdoc v4.
   * Use block.writingMotion.
   */
  writingMotion: WritingMotionConfig

  /**
   * @deprecated v4 — UI preset selector state. Not serialized in .wrdoc v4.
   */
  stylePresetId: StylePresetId

  pageSize: PageSizeName
  orientation: Orientation
  customPage?: { widthPt: number; heightPt: number }
  blocks: WriterBlock[]
  pages: DocumentPage[]

  /** Remembered for reopen UX. In v4 also stored in book.settings. */
  activePageId: string
  /** Remembered for reopen UX. In v4 also stored in book.settings. */
  activeBlockId: string

  motionProfiles: NamedMotionProfile[]
  stylePresets: NamedStylePreset[]
  /** Named writer hand profiles — persisted, applied to new blocks. */
  handProfiles?: WriterHandProfile[]
  writingOrder?: 'document' | 'topBottom' | 'selectedFirst' | 'custom'
}

export type WriterFile = {
  version: 1 | 2 | 3 | 4
  kind: 'application/x-writer-document'
  document: WriterDocument
}

// ---------------------------------------------------------------------------
// EditorSession — never persisted
// ---------------------------------------------------------------------------

/**
 * Active-block projection for UI inspectors.
 * Derived from the active block by activateBlock; never persisted.
 *
 * The renderer must NOT read EditorSession — it reads WriterDocument + block
 * directly through documentForBlock (the engine adapter).
 */
export type EditorSessionProjection = {
  text?: string
  fontId?: string
  penId?: string
  effects?: DocEffectStep[]
  layout?: LayoutSettings
  writingMotion?: WritingMotionConfig
  blockTransform?: BlockTransform
  textDirection?: 'rtl' | 'ltr'
}

/**
 * Transient editor state. Never serialized to .wrdoc.
 *
 * Replaces the dual-write root fields on WriterDocument.
 * UI inspectors read projection; renderer reads WriterDocument.
 */
export type EditorSession = {
  activePageId: string
  activeBlockId: string
  selectedBlockIds: string[]
  projection: EditorSessionProjection
  zoom: number
  showGrid: boolean
  showRulers: boolean
  showSafeArea: boolean
  showCenterGuides: boolean
  showThirds: boolean
  snapEnabled: boolean
}
