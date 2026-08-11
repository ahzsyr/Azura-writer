import type { DocEffectStep } from '@/lib/effects/docEffects'
import type { PageSizeName, Pt, Color, Opacity } from '@/lib/units'

/** Local copies to avoid circular imports with document/index.ts */
type Orientation = 'portrait' | 'landscape'

type LayoutSettingsPartial = Partial<{
  fontSize: Pt
  letterSpacing: Pt
  lineSpacing: number
  margins: { top: Pt; right: Pt; bottom: Pt; left: Pt }
  paperPadding: Pt
  rotationDeg: number
  opacity: Opacity
  inkColor: Color
  randomness: number
  seed: number
  penPressure: number
  writingSpeed: number
}>

type MotionPartial = Partial<{
  enabled: boolean
  preset: string
  amount: number
  baselineDrift: number
  rotationVariation: number
  scaleVariation: number
  spacingVariation: number
  pressureVariation: number
  frequency: number
  seed: number
}>

/** Book-level metadata and defaults (Phase 1). Lives alongside editor session mirrors. */
export type BookDefaults = {
  pageSize: PageSizeName
  orientation: Orientation
  fontId: string
  penId: string
  paperId: string
  writerName: string
  layout?: LayoutSettingsPartial
  motion?: MotionPartial
  effects?: DocEffectStep[]
}

export type BookGuideDefaults = {
  showGrid?: boolean
  showRulers?: boolean
  showSafeArea?: boolean
  showCenterGuides?: boolean
  showThirds?: boolean
  showMargins?: boolean
  snapEnabled?: boolean
  snapToGrid?: boolean
  gridStepPt?: number
  snapThresholdPt?: number
}

export type BookSettings = {
  autosaveEnabled?: boolean
  guideDefaults?: BookGuideDefaults
  [key: string]: unknown
}

export type BookMeta = {
  id: string
  title: string
  description: string
  author: string
  createdAt: string
  modifiedAt: string
  coverUrl?: string | null
  defaults: BookDefaults
  settings: BookSettings
}

export function createBookId(): string {
  return `book-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function createDefaultBookMeta(partial?: Partial<BookMeta> & {
  defaults?: Partial<BookDefaults>
}): BookMeta {
  const now = nowIso()
  const defaults: BookDefaults = {
    pageSize: 'A4',
    orientation: 'portrait',
    fontId: 'amiri',
    penId: 'fountain',
    paperId: 'lined',
    writerName: 'Writer',
    ...partial?.defaults,
  }
  return {
    id: partial?.id ?? createBookId(),
    title: partial?.title ?? 'Untitled',
    description: partial?.description ?? '',
    author: partial?.author ?? defaults.writerName,
    createdAt: partial?.createdAt ?? now,
    modifiedAt: partial?.modifiedAt ?? now,
    coverUrl: partial?.coverUrl ?? null,
    defaults,
    settings: { autosaveEnabled: true, ...partial?.settings },
  }
}

export function touchBookModified(book: BookMeta): BookMeta {
  return { ...book, modifiedAt: nowIso() }
}
