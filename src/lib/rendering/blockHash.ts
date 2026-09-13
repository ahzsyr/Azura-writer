import type { WriterBlock, WriterDocument } from '@/lib/document'

export type BlockHashLayout = {
  penPressure: number
  writingSpeed: number
  pageSize: string
  orientation: string
  customPage?: { widthPt: number; heightPt: number } | null
  margins?: unknown
  /** Explicit typography — also embedded in block.style, duplicated for safety. */
  fontSize?: number
  letterSpacing?: number
  lineSpacing?: number
}

/**
 * Deterministic content hash for a single WriterBlock plus the layout fields
 * that affect its rendered output. Returns a string that is stable across
 * re-renders and only changes when a rendering-relevant field changes.
 *
 * Deliberately excludes purely UI state (e.g. `locked`, selection) that does
 * not affect the ink geometry or materials.
 */
export function hashBlock(block: WriterBlock, layout: BlockHashLayout): string {
  // Pull only the fields that drive rendering to keep the hash narrow.
  const parts: unknown[] = [
    block.id,
    block.type,
    // Text content (all text-bearing block types)
    'text' in block ? block.text : null,
    'date' in block ? `${block.date}::${block.format}::${block.dateSource}` : null,
    'writerLabel' in block ? block.writerLabel : null,
    // Signature image source
    'imageUrl' in block ? block.imageUrl : null,
    'imageMime' in block ? block.imageMime : null,
    'imageWidthPt' in block ? block.imageWidthPt : null,
    'imageNaturalWidth' in block ? block.imageNaturalWidth : null,
    'imageNaturalHeight' in block ? block.imageNaturalHeight : null,
    // Frame width/height drive LayoutEngine wrap (v0.2); x/y/scale/rotation stay group-level
    block.blockTransform.width ?? null,
    block.blockTransform.height ?? null,
    // Style, motion, effects
    JSON.stringify(block.style),
    JSON.stringify(block.writingMotion),
    JSON.stringify(block.effects),
    // Visibility state
    block.visible !== false,
    // Layout fields that affect ink look
    layout.penPressure,
    layout.writingSpeed,
    layout.pageSize,
    layout.orientation,
    JSON.stringify(layout.customPage ?? null),
    JSON.stringify(layout.margins ?? null),
    layout.fontSize ?? null,
    layout.letterSpacing ?? null,
    layout.lineSpacing ?? null,
  ]
  return parts.join('|')
}

/**
 * Compute a deterministic cache key for an entire page, incorporating:
 * - The ordered list of block hashes for all blocks on the page
 * - Paper settings (paperId, paperOverrides, pageSize, orientation)
 *
 * Invalidation rules:
 * - Block content/style/motion/effects/visibility change → new block hash → new page key
 * - Page paper / size / margins change → new page key directly
 * - Session-only changes (selection, zoom, dialogs, saveStatus) → hashes unchanged
 * - `invalidateGeometryCaches()` → clears the block-fragment Map that this key indexes
 */
export function hashPage(doc: WriterDocument, pageId: string): string {
  const page = doc.pages.find((p) => p.id === pageId)
  const blocksOnPage = doc.blocks.filter((b) => b.pageId === pageId && b.visible !== false)
  const blockHashes = blocksOnPage.map((b) =>
    hashBlock(b, {
      penPressure: b.style.penPressure,
      writingSpeed: doc.layout.writingSpeed,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      customPage: doc.customPage,
      margins: doc.layout.margins,
      fontSize: b.style.fontSize as number,
      letterSpacing: b.style.letterSpacing as number,
      lineSpacing: b.style.lineSpacing,
    }),
  )
  const parts = [
    pageId,
    doc.pageSize,
    doc.orientation,
    JSON.stringify(doc.customPage ?? null),
    doc.paperId,
    JSON.stringify(doc.paperOverrides),
    doc.uploadedPaperUrl ?? null,
    JSON.stringify(doc.layout.margins),
    // Per-page paper overrides (DocumentPage.paperOverrides) can further
    // customise the paper; include them in the page key.
    JSON.stringify(page?.paperOverrides ?? null),
    ...blockHashes,
  ]
  return parts.join('||')
}
