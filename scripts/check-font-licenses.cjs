/**
 * Fail if public/fonts contains a .ttf/.otf whose stable font id has no license
 * metadata in src/lib/fonts/fontFileMeta.ts.
 */

const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const fontsDir = path.join(root, 'public', 'fonts')
const metaFile = path.join(root, 'src', 'lib', 'fonts', 'fontFileMeta.ts')

const ID_OVERRIDES = {
  NotoNaskhArabic: 'noto-naskh',
  NotoKufiArabic: 'noto-kufi',
  ScheherazadeNew: 'scheherazade',
  ArefRuqaa: 'aref-ruqaa',
  ReemKufi: 'reem-kufi',
  PlaypenSansArabic: 'playpen-sans-arabic',
}

function stripWeightSuffix(base) {
  return base
    .replace(/\[.*?\]/g, '')
    .replace(/[-_]?(?:Regular|Bold|Medium|Light|Thin|Black|SemiBold|ExtraBold|Variable)$/i, '')
}

function fontIdFromFilename(filename) {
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

function extractMetadataIds(source) {
  const start = source.indexOf('export const FONT_FILE_METADATA')
  if (start < 0) throw new Error('FONT_FILE_METADATA export not found')
  const open = source.indexOf('{', start)
  if (open < 0) throw new Error('FONT_FILE_METADATA object not found')

  let depth = 0
  let end = -1
  for (let i = open; i < source.length; i++) {
    const ch = source[i]
    if (ch === '{') depth += 1
    if (ch === '}') depth -= 1
    if (depth === 0) {
      end = i
      break
    }
  }
  if (end < 0) throw new Error('FONT_FILE_METADATA object was not closed')

  const objectText = source.slice(open + 1, end)
  const ids = new Set()
  const entryRe = /^\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z0-9_-]+))\s*:\s*\{([\s\S]*?)^\s*\},?/gm
  let match
  while ((match = entryRe.exec(objectText))) {
    const id = match[1] || match[2] || match[3]
    const body = match[4] || ''
    if (id && /\blicense\s*:/.test(body)) ids.add(id)
  }
  return ids
}

const files = fs.existsSync(fontsDir)
  ? fs.readdirSync(fontsDir).filter((file) => /\.(ttf|otf)$/i.test(file))
  : []

const licensedIds = extractMetadataIds(fs.readFileSync(metaFile, 'utf8'))
const missing = files
  .map((file) => ({ file, id: fontIdFromFilename(file) }))
  .filter(({ id }) => !licensedIds.has(id))

if (missing.length) {
  console.error('[check-font-licenses] Missing license metadata:')
  for (const item of missing) {
    console.error(`- ${item.file} (${item.id})`)
  }
  process.exit(1)
}

console.log(`[check-font-licenses] ${files.length} font(s) have license metadata`)
