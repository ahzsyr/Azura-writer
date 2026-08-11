export type Pt = number & { readonly __unit: 'pt' }

export function pt(n: number): Pt {
  return n as Pt
}

/**
 * At 72 DPI, 1 CSS/design px = 1 pt — social presets store design pixels as pt.
 */
function pxSize(w: number, h: number): { widthPt: Pt; heightPt: Pt } {
  return { widthPt: pt(w), heightPt: pt(h) }
}

export type PagePresetCategory = 'paper' | 'social' | 'custom'

export type PagePreset = {
  id: string
  name: string
  category: PagePresetCategory
  width: number
  height: number
  unit: 'px' | 'mm' | 'pt'
  lockOrientation?: boolean
  safeInsetFraction?: number
}

/**
 * Canonical page dimensions in pt.
 * Social “px” presets use 72 DPI so 1 CSS/SVG unit ≈ 1 design px at 1× zoom.
 */
export const PAGE_SIZES = {
  A4: { widthPt: pt(595.28), heightPt: pt(841.89) },
  A5: { widthPt: pt(419.53), heightPt: pt(595.28) },
  Letter: { widthPt: pt(612), heightPt: pt(792) },
  Legal: { widthPt: pt(612), heightPt: pt(1008) },
  InstagramSquare: pxSize(1080, 1080),
  InstagramPortrait: pxSize(1080, 1350),
  InstagramStory: pxSize(1080, 1920),
  TikTokVertical: pxSize(1080, 1920),
  YouTubeLandscape: pxSize(1920, 1080),
  YouTubeShorts: pxSize(1080, 1920),
  FacebookPost: pxSize(1080, 1080),
  FacebookPortrait: pxSize(1080, 1350),
  FacebookStory: pxSize(1080, 1920),
  XPost: pxSize(1600, 900),
  XSquare: pxSize(1080, 1080),
  Custom: { widthPt: pt(1080), heightPt: pt(1080) },
} as const

export type PageSizeName = keyof typeof PAGE_SIZES

export const PAGE_PRESETS: PagePreset[] = [
  { id: 'A4', name: 'A4', category: 'paper', width: 210, height: 297, unit: 'mm' },
  { id: 'A5', name: 'A5', category: 'paper', width: 148, height: 210, unit: 'mm' },
  { id: 'Letter', name: 'Letter', category: 'paper', width: 215.9, height: 279.4, unit: 'mm' },
  { id: 'Legal', name: 'Legal', category: 'paper', width: 215.9, height: 355.6, unit: 'mm' },
  {
    id: 'InstagramSquare',
    name: 'Instagram Square',
    category: 'social',
    width: 1080,
    height: 1080,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.06,
  },
  {
    id: 'InstagramPortrait',
    name: 'Instagram Portrait',
    category: 'social',
    width: 1080,
    height: 1350,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.06,
  },
  {
    id: 'InstagramStory',
    name: 'Instagram Story / Reel',
    category: 'social',
    width: 1080,
    height: 1920,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.08,
  },
  {
    id: 'TikTokVertical',
    name: 'TikTok Vertical',
    category: 'social',
    width: 1080,
    height: 1920,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.08,
  },
  {
    id: 'YouTubeLandscape',
    name: 'YouTube Landscape',
    category: 'social',
    width: 1920,
    height: 1080,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.05,
  },
  {
    id: 'YouTubeShorts',
    name: 'YouTube Shorts',
    category: 'social',
    width: 1080,
    height: 1920,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.08,
  },
  {
    id: 'FacebookPost',
    name: 'Facebook Post',
    category: 'social',
    width: 1080,
    height: 1080,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.06,
  },
  {
    id: 'FacebookPortrait',
    name: 'Facebook Portrait',
    category: 'social',
    width: 1080,
    height: 1350,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.06,
  },
  {
    id: 'FacebookStory',
    name: 'Facebook Story',
    category: 'social',
    width: 1080,
    height: 1920,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.08,
  },
  {
    id: 'XPost',
    name: 'X / Twitter Post',
    category: 'social',
    width: 1600,
    height: 900,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.05,
  },
  {
    id: 'XSquare',
    name: 'X / Twitter Square',
    category: 'social',
    width: 1080,
    height: 1080,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.06,
  },
  {
    id: 'Custom',
    name: 'Custom',
    category: 'custom',
    width: 1080,
    height: 1080,
    unit: 'px',
    lockOrientation: true,
    safeInsetFraction: 0.06,
  },
]

export function getPagePreset(id: string): PagePreset | undefined {
  return PAGE_PRESETS.find((p) => p.id === id)
}

export function listPresetsByCategory(category: PagePresetCategory): PagePreset[] {
  return PAGE_PRESETS.filter((p) => p.category === category)
}

export function isPageSizeName(id: string): id is PageSizeName {
  return Object.prototype.hasOwnProperty.call(PAGE_SIZES, id)
}

export type PageDims = { widthPt: Pt; heightPt: Pt }

export type PageResolveInput = {
  pageSize: string
  orientation: 'portrait' | 'landscape'
  customPage?: { widthPt: number; heightPt: number } | null
}

export function resolvePagePt(doc: PageResolveInput): PageDims {
  if (doc.pageSize === 'Custom') {
    const w = doc.customPage?.widthPt ?? (PAGE_SIZES.Custom.widthPt as number)
    const h = doc.customPage?.heightPt ?? (PAGE_SIZES.Custom.heightPt as number)
    return { widthPt: pt(Number(w)), heightPt: pt(Number(h)) }
  }
  const key: PageSizeName = isPageSizeName(doc.pageSize) ? doc.pageSize : 'A4'
  const preset = getPagePreset(key)
  const widthPt = PAGE_SIZES[key].widthPt
  const heightPt = PAGE_SIZES[key].heightPt
  const locked = preset?.lockOrientation === true
  if (!locked && doc.orientation === 'landscape') {
    return { widthPt: heightPt, heightPt: widthPt }
  }
  return { widthPt, heightPt }
}

export function listSocialExportResolutions(): Array<{
  id: string
  label: string
  width: number
  height: number
}> {
  const seen = new Set<string>()
  const out: Array<{ id: string; label: string; width: number; height: number }> = []
  for (const p of PAGE_PRESETS) {
    if (p.category !== 'social' || p.unit !== 'px') continue
    const key = `${p.width}x${p.height}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      id: key,
      label: `${p.width} × ${p.height}`,
      width: p.width,
      height: p.height,
    })
  }
  return out
}
