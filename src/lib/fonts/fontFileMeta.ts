/**
 * Shared filename → font asset helpers (used by API runtime discovery).
 */

export type FontAsset = {
  id: string
  family: string
  label: string
  url: string
  file?: string
  category?: FontCategory
  license?: string
  licenseUrl?: string
  previewText?: string
}

export type FontCategory =
  | 'Naskh'
  | 'Kufi'
  | 'Ruqaa'
  | 'Handwriting'
  | 'Sans'
  | 'Serif'
  | 'Display'
  | 'Other'

export type FontMetadata = Pick<
  FontAsset,
  'category' | 'license' | 'licenseUrl' | 'previewText'
>

const OFL_URL = 'https://openfontlicense.org'
const DEFAULT_PREVIEW = 'بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيم'

export const FONT_FILE_METADATA: Record<string, FontMetadata> = {
  amiri: {
    category: 'Naskh',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'الخط الأميري للكتابة العربية',
  },
  'aref-ruqaa': {
    category: 'Ruqaa',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'رقعة عربية بخط واضح',
  },
  cairo: {
    category: 'Sans',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'نص عربي للمعاينة',
  },
  lateef: {
    category: 'Naskh',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'كتابة عربية ناعمة',
  },
  'lemon-brush': {
    category: 'Handwriting',
    license: 'Unknown',
    previewText: 'تجربة خط يدوي',
  },
  'lemon-brush-texture': {
    category: 'Handwriting',
    license: 'Unknown',
    previewText: 'تجربة خط يدوي',
  },
  katibeh: {
    category: 'Display',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'خط كتيبة للعرض العربي',
  },
  mirza: {
    category: 'Display',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'ميرزا للخط العربي المزخرف',
  },
  molhim: {
    category: 'Handwriting',
    license: 'Unknown',
    previewText: 'ملهم للكتابة اليدوية',
  },
  'noto-kufi': {
    category: 'Kufi',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'كوفي عربي هندسي',
  },
  'noto-naskh': {
    category: 'Naskh',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'نسخ عربي واضح',
  },
  'playpen-sans-arabic': {
    category: 'Handwriting',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'خط عفوي للكتابة',
  },
  'reem-kufi': {
    category: 'Kufi',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'ريم كوفي عربي',
  },
  scheherazade: {
    category: 'Naskh',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'شهرزاد للقراءة العربية',
  },
  tajawal: {
    category: 'Sans',
    license: 'SIL Open Font License 1.1',
    licenseUrl: OFL_URL,
    previewText: 'تجوال في الحروف العربية',
  },
}

export const FONT_LICENSES: Record<string, Pick<FontMetadata, 'license' | 'licenseUrl'>> =
  Object.fromEntries(
    Object.entries(FONT_FILE_METADATA).map(([id, meta]) => {
      const license: Pick<FontMetadata, 'license' | 'licenseUrl'> = {}
      if (meta.license !== undefined) license.license = meta.license
      if (meta.licenseUrl !== undefined) license.licenseUrl = meta.licenseUrl
      return [id, license]
    }),
  )

export const FONT_CATEGORIES: FontCategory[] = [
  'Handwriting',
  'Naskh',
  'Kufi',
  'Ruqaa',
  'Sans',
  'Serif',
  'Display',
  'Other',
]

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
  Katibeh: 'Katibeh',
  KatibehRegular: 'Katibeh',
  Mirza: 'Mirza',
  MirzaRegular: 'Mirza',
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
  Katibeh: 'katibeh',
  Mirza: 'mirza',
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
  const id = fontIdFromFilename(filename)
  const meta = FONT_FILE_METADATA[id] ?? { category: 'Other' as const, previewText: DEFAULT_PREVIEW }
  return {
    id,
    family: label,
    label,
    url: `/fonts/${filename}`,
    file: filename,
    ...meta,
  }
}

export function groupFontsByCategory<T extends Pick<FontAsset, 'category'>>(
  fonts: T[],
): Array<{ category: FontCategory; fonts: T[] }> {
  return FONT_CATEGORIES.map((category) => ({
    category,
    fonts: fonts.filter((font) => (font.category ?? 'Other') === category),
  })).filter((group) => group.fonts.length > 0)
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
