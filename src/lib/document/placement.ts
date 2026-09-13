import { resolvePagePt, type PageResolveInput, type Pt } from '@/lib/units'

export type PlacementRole = 'writer' | 'signature' | 'date' | 'header' | 'footer'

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
  /** 0 = topmost (writer), 1 = date */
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
    width: estW,
  }
}

/** Bottom-right signature / closing placement. */
export function defaultBottomRightPlacement(
  input: TopRightPlacementInput,
): BlockTransformLike {
  const { widthPt, heightPt } = resolvePagePt(input)
  const right = Number(input.margins.right)
  const left = Number(input.margins.left)
  const bottom = Number(input.margins.bottom)
  const estW = Math.max(40, input.estimatedWidthPt ?? 160)
  const estH = 48
  const xPt = Math.max(left, Number(widthPt) - right - estW)
  const yPt = Math.max(
    Number(input.margins.top),
    Number(heightPt) - bottom - estH,
  )
  return {
    xPt,
    yPt,
    scale: input.scale ?? 1,
    rotationDeg: input.rotationDeg ?? -4,
    width: estW,
  }
}

export function placementForRole(
  role: PlacementRole,
  input: Omit<TopRightPlacementInput, 'stackIndex' | 'estimatedWidthPt' | 'rotationDeg'>,
): BlockTransformLike {
  if (role === 'header') {
    return headerPlacement(input)
  }
  if (role === 'footer') {
    return footerPlacement(input)
  }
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
  return defaultBottomRightPlacement({
    ...input,
    estimatedWidthPt: 160,
    rotationDeg: -4,
  })
}

/** Standard page margins used by built-in templates. */
export const TEMPLATE_MARGINS = {
  top: 48 as Pt,
  right: 48 as Pt,
  bottom: 48 as Pt,
  left: 48 as Pt,
}

/** Full-width header band under top margin. */
export function headerPlacement(
  input: PageResolveInput & { margins?: typeof TEMPLATE_MARGINS },
): BlockTransformLike {
  const margins = input.margins ?? TEMPLATE_MARGINS
  const { widthPt } = resolvePagePt(input)
  const left = Number(margins.left)
  const right = Number(margins.right)
  const top = Number(margins.top)
  return {
    xPt: left,
    yPt: top,
    scale: 1,
    rotationDeg: 0,
    width: Math.max(100, Number(widthPt) - left - right),
    height: 56,
  }
}

/** Full-width footer band above bottom margin. */
export function footerPlacement(
  input: PageResolveInput & { margins?: typeof TEMPLATE_MARGINS },
): BlockTransformLike {
  const margins = input.margins ?? TEMPLATE_MARGINS
  const { widthPt, heightPt } = resolvePagePt(input)
  const left = Number(margins.left)
  const right = Number(margins.right)
  const bottom = Number(margins.bottom)
  const height = 48
  return {
    xPt: left,
    yPt: Math.max(Number(margins.top), Number(heightPt) - bottom - height),
    scale: 1,
    rotationDeg: 0,
    width: Math.max(100, Number(widthPt) - left - right),
    height,
  }
}

/** Body text frame under the header stack. */
export function bodyPlacement(
  input: PageResolveInput & { margins?: typeof TEMPLATE_MARGINS },
  opts?: { topOffsetPt?: number },
): BlockTransformLike {
  const margins = input.margins ?? TEMPLATE_MARGINS
  const { widthPt, heightPt } = resolvePagePt(input)
  const left = Number(margins.left)
  const right = Number(margins.right)
  const top = Number(margins.top)
  const bottom = Number(margins.bottom)
  const headerStack = opts?.topOffsetPt ?? 96
  const width = Math.max(100, Number(widthPt) - left - right)
  return {
    xPt: left,
    yPt: top + headerStack,
    scale: 1,
    rotationDeg: -2,
    width,
    height: Math.max(80, Number(heightPt) - top - bottom - headerStack - 80),
  }
}
