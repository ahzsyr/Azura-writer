/**
 * AZURA Writer — document module barrel.
 *
 * Sub-modules:
 *   types.ts     — type definitions (WriterDocument, EditorSession, …)
 *   session.ts   — EditorSession helpers
 *   blocks.ts    — block creation, cloning, style utilities, queries
 *   pages.ts     — page operations
 *   defaults.ts  — createDefaultDocument
 *   migrate.ts   — v1→v2→v3→v4 migration pipeline
 *   serialize.ts — toWriterFile, parseWriterFile, serializeWriterFile
 *   book.ts      — BookMeta, createDefaultBookMeta (pre-existing)
 *   placement.ts — placementForRole (pre-existing)
 */

// ---------- types ----------------------------------------------------------
export type {
  Orientation,
  WritingMotionPreset,
  WritingMotionConfig,
  ArabicMarksStyle,
  LayoutSettings,
  BlockTransform,
  TextBlockStyle,
  DateFormat,
  BlockType,
  SignatureImageMime,
  TextBlockRole,
  WriterTextBlock,
  WriterSignatureBlock,
  WriterDateBlock,
  WriterMetaBlock,
  WriterBlock,
  PagePaperOverrides,
  PageGuidesOverrides,
  DocumentPage,
  NamedMotionProfile,
  WriterHandProfile,
  NamedStylePreset,
  CopiedBlockStyle,
  AssetRef,
  CustomFontRef,
  WriterDocument,
  WriterFile,
  EditorSessionProjection,
  EditorSession,
} from './types'

// Re-export SafeAreaConfig so callers don't need to import from @/lib/guides/types directly
export type { SafeAreaConfig, SafeAreaRect } from '@/lib/guides/types'

// ---------- session --------------------------------------------------------
export { projectionFromBlock, sessionFromDocument } from './session'

// ---------- blocks ---------------------------------------------------------
export {
  createId,
  createDefaultArabicMarks,
  normalizeArabicMarks,
  cloneEffects,
  cloneStyle,
  cloneMotion,
  createTextBlockStyle,
  textRoleDefaults,
  styleFromDocument,
  styleFromBookDefaults,
  createNeutralWritingMotion,
  applyStyleToDocument,
  formatDateValue,
  todayIsoLocal,
  resolveBlockText,
  defaultWriterName,
  formatWriterLabel,
  DEFAULT_SIGNATURE_IMAGE_WIDTH_PT,
  isImageSignature,
  signatureImageSize,
  createDefaultTextBlock,
  signaturePresetStyle,
  createSignatureBlock,
  createDateBlock,
  createWriterBlock,
  cloneBlock,
  cloneTextBlock,
  migrateThinBlock,
  sortBlocksByZ,
  blocksOnPage,
  blocksOnPageByZ,
  updateBlocksByIds,
  applyStyleToBlocks,
  syncActiveBlock,
  activateBlock,
  projectBlockOntoDocument,
} from './blocks'
export type { SignaturePresetId, TextBlock } from './blocks'

// ---------- pages ----------------------------------------------------------
export {
  normalizeDocumentPage,
  renumberPages,
  duplicatePage,
  movePage,
  reorderPages,
  renamePage,
  setPageLocked,
  setPageVisible,
  isPageLocked,
  copyBlocksToPage,
  reorderBlocksOnPage,
  reorderBlocksDocumentOrder,
  updateBookMeta,
} from './pages'

// ---------- defaults -------------------------------------------------------
export { createDefaultDocument } from './defaults'

// ---------- migrate --------------------------------------------------------
export { migrateV1ToV2, migrateV2ToV3, migrateV3ToV4 } from './migrate'

// ---------- serialize ------------------------------------------------------
export { toWriterFile, parseWriterFile, serializeWriterFile } from './serialize'

// ---------- book (pre-existing) -------------------------------------------
export type { BookMeta, BookDefaults, BookSettings } from './book'
export {
  createDefaultBookMeta,
  createBookId,
  nowIso,
  touchBookModified,
} from './book'

// ---------- placement (pre-existing) -------------------------------------
export { defaultTopRightPlacement, defaultBottomRightPlacement, placementForRole, bodyPlacement, headerPlacement, footerPlacement, TEMPLATE_MARGINS } from './placement'
export type { PlacementRole } from './placement'

// ---------- transform / frame (v0.2) --------------------------------------
export {
  MIN_BLOCK_FRAME_WIDTH_PT,
  FRAME_FLOURISH_PAD_PT,
  MIN_BLOCK_SCALE,
  MAX_BLOCK_SCALE,
  clampBlockFrameWidth,
  clampBlockScale,
  clampBlockTransform,
  pageContentWidthPt,
  resolveWrapContentWidth,
  defaultBlockFrameWidth,
  lineOriginX,
} from './transform'
export type { TextAlignment } from './transform'

// ---------- templates ------------------------------------------------------
export {
  createDocumentFromTemplate,
  extractTemplateFromDocument,
  isBlockModifiedFromOrigin,
  resetBlockToTemplateOrigin,
} from './template'
export type { DocumentTemplate, TemplateCategory } from './template'

