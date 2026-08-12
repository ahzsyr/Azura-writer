import type { WriterBlock } from '@/lib/document'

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
    // blockTransform excluded — applied at ink-group level, patched on fragment cache hit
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
