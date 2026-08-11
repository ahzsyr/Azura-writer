/**
 * Shared filename → font asset helpers (used by API runtime discovery).
 */

export type FontAsset = {
  id: string
  family: string
  label: string
  url: string
  file?: string
}

const LABEL_OVERRIDES: Record<string, string> = {
  Amiri: 'Amiri',
  AmiriRegular: 'Amiri',
  ArefRuqaa: 'Aref Ruqaa',
  ArefRuqaaRegular: 'Aref Ruqaa',
  NotoNaskhArabic: 'Noto Naskh Arabic',
  NotoNaskhArabicRegular: 'Noto Naskh Arabic',
  NotoKufiArabic: 'Noto Kufi Arabic',
  NotoKufiArabicRegular: 'Noto Kufi Arabic',
  Cairo: 'Cairo',
  CairoRegular: 'Cairo',
  Tajawal: 'Tajawal',
  TajawalRegular: 'Tajawal',
  ReemKufi: 'Reem Kufi',
  ReemKufiRegular: 'Reem Kufi',
  ScheherazadeNew: 'Scheherazade',
  ScheherazadeNewRegular: 'Scheherazade',
  Lateef: 'Lateef',
  LateefRegular: 'Lateef',
  PlaypenSansArabic: 'Playpen Sans Arabic',
  PlaypenSansArabicRegular: 'Playpen Sans Arabic',
}

/** Stable ids so existing .wrdoc files keep working. */
const ID_OVERRIDES: Record<string, string> = {
  NotoNaskhArabic: 'noto-naskh',
  NotoKufiArabic: 'noto-kufi',
  ScheherazadeNew: 'scheherazade',
  ArefRuqaa: 'aref-ruqaa',
  ReemKufi: 'reem-kufi',
  PlaypenSansArabic: 'playpen-sans-arabic',
}

function stripWeightSuffix(base: string): string {
  return base
    .replace(/\[.*?\]/g, '')
    .replace(/[-_]?(?:Regular|Bold|Medium|Light|Thin|Black|SemiBold|ExtraBold|Variable)$/i, '')
}

function toTitleWords(base: string): string {
  const clean = stripWeightSuffix(base)
  return clean
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function fontIdFromFilename(filename: string): string {
  const base = filename.replace(/\.(ttf|otf)$/i, '')
  const overrideKey = stripWeightSuffix(base).replace(/[^a-zA-Z0-9]/g, '')
  if (ID_OVERRIDES[overrideKey]) return ID_OVERRIDES[overrideKey]
  const clean = stripWeightSuffix(base)
  return (
    clean
      .replace(/([a-z])([A-Z])/g, '$1-$2')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || base.toLowerCase()
  )
}

export function fontAssetFromFilename(filename: string): FontAsset {
  const base = filename.replace(/\.(ttf|otf)$/i, '')
  const overrideKey = stripWeightSuffix(base).replace(/[^a-zA-Z0-9]/g, '')
  const label =
    LABEL_OVERRIDES[overrideKey] ||
    LABEL_OVERRIDES[base.replace(/[^a-zA-Z0-9]/g, '')] ||
    toTitleWords(base) ||
    base
  return {
    id: fontIdFromFilename(filename),
    family: label,
    label,
    url: `/fonts/${filename}`,
    file: filename,
  }
}

export function fontsFromFilenames(filenames: string[]): FontAsset[] {
  const assets: FontAsset[] = []
  const seen = new Set<string>()
  const files = [...filenames]
    .filter((f) => /\.(ttf|otf)$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))

  for (const file of files) {
    const asset = fontAssetFromFilename(file)
    let id = asset.id
    if (seen.has(id)) {
      const ext = file.includes('.') ? file.split('.').pop()!.toLowerCase() : 'font'
      id = `${id}-${ext}`
    }
    if (seen.has(id)) id = `${id}-${seen.size}`
    seen.add(id)
    assets.push({ ...asset, id })
  }
  return assets
}
