/**
 * Block creation, cloning, style, and manipulation.
 * This module owns normalizeArabicMarks, createDefaultArabicMarks, and the clone utilities.
 */
import { color, opacity, pt, type PageSizeName } from '@/lib/units'
import { applyMotionPreset, createDefaultWritingMotion } from '@/lib/motion/presets'
import type { DocEffectStep } from '@/lib/effects/docEffects'
import { placementForRole } from './placement'
import { clampBlockTransform, defaultBlockFrameWidth } from './transform'
import type {
  ArabicMarksStyle,
  BlockTransform,
  BlockType,
  DateFormat,
  LayoutSettings,
  Orientation,
  SignatureImageMime,
  TextBlockRole,
  TextBlockStyle,
  WriterBlock,
  WriterDateBlock,
  WriterDocument,
  WriterMetaBlock,
  WriterSignatureBlock,
  WriterTextBlock,
  WritingMotionConfig,
} from './types'

// ---------------------------------------------------------------------------
// ID generation
// ---------------------------------------------------------------------------

export function createId(prefix = 'block'): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
}

// ---------------------------------------------------------------------------
// Arabic marks
// ---------------------------------------------------------------------------

export function createDefaultArabicMarks(partial?: Partial<ArabicMarksStyle>): ArabicMarksStyle {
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

// ---------------------------------------------------------------------------
// Clone utilities
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Style factory
// ---------------------------------------------------------------------------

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

/** Flat handwriting motion — new elements start without realism styling. */
export function createNeutralWritingMotion(seed = 42): WritingMotionConfig {
  return applyMotionPreset('none', seed)
}

/** Seed block style from book.defaults only (never from another block). */
export function styleFromBookDefaults(doc: WriterDocument): TextBlockStyle {
  return createTextBlockStyle({
    fontId: doc.book.defaults.fontId,
    penId: doc.book.defaults.penId,
  })
}

export function textRoleDefaults(role: TextBlockRole): Partial<TextBlockStyle> {
  switch (role) {
    case 'quote':
      return {
        fontId: 'aref-ruqaa',
        fontSize: pt(28),
        lineSpacing: 1.7,
        alignment: 'center',
        textDirection: 'rtl',
      }
    case 'poem':
      return {
        fontId: 'amiri',
        fontSize: pt(22),
        lineSpacing: 2,
        alignment: 'center',
        textDirection: 'rtl',
      }
    case 'verse':
      return {
        fontId: 'scheherazade',
        fontSize: pt(26),
        lineSpacing: 2.1,
        alignment: 'center',
        textDirection: 'rtl',
      }
    case 'paragraph':
    default:
      return {
        fontId: 'amiri',
        fontSize: pt(18),
        lineSpacing: 1.6,
        alignment: 'start',
        textDirection: 'rtl',
      }
  }
}

// ---------------------------------------------------------------------------
// Document ↔ block style bridges
// (Used by engine adapter documentForBlock + legacy activateBlock / syncActiveBlock)
// ---------------------------------------------------------------------------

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
      alignment: style.alignment ?? 'start',
    },
  }
}

// ---------------------------------------------------------------------------
// Date / text helpers
// ---------------------------------------------------------------------------

function monthNames(locale: 'en' | 'ar'): string[] {
  if (locale === 'ar') {
    return [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
    ]
  }
  return [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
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
    case 'DD MMMM YYYY': return `${dd} ${month} ${y}`
    case 'D MMMM YYYY':  return `${d} ${month} ${y}`
    case 'DD/MM/YYYY':   return `${dd}/${mm}/${y}`
    case 'DD-MM-YYYY':   return `${dd}-${mm}-${y}`
    case 'MMMM D, YYYY': return `${month} ${d}, ${y}`
    case 'D MMM YYYY':   return `${d} ${short} ${y}`
    case 'Arabic': {
      const arMonth = monthNames('ar')[m - 1]!
      return toArabicDigits(`${dd} ${arMonth} ${y}`)
    }
    default: return `${dd} ${month} ${y}`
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
  return doc.book?.defaults?.writerName || doc.book?.author || 'Writer'
}

export function formatWriterLabel(writerName: string, label = 'Written by'): string {
  return `${label}: ${writerName.trim() || 'Writer'}`
}

// ---------------------------------------------------------------------------
// Signature image helpers
// ---------------------------------------------------------------------------

export const DEFAULT_SIGNATURE_IMAGE_WIDTH_PT = 160

export function isImageSignature(
  block: WriterBlock,
): block is WriterSignatureBlock & { imageUrl: string } {
  return (
    block.type === 'signature' &&
    typeof block.imageUrl === 'string' &&
    block.imageUrl.length > 0
  )
}

export function signatureImageSize(block: WriterSignatureBlock): {
  widthPt: number
  heightPt: number
} {
  const natW = Math.max(1, block.imageNaturalWidth ?? 1)
  const natH = Math.max(1, block.imageNaturalHeight ?? 1)
  const widthPt = Math.max(24, block.imageWidthPt ?? DEFAULT_SIGNATURE_IMAGE_WIDTH_PT)
  return { widthPt, heightPt: (widthPt * natH) / natW }
}

// ---------------------------------------------------------------------------
// Block creation
// ---------------------------------------------------------------------------

export function createDefaultTextBlock(
  pageId: string,
  overrides?: Omit<Partial<WriterTextBlock>, 'style'> & {
    style?: Partial<TextBlockStyle>
    /** When set, used to seed frame width if overrides.blockTransform.width is omitted. */
    pageFrame?: {
      pageSize: PageSizeName
      orientation: Orientation
      margins: LayoutSettings['margins']
      customPage?: { widthPt: number; heightPt: number }
    }
  },
): WriterTextBlock {
  const role = overrides?.role
  const style = createTextBlockStyle({
    ...(role ? textRoleDefaults(role) : {}),
    ...overrides?.style,
    penParamOverrides: overrides?.style?.penParamOverrides ?? {},
  })
  let blockTransform: BlockTransform =
    overrides?.blockTransform ?? { xPt: 0, yPt: 0, scale: 1, rotationDeg: -2 }
  if (blockTransform.width == null && overrides?.pageFrame) {
    blockTransform = {
      ...blockTransform,
      width: defaultBlockFrameWidth(overrides.pageFrame),
    }
  }
  blockTransform = clampBlockTransform(blockTransform)
  return {
    id: overrides?.id ?? createId('block'),
    type: 'text',
    role,
    pageId,
    text: overrides?.text ?? 'New text',
    blockTransform,
    style,
    writingMotion: overrides?.writingMotion
      ? cloneMotion(overrides.writingMotion)
      : createNeutralWritingMotion(),
    // New elements start with no effects — users opt in via Effects panel / Apply pen effects.
    effects: overrides?.effects ? cloneEffects(overrides.effects) : [],
    locked: overrides?.locked ?? false,
    visible: overrides?.visible ?? true,
    zIndex: overrides?.zIndex ?? 0,
    writer: overrides?.writer,
  }
}

export type SignaturePresetId =
  | 'formal' | 'elegant' | 'fast' | 'natural' | 'calligraphic' | 'simple' | 'custom'

export function signaturePresetStyle(
  preset: SignaturePresetId,
): { style: Partial<TextBlockStyle>; motion: WritingMotionConfig; effects: DocEffectStep[] } {
  const motion = createDefaultWritingMotion()
  switch (preset) {
    case 'formal':
      return {
        style: { fontId: 'amiri', fontSize: pt(28), penId: 'fountain', inkColor: color('#111827'), penPressure: 0.7, textDirection: 'ltr' },
        motion: { ...motion, preset: 'neat', amount: 0.2 },
        effects: [],
      }
    case 'elegant':
      return {
        style: { fontId: 'aref-ruqaa', fontSize: pt(32), penId: 'calligraphy', inkColor: color('#1a3a6b'), penPressure: 0.8, textDirection: 'ltr' },
        motion: { ...motion, preset: 'calligraphic', amount: 0.35 },
        effects: [],
      }
    case 'fast':
      return {
        style: { fontId: 'cairo', fontSize: pt(26), penId: 'gel', inkColor: color('#1a1a1a'), penPressure: 0.55, textDirection: 'ltr' },
        motion: { ...motion, preset: 'fast', amount: 0.5 },
        effects: [],
      }
    case 'calligraphic':
      return {
        style: { fontId: 'aref-ruqaa', fontSize: pt(36), penId: 'calligraphy', inkColor: color('#0f172a'), penPressure: 0.85, textDirection: 'ltr' },
        motion: { ...motion, preset: 'calligraphic', amount: 0.45 },
        effects: [],
      }
    case 'simple':
      return {
        style: { fontId: 'noto-naskh', fontSize: pt(24), penId: 'ballpointBlue', inkColor: color('#1e3a8a'), penPressure: 0.5, textDirection: 'ltr' },
        motion: { ...motion, preset: 'none', enabled: false, amount: 0 },
        effects: [],
      }
    case 'natural':
    case 'custom':
    default:
      return {
        style: { fontId: 'amiri', fontSize: pt(32), penId: 'fountain', inkColor: color('#1a3a6b'), penPressure: 0.75, textDirection: 'ltr' },
        motion: { ...motion, preset: 'natural', amount: 0.4 },
        effects: [],
      }
  }
}

export function createSignatureBlock(
  pageId: string,
  text = 'Signature',
  preset: SignaturePresetId = 'simple',
  placement?: Partial<BlockTransform>,
  opts?: {
    writer?: string
    pageSize?: PageSizeName
    orientation?: Orientation
    margins?: LayoutSettings['margins']
  },
): WriterSignatureBlock {
  const bundle = signaturePresetStyle(preset)
  const style = createTextBlockStyle({ ...bundle.style, textDirection: 'ltr', writingAngleDeg: -4 })
  const margins = opts?.margins ?? { top: pt(48), right: pt(48), bottom: pt(48), left: pt(48) }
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
    // Always empty on create — presets must not seed effects.
    effects: [],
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
  const margins = opts?.margins ?? { top: pt(48), right: pt(48), bottom: pt(48), left: pt(48) }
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
    writingMotion: createNeutralWritingMotion(),
    effects: [],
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
  const margins = opts?.margins ?? { top: pt(48), right: pt(48), bottom: pt(48), left: pt(48) }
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
      : createNeutralWritingMotion(),
    effects: opts?.effects ? cloneEffects(opts.effects) : [],
    locked: false,
    visible: true,
    zIndex: 8,
  }
}

// ---------------------------------------------------------------------------
// Clone block
// ---------------------------------------------------------------------------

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
    templateSlot: source.templateSlot,
    templateOrigin: source.templateOrigin
      ? {
          blockTransform: { ...source.templateOrigin.blockTransform },
          style: { ...source.templateOrigin.style },
          writingMotion: source.templateOrigin.writingMotion
            ? cloneMotion(source.templateOrigin.writingMotion)
            : undefined,
          effects: source.templateOrigin.effects
            ? cloneEffects(source.templateOrigin.effects)
            : undefined,
        }
      : undefined,
  }
  if (source.type === 'date') {
    return { ...base, type: 'date', date: source.date, format: source.format, dateSource: source.dateSource }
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
    return { ...base, type: 'writer', text: source.text, writerLabel: source.writerLabel }
  }
  return { ...base, type: 'text', role: source.role, text: source.text }
}

/** Alias used by plan / UX naming */
export const cloneTextBlock = cloneBlock

// ---------------------------------------------------------------------------
// Migration helper: promote thin legacy block into a fully specified block
// ---------------------------------------------------------------------------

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
    blockTransform: (raw.blockTransform as BlockTransform) ?? { xPt: 0, yPt: 0, scale: 1, rotationDeg: -2 },
    style: (() => {
      if (!raw.style) return cloneStyle(docStyle)
      const merged = { ...docStyle, ...(raw.style as TextBlockStyle) }
      const rawMarks = (raw.style as { arabicMarks?: Partial<ArabicMarksStyle> }).arabicMarks
      return { ...merged, arabicMarks: normalizeArabicMarks(rawMarks ?? docStyle.arabicMarks) }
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
      ...base, type: 'date',
      date: String(raw.date ?? todayIsoLocal()),
      format: (raw.format as DateFormat) ?? 'DD MMMM YYYY',
      dateSource: raw.dateSource === 'today' ? 'today' : 'fixed',
    }
  }
  if (type === 'signature') {
    const imageUrl = typeof raw.imageUrl === 'string' && raw.imageUrl.length > 0 ? raw.imageUrl : null
    const mimeRaw = typeof raw.imageMime === 'string' ? raw.imageMime : null
    const imageMime: SignatureImageMime | null =
      mimeRaw === 'image/png' || mimeRaw === 'image/jpeg' || mimeRaw === 'image/webp' || mimeRaw === 'image/svg+xml'
        ? mimeRaw : null
    return {
      ...base, type: 'signature',
      text: String(raw.text ?? 'Signature'),
      imageUrl,
      imageMime,
      imageNaturalWidth: typeof raw.imageNaturalWidth === 'number' ? raw.imageNaturalWidth : null,
      imageNaturalHeight: typeof raw.imageNaturalHeight === 'number' ? raw.imageNaturalHeight : null,
      imageWidthPt: typeof raw.imageWidthPt === 'number' ? raw.imageWidthPt : DEFAULT_SIGNATURE_IMAGE_WIDTH_PT,
    }
  }
  if (type === 'writer') {
    const writerName = writer ?? 'Writer'
    const writerLabel = typeof raw.writerLabel === 'string' ? raw.writerLabel : 'Written by'
    return {
      ...base, type: 'writer',
      writer: writerName,
      writerLabel,
      text: String(raw.text ?? formatWriterLabel(writerName, writerLabel)),
    }
  }
  const roleRaw = raw.role
  const role: TextBlockRole | undefined =
    roleRaw === 'paragraph' || roleRaw === 'quote' || roleRaw === 'poem' || roleRaw === 'verse'
      ? roleRaw
      : undefined
  return { ...base, type: 'text', role, text: String(raw.text ?? '') }
}

// ---------------------------------------------------------------------------
// Block queries and batch mutation
// ---------------------------------------------------------------------------

export function sortBlocksByZ(blocks: WriterBlock[]): WriterBlock[] {
  return [...blocks].sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id))
}

export function blocksOnPage(doc: WriterDocument, pageId?: string): WriterBlock[] {
  const pid = pageId ?? doc.activePageId
  return doc.blocks.filter((b) => b.pageId === pid && b.visible !== false)
}

export function blocksOnPageByZ(doc: WriterDocument, pageId?: string): WriterBlock[] {
  return sortBlocksByZ(blocksOnPage(doc, pageId))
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

// ---------------------------------------------------------------------------
// Session projection sync (legacy dual-write — will be removed in store-slices step)
// ---------------------------------------------------------------------------

/**
 * @deprecated Phase A: Write path from root → block.
 * Removed in store-slices step when EditorSession takes over projection.
 * Keep alive here so the existing store compiles unchanged.
 */
export function syncActiveBlock(doc: WriterDocument): WriterDocument {
  const blocks = doc.blocks.map((b) => {
    if (b.id !== doc.activeBlockId) return b
    const style = styleFromDocument(doc)
    const nextStyle = cloneStyle(style)
    const nextMotion = cloneMotion(doc.writingMotion)
    const nextEffects = cloneEffects(doc.effects)
    const nextTransform = { ...doc.blockTransform }
    if (b.type === 'date') {
      return { ...b, blockTransform: nextTransform, style: nextStyle, writingMotion: nextMotion, effects: nextEffects }
    }
    if (b.type === 'writer') {
      return { ...b, text: doc.text, blockTransform: nextTransform, style: nextStyle, writingMotion: nextMotion, effects: nextEffects, writer: b.writer }
    }
    return { ...b, text: doc.text, blockTransform: nextTransform, style: nextStyle, writingMotion: nextMotion, effects: nextEffects }
  })
  return { ...doc, blocks }
}

/**
 * Activate a block: flush the previous active block then mirror the new block's
 * style into the root projection fields.
 *
 * @deprecated Phase A: Root projection still used for engine-adapter compat.
 * In store-slices step this will only update EditorSession.
 */
export function activateBlock(doc: WriterDocument, blockId: string): WriterDocument {
  const base = doc.activeBlockId !== blockId ? syncActiveBlock(doc) : doc
  const block = base.blocks.find((b) => b.id === blockId)
  if (!block) return base
  return projectBlockOntoDocument(base, block)
}

/**
 * Mirror a block into WriterDocument root projection fields (text, fontId, …)
 * without writing roots back onto any block.
 *
 * Use when switching active page/block — blocks are already authoritative, so
 * syncActiveBlock must not run (it would overwrite with stale roots).
 */
export function projectBlockOntoDocument(
  doc: WriterDocument,
  block: WriterBlock,
): WriterDocument {
  const withStyle = applyStyleToDocument(doc, block.style)
  return {
    ...withStyle,
    activeBlockId: block.id,
    activePageId: block.pageId,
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

/** @deprecated Use WriterBlock — kept as alias for migration */
export type TextBlock = WriterBlock
