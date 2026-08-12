import { color, opacity, pt, type Color, type Opacity, type PageSizeName, type Pt, isPageSizeName } from '@/lib/units'
import { createDefaultWritingMotion } from '@/lib/motion/presets'
import { effectsFromPen } from '@/lib/effects/docEffects'
import type { DocEffectStep } from '@/lib/effects/docEffects'
import { getPenPreset } from '@/lib/pens/registry'
import type { StylePresetId } from '@/lib/styles/presets'
import {
  createDefaultBookMeta,
  touchBookModified,
  type BookMeta,
} from '@/lib/document/book'
import { placementForRole } from '@/lib/document/placement'

export type { BookMeta, BookDefaults, BookSettings } from '@/lib/document/book'
export {
  createDefaultBookMeta,
  createBookId,
  nowIso,
  touchBookModified,
} from '@/lib/document/book'
export {
  defaultTopRightPlacement,
  placementForRole,
  type PlacementRole,
} from '@/lib/document/placement'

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

export function createDefaultArabicMarks(
  partial?: Partial<ArabicMarksStyle>,
): ArabicMarksStyle {
  return {
    enabled: false,
    color: color('#b23a48'),
    opacity: 1,
    inheritEffects: true,
    ...partial,
  }
}

export function normalizeArabicMarks(
  raw: Partial<ArabicMarksStyle> | undefined | null,
): ArabicMarksStyle {
  const base = createDefaultArabicMarks()
  if (!raw) return base
  return {
    enabled: Boolean(raw.enabled),
    color: color(String(raw.color ?? base.color)),
    opacity: Math.max(0, Math.min(1, Number(raw.opacity ?? base.opacity))),
    inheritEffects: raw.inheritEffects !== false,
  }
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

type WriterBlockBase = {
  id: string
  pageId: string
  blockTransform: BlockTransform
  style: TextBlockStyle
  writingMotion: WritingMotionConfig
  effects: DocEffectStep[]
  locked?: boolean
  visible?: boolean
  zIndex: number
  /** Optional per-block writer attribution (inherits book default when set at creation). */
  writer?: string
  /** When set, blocks with the same groupId move/transform together as a group. */
  groupId?: string | null
}

export type WriterTextBlock = WriterBlockBase & {
  type: 'text'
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
   * Uploaded signature photo or SVG as a data URL.
   * When set, the block renders as an image instead of shaped text.
   */
  imageUrl?: string | null
  imageMime?: SignatureImageMime | null
  /** Natural pixel size of the source image (for aspect-correct layout). */
  imageNaturalWidth?: number | null
  imageNaturalHeight?: number | null
  /** Display width in points (height follows aspect ratio). */
  imageWidthPt?: number | null
}

export function isImageSignature(
  block: WriterBlock,
): block is WriterSignatureBlock & { imageUrl: string } {
  return (
    block.type === 'signature' &&
    typeof block.imageUrl === 'string' &&
    block.imageUrl.length > 0
  )
}

/** Default on-page width for photo signatures (pt). */
export const DEFAULT_SIGNATURE_IMAGE_WIDTH_PT = 160

export function signatureImageSize(block: WriterSignatureBlock): {
  widthPt: number
  heightPt: number
} {
  const natW = Math.max(1, block.imageNaturalWidth ?? 1)
  const natH = Math.max(1, block.imageNaturalHeight ?? 1)
  const widthPt = Math.max(
    24,
    block.imageWidthPt ?? DEFAULT_SIGNATURE_IMAGE_WIDTH_PT,
  )
  return { widthPt, heightPt: (widthPt * natH) / natW }
}

export type WriterDateBlock = WriterBlockBase & {
  type: 'date'
  /** ISO YYYY-MM-DD */
  date: string
  format: DateFormat
  dateSource: 'fixed' | 'today'
}

/** Metadata label block (e.g. "Written by: Ali") — reuses text handwriting pipeline. */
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

/** @deprecated Use WriterBlock — kept as alias for migration */
export type TextBlock = WriterBlock

export type PagePaperOverrides = Partial<{
  baseColor: string
  noise: number
  shadow: number
  patternSpacingPt: number
  paperId: string
}>

export type { SafeAreaConfig, SafeAreaRect } from '@/lib/guides/types'
import type { SafeAreaConfig } from '@/lib/guides/types'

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

export function normalizeDocumentPage(
  raw: Partial<DocumentPage> & { id: string; name?: string },
  index: number,
): DocumentPage {
  return {
    id: raw.id,
    name: raw.name ?? `Page ${index + 1}`,
    pageNumber: typeof raw.pageNumber === 'number' ? raw.pageNumber : index + 1,
    locked: Boolean(raw.locked),
    visible: raw.visible !== false,
    paperOverrides: raw.paperOverrides,
    guidesOverrides: raw.guidesOverrides,
  }
}

export function renumberPages(pages: DocumentPage[]): DocumentPage[] {
  return pages.map((p, i) => ({ ...p, pageNumber: i + 1 }))
}

export type NamedMotionProfile = {
  id: string
  name: string
  config: WritingMotionConfig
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

export type WriterDocument = {
  docName: string
  /** Book metadata + defaults (Phase 1). Editor mirrors remain on this document. */
  book: BookMeta
  text: string
  /** Editor + layout writing direction (mirrors active block) */
  textDirection: 'rtl' | 'ltr'
  fontId: string
  customFonts: Array<{ id: string; name: string; dataUrl: string }>
  penId: string
  penParamOverrides: Record<string, number>
  effects: DocEffectStep[]
  paperId: string
  paperOverrides: Partial<{
    baseColor: string
    noise: number
    shadow: number
    patternSpacingPt: number
  }>
  uploadedPaperUrl: string | null
  layout: LayoutSettings
  blockTransform: BlockTransform
  writingMotion: WritingMotionConfig
  stylePresetId: StylePresetId
  pageSize: PageSizeName
  orientation: Orientation
  /** Used when pageSize === 'Custom' */
  customPage?: { widthPt: number; heightPt: number }
  blocks: WriterBlock[]
  pages: DocumentPage[]
  activePageId: string
  activeBlockId: string
  motionProfiles: NamedMotionProfile[]
  stylePresets: NamedStylePreset[]
  /** Reserved for future Write animation order UI */
  writingOrder?: 'document' | 'topBottom' | 'selectedFirst' | 'custom'
}

export type WriterFile = {
  version: 1 | 2 | 3
  kind: 'application/x-writer-document'
  document: WriterDocument
}

export function createId(prefix = 'block'): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
}

export function styleFromDocument(doc: WriterDocument): TextBlockStyle {
  return {
    fontId: doc.fontId,
    fontSize: doc.layout.fontSize,
    penId: doc.penId,
    penParamOverrides: { ...doc.penParamOverrides },
    inkColor: doc.layout.inkColor,
    opacity: doc.layout.opacity,
    letterSpacing: doc.layout.letterSpacing,
    lineSpacing: doc.layout.lineSpacing,
    penPressure: doc.layout.penPressure,
    textDirection: doc.textDirection,
    alignment: 'start',
    writingAngleDeg: doc.blockTransform.rotationDeg ?? 0,
    arabicMarks: normalizeArabicMarks(doc.layout.arabicMarks),
  }
}

export function cloneEffects(effects: DocEffectStep[]): DocEffectStep[] {
  return effects.map((e) => ({ ...e, id: e.id }))
}

export function cloneStyle(style: TextBlockStyle): TextBlockStyle {
  return {
    ...style,
    penParamOverrides: { ...style.penParamOverrides },
    inkColor: style.inkColor,
    opacity: style.opacity,
    fontSize: style.fontSize,
    letterSpacing: style.letterSpacing,
    arabicMarks: normalizeArabicMarks(style.arabicMarks),
  }
}

export function cloneMotion(m: WritingMotionConfig): WritingMotionConfig {
  return { ...m }
}

export function applyStyleToDocument(doc: WriterDocument, style: TextBlockStyle): WriterDocument {
  return {
    ...doc,
    fontId: style.fontId,
    penId: style.penId,
    penParamOverrides: { ...style.penParamOverrides },
    textDirection: style.textDirection,
    layout: {
      ...doc.layout,
      fontSize: style.fontSize,
      letterSpacing: style.letterSpacing,
      lineSpacing: style.lineSpacing,
      penPressure: style.penPressure,
      inkColor: style.inkColor,
      opacity: style.opacity,
      arabicMarks: normalizeArabicMarks(style.arabicMarks),
    },
  }
}

function monthNames(locale: 'en' | 'ar'): string[] {
  if (locale === 'ar') {
    return [
      'يناير',
      'فبراير',
      'مارس',
      'أبريل',
      'مايو',
      'يونيو',
      'يوليو',
      'أغسطس',
      'سبتمبر',
      'أكتوبر',
      'نوفمبر',
      'ديسمبر',
    ]
  }
  return [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]
}

function shortMonthNames(): string[] {
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
}

function toArabicDigits(s: string): string {
  return s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!)
}

export function formatDateValue(isoDate: string, format: DateFormat): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  const dd = String(d).padStart(2, '0')
  const mm = String(m).padStart(2, '0')
  const month = monthNames('en')[m - 1]!
  const short = shortMonthNames()[m - 1]!
  switch (format) {
    case 'DD MMMM YYYY':
      return `${dd} ${month} ${y}`
    case 'D MMMM YYYY':
      return `${d} ${month} ${y}`
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${y}`
    case 'DD-MM-YYYY':
      return `${dd}-${mm}-${y}`
    case 'MMMM D, YYYY':
      return `${month} ${d}, ${y}`
    case 'D MMM YYYY':
      return `${d} ${short} ${y}`
    case 'Arabic': {
      const arMonth = monthNames('ar')[m - 1]!
      return toArabicDigits(`${dd} ${arMonth} ${y}`)
    }
    default:
      return `${dd} ${month} ${y}`
  }
}

export function todayIsoLocal(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function resolveBlockText(block: WriterBlock): string {
  if (block.type === 'date') {
    const iso = block.dateSource === 'today' ? todayIsoLocal() : block.date
    return formatDateValue(iso, block.format)
  }
  if (block.type === 'writer') {
    const name = block.writer?.trim() || block.text.replace(/^Written by:\s*/i, '').trim()
    const label = (block.writerLabel ?? 'Written by').trim() || 'Written by'
    if (block.text && !block.writer) return block.text
    return `${label}: ${name || 'Writer'}`
  }
  return block.text
}

export function defaultWriterName(doc: WriterDocument): string {
  return (
    doc.book?.defaults?.writerName ||
    doc.book?.author ||
    'Writer'
  )
}

export function formatWriterLabel(writerName: string, label = 'Written by'): string {
  return `${label}: ${writerName.trim() || 'Writer'}`
}

export function createTextBlockStyle(partial?: Partial<TextBlockStyle>): TextBlockStyle {
  const { arabicMarks: marksPartial, ...rest } = partial ?? {}
  return {
    fontId: 'amiri',
    fontSize: pt(18),
    penId: 'fountain',
    penParamOverrides: {},
    inkColor: color('#1a3a6b'),
    opacity: opacity(1),
    letterSpacing: pt(0),
    lineSpacing: 1.6,
    penPressure: 0.75,
    textDirection: 'rtl',
    alignment: 'start',
    writingAngleDeg: -2,
    ...rest,
    arabicMarks: normalizeArabicMarks(marksPartial),
  }
}

export function createDefaultTextBlock(
  pageId: string,
  overrides?: Partial<WriterTextBlock> & { style?: Partial<TextBlockStyle> },
): WriterTextBlock {
  const pen = getPenPreset(overrides?.style?.penId ?? 'fountain')
  const style = createTextBlockStyle({
    ...overrides?.style,
    penParamOverrides: overrides?.style?.penParamOverrides ?? {},
  })
  return {
    id: overrides?.id ?? createId('block'),
    type: 'text',
    pageId,
    text: overrides?.text ?? 'New text',
    blockTransform: overrides?.blockTransform ?? {
      xPt: 0,
      yPt: 0,
      scale: 1,
      rotationDeg: -2,
    },
    style,
    writingMotion: overrides?.writingMotion
      ? cloneMotion(overrides.writingMotion)
      : createDefaultWritingMotion(),
    effects: overrides?.effects
      ? cloneEffects(overrides.effects)
      : effectsFromPen(pen),
    locked: overrides?.locked ?? false,
    visible: overrides?.visible ?? true,
    zIndex: overrides?.zIndex ?? 0,
    writer: overrides?.writer,
  }
}

export type SignaturePresetId =
  | 'formal'
  | 'elegant'
  | 'fast'
  | 'natural'
  | 'calligraphic'
  | 'simple'
  | 'custom'

export function signaturePresetStyle(
  preset: SignaturePresetId,
): { style: Partial<TextBlockStyle>; motion: WritingMotionConfig; effects: DocEffectStep[] } {
  const motion = createDefaultWritingMotion()
  switch (preset) {
    case 'formal':
      return {
        style: {
          fontId: 'amiri',
          fontSize: pt(28),
          penId: 'fountain',
          inkColor: color('#111827'),
          penPressure: 0.7,
          textDirection: 'ltr',
        },
        motion: { ...motion, preset: 'neat', amount: 0.2 },
        effects: effectsFromPen(getPenPreset('fountain')),
      }
    case 'elegant':
      return {
        style: {
          fontId: 'aref-ruqaa',
          fontSize: pt(32),
          penId: 'calligraphy',
          inkColor: color('#1a3a6b'),
          penPressure: 0.8,
          textDirection: 'ltr',
        },
        motion: { ...motion, preset: 'calligraphic', amount: 0.35 },
        effects: effectsFromPen(getPenPreset('calligraphy')),
      }
    case 'fast':
      return {
        style: {
          fontId: 'cairo',
          fontSize: pt(26),
          penId: 'gel',
          inkColor: color('#1a1a1a'),
          penPressure: 0.55,
          textDirection: 'ltr',
        },
        motion: { ...motion, preset: 'fast', amount: 0.5 },
        effects: effectsFromPen(getPenPreset('gel')),
      }
    case 'calligraphic':
      return {
        style: {
          fontId: 'aref-ruqaa',
          fontSize: pt(36),
          penId: 'calligraphy',
          inkColor: color('#0f172a'),
          penPressure: 0.85,
          textDirection: 'ltr',
        },
        motion: { ...motion, preset: 'calligraphic', amount: 0.45 },
        effects: effectsFromPen(getPenPreset('calligraphy')),
      }
    case 'simple':
      return {
        style: {
          fontId: 'noto-naskh',
          fontSize: pt(24),
          penId: 'ballpointBlue',
          inkColor: color('#1e3a8a'),
          penPressure: 0.5,
          textDirection: 'ltr',
        },
        motion: { ...motion, preset: 'none', enabled: false, amount: 0 },
        effects: effectsFromPen(getPenPreset('ballpointBlue')),
      }
    case 'natural':
    case 'custom':
    default:
      return {
        style: {
          fontId: 'amiri',
          fontSize: pt(32),
          penId: 'fountain',
          inkColor: color('#1a3a6b'),
          penPressure: 0.75,
          textDirection: 'ltr',
        },
        motion: { ...motion, preset: 'natural', amount: 0.4 },
        effects: effectsFromPen(getPenPreset('fountain')),
      }
  }
}

export function createSignatureBlock(
  pageId: string,
  text = 'Signature',
  preset: SignaturePresetId = 'natural',
  placement?: Partial<BlockTransform>,
  opts?: { writer?: string; pageSize?: PageSizeName; orientation?: Orientation; margins?: LayoutSettings['margins'] },
): WriterSignatureBlock {
  const bundle = signaturePresetStyle(preset)
  const style = createTextBlockStyle({
    ...bundle.style,
    textDirection: 'ltr',
    writingAngleDeg: -4,
  })
  const margins = opts?.margins ?? {
    top: pt(48),
    right: pt(48),
    bottom: pt(48),
    left: pt(48),
  }
  const auto = placementForRole('signature', {
    pageSize: opts?.pageSize ?? 'A4',
    orientation: opts?.orientation ?? 'portrait',
    margins,
  })
  return {
    id: createId('signature'),
    type: 'signature',
    pageId,
    text,
    imageUrl: null,
    imageMime: null,
    imageNaturalWidth: null,
    imageNaturalHeight: null,
    imageWidthPt: DEFAULT_SIGNATURE_IMAGE_WIDTH_PT,
    blockTransform: {
      xPt: placement?.xPt ?? auto.xPt,
      yPt: placement?.yPt ?? auto.yPt,
      scale: placement?.scale ?? auto.scale,
      rotationDeg: placement?.rotationDeg ?? auto.rotationDeg,
    },
    style,
    writingMotion: cloneMotion(bundle.motion),
    effects: cloneEffects(bundle.effects),
    locked: false,
    visible: true,
    zIndex: 10,
    writer: opts?.writer,
  }
}

export function createDateBlock(
  pageId: string,
  opts?: {
    date?: string
    format?: DateFormat
    dateSource?: 'fixed' | 'today'
    style?: Partial<TextBlockStyle>
    placement?: Partial<BlockTransform>
    writer?: string
    pageSize?: PageSizeName
    orientation?: Orientation
    margins?: LayoutSettings['margins']
  },
): WriterDateBlock {
  const pen = getPenPreset('fountain')
  const margins = opts?.margins ?? {
    top: pt(48),
    right: pt(48),
    bottom: pt(48),
    left: pt(48),
  }
  const auto = placementForRole('date', {
    pageSize: opts?.pageSize ?? 'A4',
    orientation: opts?.orientation ?? 'portrait',
    margins,
  })
  return {
    id: createId('date'),
    type: 'date',
    pageId,
    date: opts?.date ?? todayIsoLocal(),
    format: opts?.format ?? 'DD MMMM YYYY',
    dateSource: opts?.dateSource ?? 'fixed',
    blockTransform: {
      xPt: opts?.placement?.xPt ?? auto.xPt,
      yPt: opts?.placement?.yPt ?? auto.yPt,
      scale: opts?.placement?.scale ?? auto.scale,
      rotationDeg: opts?.placement?.rotationDeg ?? auto.rotationDeg,
    },
    style: createTextBlockStyle({
      fontId: 'aref-ruqaa',
      fontSize: pt(16),
      textDirection: 'ltr',
      writingAngleDeg: -1,
      ...opts?.style,
    }),
    writingMotion: createDefaultWritingMotion(),
    effects: effectsFromPen(pen),
    locked: false,
    visible: true,
    zIndex: 5,
    writer: opts?.writer,
  }
}

export function createWriterBlock(
  pageId: string,
  opts?: {
    writerName?: string
    writerLabel?: string
    style?: Partial<TextBlockStyle>
    placement?: Partial<BlockTransform>
    pageSize?: PageSizeName
    orientation?: Orientation
    margins?: LayoutSettings['margins']
    writingMotion?: WritingMotionConfig
    effects?: DocEffectStep[]
  },
): WriterMetaBlock {
  const writerName = opts?.writerName?.trim() || 'Writer'
  const writerLabel = opts?.writerLabel ?? 'Written by'
  const text = formatWriterLabel(writerName, writerLabel)
  const pen = getPenPreset(opts?.style?.penId ?? 'fountain')
  const margins = opts?.margins ?? {
    top: pt(48),
    right: pt(48),
    bottom: pt(48),
    left: pt(48),
  }
  const auto = placementForRole('writer', {
    pageSize: opts?.pageSize ?? 'A4',
    orientation: opts?.orientation ?? 'portrait',
    margins,
  })
  return {
    id: createId('writer'),
    type: 'writer',
    pageId,
    text,
    writerLabel,
    writer: writerName,
    blockTransform: {
      xPt: opts?.placement?.xPt ?? auto.xPt,
      yPt: opts?.placement?.yPt ?? auto.yPt,
      scale: opts?.placement?.scale ?? auto.scale,
      rotationDeg: opts?.placement?.rotationDeg ?? auto.rotationDeg,
    },
    style: createTextBlockStyle({
      fontId: 'aref-ruqaa',
      fontSize: pt(14),
      penId: 'fountain',
      inkColor: color('#334155'),
      textDirection: 'ltr',
      writingAngleDeg: -1,
      penPressure: 0.55,
      ...opts?.style,
    }),
    writingMotion: opts?.writingMotion
      ? cloneMotion(opts.writingMotion)
      : { ...createDefaultWritingMotion(), preset: 'neat', amount: 0.15 },
    effects: opts?.effects ? cloneEffects(opts.effects) : effectsFromPen(pen),
    locked: false,
    visible: true,
    zIndex: 8,
  }
}

export function cloneBlock(
  source: WriterBlock,
  opts?: { offset?: boolean; newSeed?: boolean; pageId?: string },
): WriterBlock {
  const offset = opts?.offset !== false
  const dx = offset ? 12 : 0
  const dy = offset ? 12 : 0
  const motion = cloneMotion(source.writingMotion)
  if (opts?.newSeed !== false) {
    motion.seed = Math.floor(Math.random() * 9998) + 1
  }
  const base = {
    id: createId(source.type === 'text' ? 'block' : source.type),
    pageId: opts?.pageId ?? source.pageId,
    blockTransform: {
      ...source.blockTransform,
      xPt: source.blockTransform.xPt + dx,
      yPt: source.blockTransform.yPt + dy,
    },
    style: cloneStyle(source.style),
    writingMotion: motion,
    effects: cloneEffects(source.effects).map((e) => ({
      ...e,
      id: `${e.type}-${Math.random().toString(36).slice(2, 9)}`,
    })),
    locked: source.locked,
    visible: source.visible,
    zIndex: source.zIndex + (offset ? 1 : 0),
    writer: source.writer,
    groupId: source.groupId ?? null,
  }
  if (source.type === 'date') {
    return {
      ...base,
      type: 'date',
      date: source.date,
      format: source.format,
      dateSource: source.dateSource,
    }
  }
  if (source.type === 'signature') {
    return {
      ...base,
      type: 'signature',
      text: source.text,
      imageUrl: source.imageUrl ?? null,
      imageMime: source.imageMime ?? null,
      imageNaturalWidth: source.imageNaturalWidth ?? null,
      imageNaturalHeight: source.imageNaturalHeight ?? null,
      imageWidthPt: source.imageWidthPt ?? DEFAULT_SIGNATURE_IMAGE_WIDTH_PT,
    }
  }
  if (source.type === 'writer') {
    return {
      ...base,
      type: 'writer',
      text: source.text,
      writerLabel: source.writerLabel,
    }
  }
  return {
    ...base,
    type: 'text',
    text: source.text,
  }
}

/** Alias used by plan / UX naming */
export const cloneTextBlock = cloneBlock

export function migrateThinBlock(
  raw: Record<string, unknown>,
  docStyle: TextBlockStyle,
  docMotion: WritingMotionConfig,
  docEffects: DocEffectStep[],
  zIndex: number,
): WriterBlock {
  const type = (raw.type as BlockType) || 'text'
  const writer =
    typeof raw.writer === 'string' && raw.writer.length > 0 ? raw.writer : undefined
  const base = {
    id: String(raw.id ?? createId('block')),
    pageId: String(raw.pageId ?? 'page-1'),
    blockTransform: (raw.blockTransform as BlockTransform) ?? {
      xPt: 0,
      yPt: 0,
      scale: 1,
      rotationDeg: -2,
    },
    style: (() => {
      if (!raw.style) return cloneStyle(docStyle)
      const merged = { ...docStyle, ...(raw.style as TextBlockStyle) }
      const rawMarks = (raw.style as { arabicMarks?: Partial<ArabicMarksStyle> }).arabicMarks
      return {
        ...merged,
        arabicMarks: normalizeArabicMarks(rawMarks ?? docStyle.arabicMarks),
      }
    })(),
    writingMotion: raw.writingMotion
      ? { ...docMotion, ...(raw.writingMotion as WritingMotionConfig) }
      : cloneMotion(docMotion),
    effects: Array.isArray(raw.effects)
      ? cloneEffects(raw.effects as DocEffectStep[])
      : cloneEffects(docEffects),
    locked: Boolean(raw.locked),
    visible: raw.visible !== false,
    zIndex: typeof raw.zIndex === 'number' ? raw.zIndex : zIndex,
    writer,
    groupId: typeof raw.groupId === 'string' ? raw.groupId : null,
  }
  if (type === 'date') {
    return {
      ...base,
      type: 'date',
      date: String(raw.date ?? todayIsoLocal()),
      format: (raw.format as DateFormat) ?? 'DD MMMM YYYY',
      dateSource: raw.dateSource === 'today' ? 'today' : 'fixed',
    }
  }
  if (type === 'signature') {
    const imageUrl =
      typeof raw.imageUrl === 'string' && raw.imageUrl.length > 0
        ? raw.imageUrl
        : null
    const mimeRaw = typeof raw.imageMime === 'string' ? raw.imageMime : null
    const imageMime: SignatureImageMime | null =
      mimeRaw === 'image/png' ||
      mimeRaw === 'image/jpeg' ||
      mimeRaw === 'image/webp' ||
      mimeRaw === 'image/svg+xml'
        ? mimeRaw
        : null
    return {
      ...base,
      type: 'signature',
      text: String(raw.text ?? 'Signature'),
      imageUrl,
      imageMime,
      imageNaturalWidth:
        typeof raw.imageNaturalWidth === 'number' ? raw.imageNaturalWidth : null,
      imageNaturalHeight:
        typeof raw.imageNaturalHeight === 'number'
          ? raw.imageNaturalHeight
          : null,
      imageWidthPt:
        typeof raw.imageWidthPt === 'number'
          ? raw.imageWidthPt
          : DEFAULT_SIGNATURE_IMAGE_WIDTH_PT,
    }
  }
  if (type === 'writer') {
    const writerName = writer ?? 'Writer'
    const writerLabel =
      typeof raw.writerLabel === 'string' ? raw.writerLabel : 'Written by'
    return {
      ...base,
      type: 'writer',
      writer: writerName,
      writerLabel,
      text: String(raw.text ?? formatWriterLabel(writerName, writerLabel)),
    }
  }
  return {
    ...base,
    type: 'text',
    text: String(raw.text ?? ''),
  }
}

export function createDefaultDocument(): WriterDocument {
  const pageId = 'page-1'
  const blockId = 'block-1'
  const pen = getPenPreset('fountain')
  const sample =
    'مرحباً بكم في محاكي الخط اليدوي.\nاكتب نصاً عربياً هنا ليظهر بخط يشبه الكتابة اليدوية.'
  const style = createTextBlockStyle({
    fontId: 'amiri',
    fontSize: pt(18),
    penId: 'fountain',
    inkColor: color('#1a3a6b'),
    textDirection: 'rtl',
    writingAngleDeg: -2,
  })
  const writingMotion = createDefaultWritingMotion()
  const effects = effectsFromPen(pen)
  const blockTransform: BlockTransform = { xPt: 0, yPt: 0, scale: 1, rotationDeg: -2 }
  const book = createDefaultBookMeta({
    title: 'Untitled',
    author: 'Writer',
    defaults: {
      pageSize: 'A4',
      orientation: 'portrait',
      fontId: 'amiri',
      penId: 'fountain',
      paperId: 'lined',
      writerName: 'Writer',
    },
  })
  const block: WriterTextBlock = {
    id: blockId,
    type: 'text',
    text: sample,
    pageId,
    blockTransform: { ...blockTransform },
    style: cloneStyle(style),
    writingMotion: cloneMotion(writingMotion),
    effects: cloneEffects(effects),
    locked: false,
    visible: true,
    zIndex: 0,
    writer: book.defaults.writerName,
  }
  return {
    docName: 'Untitled.wrdoc',
    book,
    text: sample,
    textDirection: 'rtl',
    fontId: 'amiri',
    customFonts: [],
    penId: 'fountain',
    penParamOverrides: {},
    effects: cloneEffects(effects),
    paperId: 'lined',
    paperOverrides: {},
    uploadedPaperUrl: null,
    layout: {
      fontSize: pt(18),
      letterSpacing: pt(0),
      lineSpacing: 1.6,
      margins: { top: pt(48), right: pt(48), bottom: pt(48), left: pt(48) },
      paperPadding: pt(12),
      rotationDeg: 0,
      opacity: opacity(1),
      inkColor: color('#1a3a6b'),
      arabicMarks: createDefaultArabicMarks(),
      randomness: 0.35,
      seed: 42,
      penPressure: 0.75,
      writingSpeed: 0.5,
    },
    blockTransform: { ...blockTransform },
    writingMotion: cloneMotion(writingMotion),
    stylePresetId: 'natural',
    pageSize: 'A4',
    orientation: 'portrait',
    customPage: { widthPt: 1080, heightPt: 1080 },
    blocks: [block],
    pages: [
      normalizeDocumentPage({ id: pageId, name: 'Page 1', pageNumber: 1 }, 0),
    ],
    activePageId: pageId,
    activeBlockId: blockId,
    motionProfiles: [],
    stylePresets: [],
    writingOrder: 'document',
  }
}

export function toWriterFile(document: WriterDocument): WriterFile {
  const touched: WriterDocument = {
    ...document,
    book: touchBookModified(document.book ?? createDefaultBookMeta({ title: document.docName })),
    docName: document.docName,
  }
  // Keep title in sync with docName for UX
  if (touched.book.title === 'Untitled' || !touched.book.title) {
    touched.book = {
      ...touched.book,
      title: touched.docName.replace(/\.wrdoc$/i, '') || 'Untitled',
    }
  }
  return {
    version: 3,
    kind: 'application/x-writer-document',
    document: touched,
  }
}

function migrateDocument(doc: WriterDocument): WriterDocument {
  const base = createDefaultDocument()
  const rawPages = Array.isArray(doc.pages) ? doc.pages : base.pages
  const pages = renumberPages(
    rawPages.map((p, i) =>
      normalizeDocumentPage(
        typeof p === 'object' && p && 'id' in p
          ? (p as DocumentPage)
          : { id: `page-${i + 1}`, name: `Page ${i + 1}` },
        i,
      ),
    ),
  )

  const book =
    doc.book && typeof doc.book === 'object' && doc.book.id
      ? createDefaultBookMeta({
          ...doc.book,
          defaults: {
            ...(doc.book.defaults ?? {}),
            pageSize: doc.book.defaults?.pageSize ?? doc.pageSize ?? base.pageSize,
            orientation:
              doc.book.defaults?.orientation ?? doc.orientation ?? base.orientation,
            fontId: doc.book.defaults?.fontId ?? doc.fontId ?? base.fontId,
            penId: doc.book.defaults?.penId ?? doc.penId ?? base.penId,
            paperId: doc.book.defaults?.paperId ?? doc.paperId ?? base.paperId,
            writerName:
              doc.book.defaults?.writerName ?? doc.book.author ?? 'Writer',
          },
        })
      : createDefaultBookMeta({
          title: (doc.docName ?? 'Untitled').replace(/\.wrdoc$/i, '') || 'Untitled',
          author: 'Writer',
          defaults: {
            pageSize: doc.pageSize ?? 'A4',
            orientation: doc.orientation ?? 'portrait',
            fontId: doc.fontId ?? 'amiri',
            penId: doc.penId ?? 'fountain',
            paperId: doc.paperId ?? 'lined',
            writerName: 'Writer',
          },
        })

  const merged: WriterDocument = {
    ...base,
    ...doc,
    book,
    layout: {
      ...base.layout,
      ...doc.layout,
      writingSpeed: doc.layout?.writingSpeed ?? base.layout.writingSpeed,
      arabicMarks: normalizeArabicMarks(
        doc.layout?.arabicMarks ?? base.layout.arabicMarks,
      ),
    },
    blockTransform: doc.blockTransform ?? base.blockTransform,
    writingMotion: doc.writingMotion ?? (() => {
      const m = createDefaultWritingMotion()
      if (doc.layout?.randomness != null) m.amount = doc.layout.randomness
      if (doc.layout?.seed != null) m.seed = doc.layout.seed
      return m
    })(),
    effects:
      doc.effects?.length
        ? doc.effects
        : effectsFromPen(getPenPreset(doc.penId ?? 'fountain')),
    stylePresetId: doc.stylePresetId ?? 'custom',
    docName: doc.docName ?? 'Untitled.wrdoc',
    textDirection: doc.textDirection === 'ltr' ? 'ltr' : 'rtl',
    pages: pages.length ? pages : base.pages,
    activePageId: doc.activePageId ?? pages[0]?.id ?? 'page-1',
    activeBlockId: doc.activeBlockId ?? 'block-1',
    motionProfiles: doc.motionProfiles ?? [],
    stylePresets: doc.stylePresets ?? [],
    writingOrder: doc.writingOrder ?? 'document',
    pageSize: isPageSizeName(String(doc.pageSize)) ? (doc.pageSize as PageSizeName) : 'A4',
    customPage: doc.customPage ?? base.customPage,
    blocks: [],
  }

  const docStyle = styleFromDocument(merged)
  const rawBlocks = Array.isArray(doc.blocks) ? doc.blocks : undefined
  if (!rawBlocks || rawBlocks.length === 0) {
    merged.blocks = [
      migrateThinBlock(
        {
          id: 'block-1',
          type: 'text',
          text: doc.text ?? base.text,
          pageId: merged.pages[0]?.id ?? 'page-1',
          blockTransform: doc.blockTransform ?? base.blockTransform,
          writer: merged.book.defaults.writerName,
        },
        docStyle,
        merged.writingMotion,
        merged.effects,
        0,
      ),
    ]
  } else {
    merged.blocks = rawBlocks.map((b, i) =>
      migrateThinBlock(
        b as unknown as Record<string, unknown>,
        docStyle,
        merged.writingMotion,
        merged.effects,
        i,
      ),
    )
  }

  if (merged.blockTransform.rotationDeg == null) {
    merged.blockTransform.rotationDeg = merged.layout.rotationDeg ?? 0
  }

  const active = merged.blocks.find((b) => b.id === merged.activeBlockId) ?? merged.blocks[0]
  if (active) {
    return activateBlock({ ...merged, activeBlockId: active.id }, active.id)
  }
  return merged
}

/** Explicit v1 → v2 Book migration (also applied by parseWriterFile). */
export function migrateV1ToV2(file: {
  version: number
  kind: string
  document: WriterDocument
}): WriterFile {
  if (file.kind !== 'application/x-writer-document') {
    throw new Error('Unsupported Writer document format')
  }
  const document = migrateDocument(file.document)
  return {
    version: 2,
    kind: 'application/x-writer-document',
    document,
  }
}

/** v2 → v3: structure unchanged; version bump only. */
export function migrateV2ToV3(file: WriterFile): WriterFile {
  return { ...file, version: 3 }
}

export function parseWriterFile(json: string): WriterFile {
  const parsed = JSON.parse(json) as WriterFile
  if (
    (parsed.version !== 1 && parsed.version !== 2 && parsed.version !== 3) ||
    parsed.kind !== 'application/x-writer-document'
  ) {
    throw new Error('Unsupported Writer document format')
  }
  // Migrate v1/v2 through the full pipeline
  if (parsed.version === 1 || parsed.version === 2) {
    return migrateV2ToV3(migrateV1ToV2(parsed))
  }
  // v3: still run document normalization to ensure all fields are present
  return migrateV2ToV3(migrateV1ToV2({ ...parsed, version: 1 }))
}

export function serializeWriterFile(file: WriterFile): string {
  const out: WriterFile = {
    ...file,
    version: 3,
    document: file.document,
  }
  return JSON.stringify(out, null, 2)
}

/** Sync top-level mirrors into the active block (authoritative). */
export function syncActiveBlock(doc: WriterDocument): WriterDocument {
  const blocks = doc.blocks.map((b) => {
    if (b.id !== doc.activeBlockId) return b
    const style = styleFromDocument(doc)
    const nextStyle = cloneStyle(style)
    const nextMotion = cloneMotion(doc.writingMotion)
    const nextEffects = cloneEffects(doc.effects)
    const nextTransform = { ...doc.blockTransform }
    if (b.type === 'date') {
      return {
        ...b,
        blockTransform: nextTransform,
        style: nextStyle,
        writingMotion: nextMotion,
        effects: nextEffects,
      }
    }
    if (b.type === 'writer') {
      return {
        ...b,
        text: doc.text,
        blockTransform: nextTransform,
        style: nextStyle,
        writingMotion: nextMotion,
        effects: nextEffects,
        writer: b.writer,
      }
    }
    return {
      ...b,
      text: doc.text,
      blockTransform: nextTransform,
      style: nextStyle,
      writingMotion: nextMotion,
      effects: nextEffects,
    }
  })
  return { ...doc, blocks }
}

export function activateBlock(doc: WriterDocument, blockId: string): WriterDocument {
  // Only flush the previous active block when switching away from it.
  // If activeBlockId was already set to the target, syncing would overwrite
  // that block with stale top-level mirrors (e.g. body text onto a signature).
  const base = doc.activeBlockId !== blockId ? syncActiveBlock(doc) : doc
  const block = base.blocks.find((b) => b.id === blockId)
  if (!block) return base
  const withStyle = applyStyleToDocument(base, block.style)
  const text = resolveBlockText(block)
  return {
    ...withStyle,
    activeBlockId: blockId,
    activePageId: block.pageId,
    text,
    blockTransform: { ...block.blockTransform },
    writingMotion: cloneMotion(block.writingMotion),
    effects: cloneEffects(block.effects),
    penParamOverrides: { ...block.style.penParamOverrides },
    layout: {
      ...withStyle.layout,
      seed: block.writingMotion.seed,
      randomness: block.writingMotion.amount,
    },
  }
}

export function updateBlocksByIds(
  doc: WriterDocument,
  ids: string[],
  updater: (block: WriterBlock) => WriterBlock,
): WriterDocument {
  const idSet = new Set(ids)
  const blocks = doc.blocks.map((b) => (idSet.has(b.id) ? updater(b) : b))
  let next: WriterDocument = { ...doc, blocks }
  if (idSet.has(doc.activeBlockId)) {
    const block = blocks.find((b) => b.id === doc.activeBlockId)
    if (block) {
      // Mirror updated block into document fields without syncActiveBlock
      // (which would clobber the just-applied style).
      const withStyle = applyStyleToDocument(next, block.style)
      next = {
        ...withStyle,
        text: resolveBlockText(block),
        blockTransform: { ...block.blockTransform },
        writingMotion: cloneMotion(block.writingMotion),
        effects: cloneEffects(block.effects),
        penParamOverrides: { ...block.style.penParamOverrides },
        layout: {
          ...withStyle.layout,
          seed: block.writingMotion.seed,
          randomness: block.writingMotion.amount,
        },
      }
    }
  }
  return next
}

export function applyStyleToBlocks(
  doc: WriterDocument,
  ids: string[],
  style: TextBlockStyle,
  motion?: WritingMotionConfig,
  effects?: DocEffectStep[],
): WriterDocument {
  return updateBlocksByIds(doc, ids, (b) => ({
    ...b,
    style: cloneStyle(style),
    ...(motion ? { writingMotion: cloneMotion(motion) } : {}),
    ...(effects ? { effects: cloneEffects(effects) } : {}),
  }))
}

export function sortBlocksByZ(blocks: WriterBlock[]): WriterBlock[] {
  return [...blocks].sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id))
}

export function blocksOnPage(doc: WriterDocument, pageId?: string): WriterBlock[] {
  const pid = pageId ?? doc.activePageId
  // Document order (for Write animation / ink group indexing)
  return doc.blocks.filter((b) => b.pageId === pid && b.visible !== false)
}

export function blocksOnPageByZ(doc: WriterDocument, pageId?: string): WriterBlock[] {
  return sortBlocksByZ(blocksOnPage(doc, pageId))
}

export function isPageLocked(doc: WriterDocument, pageId?: string): boolean {
  const pid = pageId ?? doc.activePageId
  return Boolean(doc.pages.find((p) => p.id === pid)?.locked)
}

export function duplicatePage(doc: WriterDocument, pageId: string): WriterDocument {
  const page = doc.pages.find((p) => p.id === pageId)
  if (!page) return doc
  const newPageId = createId('page')
  const idx = doc.pages.findIndex((p) => p.id === pageId)
  const newPage = normalizeDocumentPage(
    {
      ...page,
      id: newPageId,
      name: `${page.name} copy`,
      locked: false,
    },
    idx + 1,
  )
  const sourceBlocks = doc.blocks.filter((b) => b.pageId === pageId)
  const cloned = sourceBlocks.map((b) =>
    cloneBlock(b, { offset: false, newSeed: true, pageId: newPageId }),
  )
  const pages = [...doc.pages]
  pages.splice(idx + 1, 0, newPage)
  return {
    ...doc,
    pages: renumberPages(pages),
    blocks: [...doc.blocks, ...cloned],
    book: touchBookModified(doc.book),
  }
}

export function movePage(doc: WriterDocument, pageId: string, direction: -1 | 1): WriterDocument {
  const idx = doc.pages.findIndex((p) => p.id === pageId)
  if (idx < 0) return doc
  const target = idx + direction
  if (target < 0 || target >= doc.pages.length) return doc
  const pages = [...doc.pages]
  const [item] = pages.splice(idx, 1)
  if (!item) return doc
  pages.splice(target, 0, item)
  return {
    ...doc,
    pages: renumberPages(pages),
    book: touchBookModified(doc.book),
  }
}

export function renamePage(doc: WriterDocument, pageId: string, name: string): WriterDocument {
  const pages = doc.pages.map((p) =>
    p.id === pageId ? { ...p, name: name.trim() || p.name } : p,
  )
  return { ...doc, pages, book: touchBookModified(doc.book) }
}

export function setPageLocked(
  doc: WriterDocument,
  pageId: string,
  locked: boolean,
): WriterDocument {
  const pages = doc.pages.map((p) => (p.id === pageId ? { ...p, locked } : p))
  return { ...doc, pages, book: touchBookModified(doc.book) }
}

export function setPageVisible(
  doc: WriterDocument,
  pageId: string,
  visible: boolean,
): WriterDocument {
  const pages = doc.pages.map((p) => (p.id === pageId ? { ...p, visible } : p))
  return { ...doc, pages, book: touchBookModified(doc.book) }
}

export function copyBlocksToPage(
  doc: WriterDocument,
  sourcePageId: string,
  targetPageId: string,
  blockIds?: string[],
): WriterDocument {
  if (!doc.pages.some((p) => p.id === targetPageId)) return doc
  const idSet = blockIds?.length ? new Set(blockIds) : null
  const source = doc.blocks.filter(
    (b) => b.pageId === sourcePageId && (!idSet || idSet.has(b.id)),
  )
  if (!source.length) return doc
  const cloned = source.map((b) =>
    cloneBlock(b, { offset: true, newSeed: true, pageId: targetPageId }),
  )
  return {
    ...doc,
    blocks: [...doc.blocks, ...cloned],
    book: touchBookModified(doc.book),
  }
}

/**
 * Reorder blocks on a page. `orderedIds` is front-to-back (index 0 = highest zIndex).
 * Returns the same doc if the id set does not match the page's blocks.
 */
export function reorderBlocksOnPage(
  doc: WriterDocument,
  pageId: string,
  orderedIds: string[],
): WriterDocument {
  const pageBlocks = doc.blocks.filter((b) => b.pageId === pageId)
  if (orderedIds.length !== pageBlocks.length) return doc
  const idSet = new Set(orderedIds)
  if (!pageBlocks.every((b) => idSet.has(b.id))) return doc
  const zById = new Map(orderedIds.map((id, i) => [id, orderedIds.length - i]))
  return {
    ...doc,
    blocks: doc.blocks.map((b) =>
      b.pageId === pageId && zById.has(b.id)
        ? { ...b, zIndex: zById.get(b.id)! }
        : b,
    ),
    book: touchBookModified(doc.book),
  }
}

/**
 * Reorder blocks on a page in document/write order.
 * `orderedIds` is top-to-bottom (index 0 = writes first).
 * Other pages' blocks keep their relative positions; this page's blocks
 * are emitted contiguously at the first occurrence of a page block.
 */
export function reorderBlocksDocumentOrder(
  doc: WriterDocument,
  pageId: string,
  orderedIds: string[],
): WriterDocument {
  const pageBlocks = doc.blocks.filter((b) => b.pageId === pageId)
  if (orderedIds.length !== pageBlocks.length) return doc
  const byId = new Map(pageBlocks.map((b) => [b.id, b]))
  if (!orderedIds.every((id) => byId.has(id))) return doc
  if (orderedIds.every((id, i) => pageBlocks[i]?.id === id)) return doc

  const orderedPageBlocks = orderedIds.map((id) => byId.get(id)!)
  let inserted = false
  const nextBlocks: WriterBlock[] = []
  for (const b of doc.blocks) {
    if (b.pageId !== pageId) {
      nextBlocks.push(b)
      continue
    }
    if (!inserted) {
      nextBlocks.push(...orderedPageBlocks)
      inserted = true
    }
  }

  return {
    ...doc,
    blocks: nextBlocks,
    writingOrder: 'custom',
    book: touchBookModified(doc.book),
  }
}

export function updateBookMeta(
  doc: WriterDocument,
  partial: Partial<BookMeta> & { defaults?: Partial<BookMeta['defaults']> },
): WriterDocument {
  const book = createDefaultBookMeta({
    ...doc.book,
    ...partial,
    defaults: { ...doc.book.defaults, ...partial.defaults },
    id: doc.book.id,
    createdAt: doc.book.createdAt,
  })
  return {
    ...doc,
    book: touchBookModified(book),
    docName: partial.title
      ? `${partial.title.replace(/\.wrdoc$/i, '')}.wrdoc`
      : doc.docName,
  }
}
