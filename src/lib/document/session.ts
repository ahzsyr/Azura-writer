/**
 * EditorSession utilities.
 *
 * Pure functions for deriving the active-block projection from WriterDocument.
 * These helpers are used by the Zustand sessionSlice.
 *
 * The renderer must NOT receive EditorSession as input.
 * Render input is WriterDocument + explicit RenderParams (see ARCHITECTURE.md).
 */
import type {
  EditorSession,
  EditorSessionProjection,
  WriterDocument,
  WriterBlock,
} from './types'

export type { EditorSession, EditorSessionProjection }

/**
 * Derive a projection from a block. Pure function — no side effects.
 * Used by activateBlock to populate EditorSession.projection.
 */
export function projectionFromBlock(block: WriterBlock): EditorSessionProjection {
  const text = block.type === 'text' || block.type === 'writer' ? block.text : undefined
  return {
    text,
    fontId: block.style.fontId,
    penId: block.style.penId,
    effects: block.effects.map((e) => ({ ...e })),
    layout: undefined,    // populated by caller from doc.layout + block.style
    writingMotion: { ...block.writingMotion },
    blockTransform: { ...block.blockTransform },
    textDirection: block.style.textDirection,
  }
}

/**
 * Build a fresh EditorSession for a given document and optional active block id.
 * If the block is not found, falls back to the first block.
 */
export function sessionFromDocument(
  doc: WriterDocument,
  opts?: {
    zoom?: number
    showGrid?: boolean
    showRulers?: boolean
    showSafeArea?: boolean
    showCenterGuides?: boolean
    showThirds?: boolean
    snapEnabled?: boolean
    selectedBlockIds?: string[]
  },
): EditorSession {
  const blockId = doc.activeBlockId
  const block = doc.blocks.find((b) => b.id === blockId) ?? doc.blocks[0]
  const projection: EditorSessionProjection = block
    ? projectionFromBlock(block)
    : {}

  return {
    activePageId: doc.activePageId,
    activeBlockId: doc.activeBlockId,
    selectedBlockIds: opts?.selectedBlockIds ?? (block ? [block.id] : []),
    projection,
    zoom: opts?.zoom ?? 1,
    showGrid: opts?.showGrid ?? false,
    showRulers: opts?.showRulers ?? false,
    showSafeArea: opts?.showSafeArea ?? false,
    showCenterGuides: opts?.showCenterGuides ?? false,
    showThirds: opts?.showThirds ?? false,
    snapEnabled: opts?.snapEnabled ?? false,
  }
}
