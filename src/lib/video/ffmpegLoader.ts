/**
 * Lazy singleton loader for FFmpeg.wasm (single-thread core).
 *
 * Critical Hostinger / Next.js detail:
 * `@ffmpeg/ffmpeg` always spawns a `type: "module"` worker. Next webpack-bundles
 * that worker and breaks `import(absoluteUrl)`. We therefore:
 * 1. Serve an *unbundled* worker from `/vendor/ffmpeg/worker.js`
 * 2. Pass it as `classWorkerURL` so native `import(coreURL)` works
 * 3. Never use blob: URLs (also fail as module import targets here)
 */

import { FFmpeg } from '@ffmpeg/ffmpeg'

/** Same-origin paths written by scripts/vendor-ffmpeg.cjs */
export const FFMPEG_CORE_JS = '/vendor/ffmpeg/ffmpeg-core.js'
export const FFMPEG_CORE_WASM = '/vendor/ffmpeg/ffmpeg-core.wasm'
export const FFMPEG_WORKER_JS = '/vendor/ffmpeg/worker.js'

let ffmpeg: FFmpeg | null = null
let loadPromise: Promise<FFmpeg> | null = null

export function isFFmpegLoaded(): boolean {
  return !!ffmpeg?.loaded
}

/** Absolute same-origin URL for module-worker `import()`. */
export function absoluteVendorUrl(path: string): string {
  if (typeof window === 'undefined') return path
  return new URL(path, window.location.origin).href
}

function wrapLoadError(err: unknown): Error {
  if (err instanceof DOMException && err.name === 'AbortError') return err
  const msg = err instanceof Error ? err.message : String(err ?? 'unknown')
  return new Error(
    `FFmpeg encoder failed to load (${msg}). Try WebM, or redeploy so /vendor/ffmpeg is on the server.`,
  )
}

/** Ensure the JS core is a real module, not an HTML 404/SPA shell with status 200. */
async function assertCoreModule(coreURL: string, signal?: AbortSignal) {
  let res: Response
  try {
    res = await fetch(coreURL, { method: 'GET', cache: 'no-cache', signal })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new Error(
      `Could not fetch ${FFMPEG_CORE_JS}. Check public/vendor/ffmpeg is deployed.`,
    )
  }
  if (!res.ok) {
    throw new Error(
      `${FFMPEG_CORE_JS} returned ${res.status}. Upload public/vendor/ffmpeg from npm run build.`,
    )
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase()
  const text = await res.text()
  const looksLikeJs =
    ct.includes('javascript') ||
    ct.includes('ecmascript') ||
    ct.includes('text/plain') ||
    text.includes('createFFmpegCore')
  if (!looksLikeJs || text.trimStart().startsWith('<') || !text.includes('createFFmpegCore')) {
    throw new Error(
      `${FFMPEG_CORE_JS} is not valid FFmpeg core JS (got content-type "${ct || 'unknown'}"). Redeploy public/vendor/ffmpeg.`,
    )
  }
}

async function assertWorkerReachable(workerURL: string, signal?: AbortSignal) {
  let res: Response
  try {
    res = await fetch(workerURL, { method: 'GET', cache: 'no-cache', signal })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new Error(`Could not fetch ${FFMPEG_WORKER_JS}`)
  }
  if (!res.ok) {
    throw new Error(
      `${FFMPEG_WORKER_JS} returned ${res.status}. Upload the vendored FFmpeg worker.`,
    )
  }
  const text = await res.text()
  if (!text.includes('createFFmpegCore') && !text.includes('FFMessageType')) {
    throw new Error(`${FFMPEG_WORKER_JS} does not look like the FFmpeg worker script`)
  }
}

export async function getFFmpeg(signal?: AbortSignal): Promise<FFmpeg> {
  if (typeof window === 'undefined') {
    throw new Error('FFmpeg requires a browser')
  }
  if (ffmpeg?.loaded) return ffmpeg
  if (!loadPromise) {
    loadPromise = (async () => {
      const instance = new FFmpeg()
      const coreURL = absoluteVendorUrl(FFMPEG_CORE_JS)
      const wasmURL = absoluteVendorUrl(FFMPEG_CORE_WASM)
      const classWorkerURL = absoluteVendorUrl(FFMPEG_WORKER_JS)

      try {
        await assertCoreModule(coreURL, signal)
        await assertWorkerReachable(classWorkerURL, signal)
      } catch (err) {
        throw wrapLoadError(err)
      }

      if (signal?.aborted) {
        throw new DOMException('Export cancelled', 'AbortError')
      }

      try {
        // Unbundled public worker — required so import(coreURL) is native ESM.
        await instance.load({ coreURL, wasmURL, classWorkerURL }, { signal })
      } catch (err) {
        throw wrapLoadError(err)
      }
      ffmpeg = instance
      return instance
    })().catch((err) => {
      loadPromise = null
      ffmpeg = null
      throw err
    })
  }
  return loadPromise
}

/** @internal */
export function resetFFmpegForTests(): void {
  ffmpeg = null
  loadPromise = null
}
