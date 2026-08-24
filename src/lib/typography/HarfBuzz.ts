/**
 * HarfBuzz WASM wrapper — loads from /public/vendor so Turbopack/Webpack
 * never bundle the Emscripten Node `import("module")` path.
 *
 * Mobile/production note: do NOT use `new Function` / `eval` to dynamic-import.
 * Many hosts (Hostinger, CDNs) ship CSP without `unsafe-eval`, which blocks that
 * pattern and silently drops us into the unjoined OpenType fallback.
 *
 * Load strategy:
 * - Main thread: inline `<script type="module">` (CSP-safe, no bundler rewrite)
 * - Web Worker: same-origin `import(url)` with webpackIgnore (no `document`)
 */

export type ShapedGlyph = {
  glyphId: number
  cluster: number
  xAdvance: number
  yAdvance: number
  xOffset: number
  yOffset: number
}

export type HbFontHandle = {
  face: unknown
  font: unknown
  shape(text: string, direction?: 'rtl' | 'ltr'): ShapedGlyph[]
  destroy(): void
}

type HbApi = {
  Blob: new (data: ArrayBuffer | Uint8Array) => unknown
  Face: new (blob: unknown, index?: number) => { upem: number }
  Font: new (face: unknown) => { setScale: (x: number, y: number) => void }
  Buffer: new () => {
    addText: (t: string) => void
    guessSegmentProperties: () => void
    setDirection: (d: unknown) => void
    setClusterLevel?: (level: number) => void
    getGlyphInfos: () => Array<{ codepoint: number; cluster: number }>
    getGlyphPositions: () => Array<{
      xAdvance: number
      yAdvance: number
      xOffset: number
      yOffset: number
    }>
    clearContents: () => void
  }
  Direction: { RTL: unknown; LTR: unknown }
  /**
   * Level 0 (default) merges marks into the base cluster — that makes separate
   * diacritic coloring impossible. Level 1 keeps mark clusters distinct.
   * @see https://harfbuzz.github.io/working-with-harfbuzz-clusters.html
   */
  ClusterLevel?: {
    MONOTONE_GRAPHEMES: number
    MONOTONE_CHARACTERS: number
    CHARACTERS: number
    DEFAULT: number
  }
  shape: (font: unknown, buffer: unknown) => void
}

const HB_PUBLIC_PATH = '/vendor/harfbuzz/index.mjs'

let hbPromise: Promise<HbApi | null> | null = null
let hbReady = false
let lastLoadError: string | null = null

export function isHarfBuzzReady(): boolean {
  return hbReady
}

export function getHarfBuzzLoadError(): string | null {
  return lastLoadError
}

function defaultBaseHref(): string {
  // `location` exists on Window and WorkerGlobalScope.
  if (typeof location !== 'undefined' && typeof location.href === 'string') {
    return location.href
  }
  return 'http://localhost/'
}

/** Absolute URL so basePath / nested deploys still resolve vendor assets. */
export function resolveHarfBuzzModuleUrl(baseHref: string = defaultBaseHref()): string {
  return new URL(HB_PUBLIC_PATH, baseHref).href
}

function isHbApi(mod: unknown): mod is HbApi {
  return (
    !!mod &&
    typeof (mod as HbApi).shape === 'function' &&
    typeof (mod as HbApi).Blob === 'function'
  )
}

/**
 * CSP-safe dynamic import that bundlers cannot statically rewrite.
 * Uses an inline `<script type="module">` so we never need `new Function` / `eval`.
 */
function importViaModuleScript(absUrl: string): Promise<HbApi> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('HarfBuzz requires a browser document'))
      return
    }

    const key = `__writerHb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`
    const g = globalThis as unknown as Record<string, unknown>
    let settled = false

    const finish = (err?: Error, api?: HbApi) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      delete g[key]
      script.remove()
      if (err) reject(err)
      else if (api) resolve(api)
      else reject(new Error('HarfBuzz module missing exports'))
    }

    const timer = window.setTimeout(() => {
      finish(new Error(`HarfBuzz module load timed out: ${absUrl}`))
    }, 20000)

    g[key] = (mod: unknown) => {
      if (isHbApi(mod)) finish(undefined, mod)
      else finish(new Error('HarfBuzz module incomplete'))
    }

    const script = document.createElement('script')
    script.type = 'module'
    // Imports resolve relative to absUrl, so ./harfbuzz.js + harfbuzz.wasm work.
    script.textContent = `
      import * as mod from ${JSON.stringify(absUrl)};
      const deliver = globalThis[${JSON.stringify(key)}];
      if (typeof deliver === 'function') deliver(mod);
    `
    script.onerror = () => {
      finish(new Error(`Failed to load HarfBuzz script from ${absUrl}`))
    }
    document.head.appendChild(script)
  })
}

/**
 * Worker / non-DOM path: same-origin dynamic import of the public vendor module.
 * `webpackIgnore` / `@vite-ignore` keep the bundler from rewriting the URL.
 */
async function importViaWorkerDynamicImport(absUrl: string): Promise<HbApi> {
  const mod = await import(
    /* webpackIgnore: true */
    /* @vite-ignore */
    absUrl
  )
  if (isHbApi(mod)) return mod
  throw new Error('HarfBuzz module incomplete (worker import)')
}

function canUseDocumentLoader(): boolean {
  return typeof document !== 'undefined' && typeof document.createElement === 'function'
}

function loadHb(): Promise<HbApi | null> {
  // SSR / Node — no shaping
  if (typeof self === 'undefined') return Promise.resolve(null)

  if (!hbPromise) {
    const url = resolveHarfBuzzModuleUrl()
    const loader = canUseDocumentLoader()
      ? importViaModuleScript(url)
      : importViaWorkerDynamicImport(url)

    hbPromise = loader
      .then((api) => {
        hbReady = true
        lastLoadError = null
        return api
      })
      .catch((err) => {
        hbReady = false
        lastLoadError = err instanceof Error ? err.message : String(err)
        console.warn('[HarfBuzz] failed to load; Arabic will render unjoined', err)
        return null
      })
  }
  return hbPromise
}

/** Prefetch at app boot so the first paint doesn't race the WASM download. */
export function preloadHarfBuzz(): Promise<boolean> {
  return loadHb().then((api) => !!api)
}

export async function createHbFont(fontBytes: ArrayBuffer): Promise<HbFontHandle> {
  const hb = await loadHb()
  if (!hb) {
    throw new Error(lastLoadError ?? 'HarfBuzz unavailable')
  }

  const blob = new hb.Blob(fontBytes)
  const face = new hb.Face(blob)
  const font = new hb.Font(face)
  const upem = face.upem || 1000
  try {
    font.setScale(upem, upem)
  } catch {
    // ignore
  }

  return {
    face,
    font,
    shape(text, direction = 'rtl') {
      const buffer = new hb.Buffer()
      buffer.addText(text)
      buffer.guessSegmentProperties()
      try {
        buffer.setDirection(direction === 'rtl' ? hb.Direction.RTL : hb.Direction.LTR)
      } catch {
        // ignore
      }
      // Keep Arabic harakat on their own clusters so GlyphClassification can
      // bind diacriticInk separately from letter ink.
      try {
        const level = hb.ClusterLevel?.MONOTONE_CHARACTERS ?? 1
        buffer.setClusterLevel?.(level)
      } catch {
        // Older wasm builds may omit cluster level — fall back to default.
      }
      hb.shape(font, buffer)
      const infos = buffer.getGlyphInfos()
      const positions = buffer.getGlyphPositions()
      const glyphs = infos.map((info, i) => ({
        glyphId: info.codepoint,
        cluster: info.cluster,
        xAdvance: positions[i]?.xAdvance ?? 0,
        yAdvance: positions[i]?.yAdvance ?? 0,
        xOffset: positions[i]?.xOffset ?? 0,
        yOffset: positions[i]?.yOffset ?? 0,
      }))
      buffer.clearContents()
      return glyphs
    },
    destroy() {},
  }
}

export function shapeArabicFallback(
  text: string,
  getGlyphId: (codePoint: number) => number,
  getAdvance: (glyphId: number) => number,
  direction: 'rtl' | 'ltr' = 'rtl',
): ShapedGlyph[] {
  const chars = [...text]
  const glyphs: ShapedGlyph[] = []
  let cluster = 0
  for (const ch of chars) {
    const cp = ch.codePointAt(0) ?? 0
    const glyphId = getGlyphId(cp)
    glyphs.push({
      glyphId,
      cluster,
      xAdvance: getAdvance(glyphId),
      yAdvance: 0,
      xOffset: 0,
      yOffset: 0,
    })
    cluster++
  }
  // Logical string order → visual LTR for our placer when writing RTL
  return direction === 'rtl' ? glyphs.reverse() : glyphs
}

export function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text)
}

/** @internal test helper */
export function resetHarfBuzzForTests(): void {
  hbPromise = null
  hbReady = false
  lastLoadError = null
}
