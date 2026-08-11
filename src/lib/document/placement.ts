import { resolvePagePt, type PageResolveInput, type Pt } from '@/lib/units'

export type PlacementRole = 'writer' | 'signature' | 'date'

export type BlockTransformLike = {
  xPt: number
  yPt: number
  scale: number
  rotationDeg: number
  width?: number
  height?: number
}

export type TopRightPlacementInput = PageResolveInput & {
  margins: { top: Pt; right: Pt; bottom: Pt; left: Pt }
  estimatedWidthPt?: number
  /** 0 = topmost (writer), 1 = date, 2 = signature */
  stackIndex?: number
  rowGapPt?: number
  rotationDeg?: number
  scale?: number
}

/**
 * Margin-aware top-right default placement.
 * stackIndex 0 sits near the top margin; higher indices stack downward.
 */
export function defaultTopRightPlacement(
  input: TopRightPlacementInput,
): BlockTransformLike {
  const { widthPt, heightPt } = resolvePagePt(input)
  const right = Number(input.margins.right)
  const top = Number(input.margins.top)
  const left = Number(input.margins.left)
  const bottom = Number(input.margins.bottom)
  const estW = Math.max(40, input.estimatedWidthPt ?? 140)
  const gap = input.rowGapPt ?? 28
  const stack = Math.max(0, input.stackIndex ?? 0)

  const xPt = Math.max(left, Number(widthPt) - right - estW)
  let yPt = top + stack * gap
  const maxY = Number(heightPt) - bottom - 40
  if (yPt > maxY) yPt = Math.max(top, maxY)

  return {
    xPt,
    yPt,
    scale: input.scale ?? 1,
    rotationDeg: input.rotationDeg ?? (stack === 2 ? -4 : -1),
  }
}

export function placementForRole(
  role: PlacementRole,
  input: Omit<TopRightPlacementInput, 'stackIndex' | 'estimatedWidthPt' | 'rotationDeg'>,
): BlockTransformLike {
  if (role === 'writer') {
    return defaultTopRightPlacement({
      ...input,
      stackIndex: 0,
      estimatedWidthPt: 160,
      rotationDeg: -1,
    })
  }
  if (role === 'date') {
    return defaultTopRightPlacement({
      ...input,
      stackIndex: 1,
      estimatedWidthPt: 150,
      rotationDeg: -1,
    })
  }
  return defaultTopRightPlacement({
    ...input,
    stackIndex: 2,
    estimatedWidthPt: 160,
    rotationDeg: -4,
  })
}
