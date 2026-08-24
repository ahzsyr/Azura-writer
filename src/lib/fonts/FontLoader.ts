import { parse as parseOpenType, type Font as OpenTypeFont } from 'opentype.js'
import { DISCOVERED_FONTS } from '@/lib/fonts/discoveredFonts.generated'
import type { FontAsset } from '@/lib/fonts/fontFileMeta'

export type { FontAsset }
export type BuiltinFontId = string

/** Builtin fonts discovered from public/fonts/ (generated + optional runtime refresh). */
let runtimeFonts: FontAsset[] | null = null

export function getBuiltinFonts(): FontAsset[] {
  return runtimeFonts ?? DISCOVERED_FONTS
}

/** Apply a fresh list from /api/fonts or manifest (drop-in folder support). */
export function setBuiltinFonts(fonts: FontAsset[]): void {
  runtimeFonts = fonts.length ? fonts : DISCOVERED_FONTS
}

/** @deprecated use getBuiltinFonts() — kept for existing imports */
export const BUILTIN_FONTS: FontAsset[] = DISCOVERED_FONTS

export type LoadedFont = {
  id: string
  family: string
  label: string
  bytes: ArrayBuffer
  opentype: OpenTypeFont
  hbFace?: unknown
  hbFont?: unknown
}

export type FontRegistry = {
  get(id: string): LoadedFont | undefined
  list(): FontAsset[]
  load(id: string): Promise<LoadedFont>
  loadCustom(id: string, name: string, dataUrl: string): Promise<LoadedFont>
  ensureHarfBuzz(font: LoadedFont): Promise<LoadedFont>
}

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to load font: ${url}`)
  return res.arrayBuffer()
}

function dataUrlToBuffer(dataUrl: string): ArrayBuffer {
  const base64 = dataUrl.split(',')[1]
  if (!base64) throw new Error('Invalid font data URL')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

let singleton: FontRegistry | null = null

export function createFontRegistry(): FontRegistry {
  if (singleton) return singleton
  const cache = new Map<string, LoadedFont>()
  const customAssets: FontAsset[] = []

  singleton = {
    get(id) {
      return cache.get(id)
    },
    list() {
      return [...getBuiltinFonts(), ...customAssets]
    },
    async load(id) {
      const existing = cache.get(id)
      if (existing) return existing
      const asset =
        getBuiltinFonts().find((f) => f.id === id) ?? customAssets.find((f) => f.id === id)
      if (!asset) throw new Error(`Unknown font: ${id}`)
      const bytes = await fetchBytes(asset.url)
      const ot = parseOpenType(bytes.slice(0))
      const loaded: LoadedFont = {
        id: asset.id,
        family: asset.family,
        label: asset.label,
        bytes,
        opentype: ot,
      }
      cache.set(id, loaded)
      return loaded
    },
    async loadCustom(id, name, dataUrl) {
      const existing = cache.get(id)
      if (existing) return existing
      const bytes = dataUrlToBuffer(dataUrl)
      const ot = parseOpenType(bytes.slice(0))
      const asset: FontAsset = { id, family: name, label: name, url: dataUrl }
      if (!customAssets.find((a) => a.id === id)) customAssets.push(asset)
      const loaded: LoadedFont = { id, family: name, label: name, bytes, opentype: ot }
      cache.set(id, loaded)
      return loaded
    },
    async ensureHarfBuzz(font) {
      if (font.hbFont) return font
      try {
        const hb = await import('@/lib/typography/HarfBuzz')
        const shaped = await hb.createHbFont(font.bytes)
        if (!shaped.face || !shaped.font) {
          font.hbFace = undefined
          font.hbFont = undefined
          return font
        }
        font.hbFace = shaped.face
        font.hbFont = shaped
      } catch {
        font.hbFace = undefined
        font.hbFont = undefined
      }
      return font
    },
  }
  return singleton
}

/** Refresh builtin list from /api/fonts (or static manifest). Safe to call on the client. */
export async function refreshBuiltinFontsFromServer(): Promise<FontAsset[]> {
  try {
    const res = await fetch('/api/fonts', { cache: 'no-store' })
    if (res.ok) {
      const data = (await res.json()) as { fonts?: FontAsset[] }
      if (data.fonts?.length) {
        setBuiltinFonts(data.fonts)
        return data.fonts
      }
    }
  } catch {
    /* fall through */
  }
  try {
    const res = await fetch('/fonts/manifest.json', { cache: 'no-store' })
    if (res.ok) {
      const data = (await res.json()) as { fonts?: FontAsset[] }
      if (data.fonts?.length) {
        setBuiltinFonts(data.fonts)
        return data.fonts
      }
    }
  } catch {
    /* ignore */
  }
  return getBuiltinFonts()
}
