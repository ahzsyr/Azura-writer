/**
 * Block frame transform helpers (v0.2 composition model).
 * width → wrap/layout; height → optional frame; scale → visual only.
 */
import { resolvePagePt, type PageResolveInput, type Pt } from '@/lib/units'
import type { BlockTransform } from './types'

/** Minimum wrap width to avoid zero-width LayoutEngine panics. */
export const MIN_BLOCK_FRAME_WIDTH_PT = 100

/** Inset so glyph flourishes don’t visually overflow the frame. */
export const FRAME_FLOURISH_PAD_PT = 8

export const MIN_BLOCK_SCALE = 0.25
export const MAX_BLOCK_SCALE = 4

export function clampBlockFrameWidth(width: number): number {
  return Math.max(MIN_BLOCK_FRAME_WIDTH_PT, width)
}

export function clampBlockScale(scale: number): number {
  return Math.max(MIN_BLOCK_SCALE, Math.min(MAX_BLOCK_SCALE, scale))
}

export function clampBlockTransform(t: BlockTransform): BlockTransform {
  const next: BlockTransform = {
    ...t,
    scale: clampBlockScale(t.scale),
    rotationDeg: t.rotationDeg ?? 0,
  }
  if (typeof t.width === 'number' && Number.isFinite(t.width)) {
    next.width = clampBlockFrameWidth(t.width)
  }
  if (typeof t.height === 'number' && Number.isFinite(t.height)) {
    next.height = Math.max(16, t.height)
  }
  return next
}

/** Page content width (between left/right margins). */
export function pageContentWidthPt(
  input: PageResolveInput & { margins: { left: Pt; right: Pt } },
): number {
  const { widthPt } = resolvePagePt(input)
  return Math.max(
    MIN_BLOCK_FRAME_WIDTH_PT,
    (widthPt as number) - (input.margins.left as number) - (input.margins.right as number),
  )
}

/**
 * Authoritative wrap width for layout.
 * When blockTransform.width is set, use it (minus flourish pad).
 * Otherwise fall back to page content width (legacy / migrated docs).
 */
export function resolveWrapContentWidth(doc: {
  blockTransform?: BlockTransform
  pageSize: PageResolveInput['pageSize']
  orientation: PageResolveInput['orientation']
  customPage?: PageResolveInput['customPage']
  layout: { margins: { left: Pt; right: Pt } }
}): number {
  const pageW = pageContentWidthPt({
    pageSize: doc.pageSize,
    orientation: doc.orientation,
    customPage: doc.customPage,
    margins: doc.layout.margins,
  })
  const frameW = doc.blockTransform?.width
  if (typeof frameW === 'number' && Number.isFinite(frameW) && frameW > 0) {
    return Math.max(
      MIN_BLOCK_FRAME_WIDTH_PT - FRAME_FLOURISH_PAD_PT,
      clampBlockFrameWidth(frameW) - FRAME_FLOURISH_PAD_PT,
    )
  }
  return pageW
}

/** Seed width for newly created text frames. */
export function defaultBlockFrameWidth(
  input: PageResolveInput & { margins: { left: Pt; right: Pt } },
): number {
  return clampBlockFrameWidth(pageContentWidthPt(input))
}

export type TextAlignment = 'start' | 'center' | 'end'

/**
 * Horizontal origin (pt) for a line of width `runWidth` inside a content box.
 * `start` = reading-start edge (right for RTL, left for LTR).
 */
export function lineOriginX(args: {
  alignment: TextAlignment
  direction: 'rtl' | 'ltr'
  marginLeft: number
  contentWidth: number
  runWidth: number
}): number {
  const { alignment, direction, marginLeft, contentWidth, runWidth } = args
  const slack = Math.max(0, contentWidth - runWidth)

  if (alignment === 'center') {
    return marginLeft + slack / 2
  }

  // Map start/end into physical left/right given direction
  const alignStart = alignment === 'start'
  const toRight =
    (alignStart && direction === 'rtl') || (!alignStart && direction === 'ltr')

  return toRight ? marginLeft + slack : marginLeft
}
