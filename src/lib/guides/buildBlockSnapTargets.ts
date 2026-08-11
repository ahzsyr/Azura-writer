import type { GuideLine } from './types'

export type BlockBox = {
  id: string
  /** Ink AABB in page coords (from blockBoundsMap). */
  inkX: number
  inkY: number
  inkW: number
  inkH: number
  xPt: number
  yPt: number
  scale: number
  locked: boolean
  visible: boolean
}

/**
 * Build snap lines from other (non-selected) unlocked visible blocks on the page.
 * Each block contributes 4 edges + 2 centers.
 */
export function buildBlockSnapTargets(
  blocks: BlockBox[],
  selectedIds: Set<string>,
): GuideLine[] {
  const lines: GuideLine[] = []
  for (const b of blocks) {
    if (selectedIds.has(b.id)) continue
    if (b.locked || b.visible === false) continue
    const left = b.inkX + b.xPt
    const top = b.inkY + b.yPt
    const w = b.inkW * b.scale
    const h = b.inkH * b.scale
    const right = left + w
    const bottom = top + h
    const cx = left + w / 2
    const cy = top + h / 2
    lines.push({ axis: 'x', position: left, kind: 'blockEdge' })
    lines.push({ axis: 'x', position: right, kind: 'blockEdge' })
    lines.push({ axis: 'x', position: cx, kind: 'blockCenter' })
    lines.push({ axis: 'y', position: top, kind: 'blockEdge' })
    lines.push({ axis: 'y', position: bottom, kind: 'blockEdge' })
    lines.push({ axis: 'y', position: cy, kind: 'blockCenter' })
  }
  return lines
}
