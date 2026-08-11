export type NibType =
  | 'pencil'
  | 'ballpoint'
  | 'broad'
  | 'gel'
  | 'marker'
  | 'brush'
  | 'calligraphy'

export type Nib = {
  type: NibType
  angleDeg: number
  minWidthPt: number
  maxWidthPt: number
}

export const NIB_PRESETS: Record<string, Nib> = {
  pencil: { type: 'pencil', angleDeg: 0, minWidthPt: 0.35, maxWidthPt: 0.9 },
  ballpoint: { type: 'ballpoint', angleDeg: 0, minWidthPt: 0.3, maxWidthPt: 0.55 },
  broad: { type: 'broad', angleDeg: 45, minWidthPt: 0.4, maxWidthPt: 1.8 },
  gel: { type: 'gel', angleDeg: 0, minWidthPt: 0.35, maxWidthPt: 0.7 },
  marker: { type: 'marker', angleDeg: 0, minWidthPt: 1.2, maxWidthPt: 2.4 },
  brush: { type: 'brush', angleDeg: 20, minWidthPt: 0.3, maxWidthPt: 2.2 },
  calligraphy: { type: 'calligraphy', angleDeg: 35, minWidthPt: 0.35, maxWidthPt: 2.0 },
}
