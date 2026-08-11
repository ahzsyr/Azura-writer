import type { GuideLine, SnapResult } from './types'

export type SelectionAabb = {
  left: number
  top: number
  right: number
  bottom: number
  cx: number
  cy: number
}

/** Candidate snapping edges/centers for the moving selection. */
function selectionEdges(aabb: SelectionAabb): Array<{ axis: 'x' | 'y'; value: number }> {
  return [
    { axis: 'x', value: aabb.left },
    { axis: 'x', value: aabb.cx },
    { axis: 'x', value: aabb.right },
    { axis: 'y', value: aabb.top },
    { axis: 'y', value: aabb.cy },
    { axis: 'y', value: aabb.bottom },
  ]
}

/**
 * Snap a proposed position against a set of guide lines.
 * Returns the corrected (xPt, yPt) and any matched lines for feedback.
 *
 * @param proposedX - Proposed x translation delta from gesture baseline
 * @param proposedY - Proposed y translation delta from gesture baseline
 * @param baseAabb  - AABB of selection at gesture start (in page coords, with no transform delta)
 * @param guideLines - All active snap lines
 * @param threshold - Snap distance in pt
 */
export function snapPoint(
  proposedX: number,
  proposedY: number,
  baseAabb: SelectionAabb,
  guideLines: GuideLine[],
  threshold: number,
): SnapResult {
  // Compute current AABB with the proposed delta applied
  const aabb: SelectionAabb = {
    left: baseAabb.left + proposedX,
    top: baseAabb.top + proposedY,
    right: baseAabb.right + proposedX,
    bottom: baseAabb.bottom + proposedY,
    cx: baseAabb.cx + proposedX,
    cy: baseAabb.cy + proposedY,
  }

  const selEdges = selectionEdges(aabb)
  let bestDx = 0
  let bestDy = 0
  let bestDistX = threshold
  let bestDistY = threshold
  const activeLines: GuideLine[] = []

  for (const guide of guideLines) {
    for (const edge of selEdges) {
      if (edge.axis !== guide.axis) continue
      const dist = Math.abs(edge.value - guide.position)
      if (guide.axis === 'x' && dist < bestDistX) {
        bestDistX = dist
        bestDx = guide.position - edge.value
        // Replace previous x line
        const filtered = activeLines.filter((l) => l.axis !== 'x')
        activeLines.length = 0
        activeLines.push(...filtered, guide)
      } else if (guide.axis === 'y' && dist < bestDistY) {
        bestDistY = dist
        bestDy = guide.position - edge.value
        const filtered = activeLines.filter((l) => l.axis !== 'y')
        activeLines.length = 0
        activeLines.push(...filtered, guide)
      }
    }
  }

  return {
    xPt: proposedX + bestDx,
    yPt: proposedY + bestDy,
    activeLines,
  }
}
