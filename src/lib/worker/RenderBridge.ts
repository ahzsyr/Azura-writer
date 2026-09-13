import type { WriterDocument } from '@/lib/document'
import type { DocumentScene } from '@/types/SceneGraph'
import type { RenderOutput, RenderContext, QualityTier } from '@/lib/rendering/RenderContext'
import { QUALITY_DPI } from '@/lib/rendering/qualityProfile'
import { createCacheHub } from '@/lib/cache'
import { createDiagnosticsService } from '@/lib/diagnostics/DiagnosticsService'
import { createRngFactory } from '@/lib/random/RNG'
import { createFontRegistry, type FontRegistry } from '@/lib/fonts/FontLoader'
import type { FontAsset } from '@/lib/fonts/fontFileMeta'
import { buildDocumentScene, type BlockSceneFragment } from '@/lib/rendering/RenderingEngine'
import { getDefaultRenderer } from '@/lib/rendering/SvgRenderer'
import { SVG_CAPABILITIES } from '@/lib/rendering/Renderer'

/**
 * Explicit render parameters passed alongside WriterDocument.
 * No renderer, bridge, or hook may read Zustand session state for rendering — these
 * parameters carry everything the renderer needs beyond the document.
 */
export type RenderParams = {
  activePageId: string
  quality: QualityTier
  animationTimeMs?: number
}

export interface RenderBridge {
  buildScene(doc: WriterDocument, params: RenderParams): Promise<DocumentScene>
  render(scene: DocumentScene, doc?: WriterDocument): Promise<RenderOutput>
  registerFontFace?(font: FontAsset): Promise<void>
  getDiagnostics(): ReturnType<ReturnType<typeof createDiagnosticsService>['snapshot']>
  /** Drop layout/glyph/scene caches so typography changes cannot reuse stale ink. */
  invalidateGeometryCaches(): void
}

let sharedFonts: FontRegistry | null = null

function fonts(): FontRegistry {
  if (!sharedFonts) sharedFonts = createFontRegistry()
  return sharedFonts
}

export function createRenderContext(doc: WriterDocument, params?: Pick<RenderParams, 'quality'>): RenderContext {
  const quality = params?.quality ?? 'high'
  return {
    document: doc,
    fonts: fonts(),
    rng: createRngFactory(doc.layout.seed),
    cache: createCacheHub(),
    dpi: QUALITY_DPI[quality],
    pageUnit: 'pt',
    rendererCapabilities: SVG_CAPABILITIES,
    settings: { showDiagnostics: true, quality },
    diagnostics: createDiagnosticsService(),
  }
}

/**
 * Create an off-main-thread `RenderBridge` backed by a dedicated Web Worker.
 * Returns null if workers are unavailable (SSR, print, test environments).
 *
 * Wire: useRendererPipeline checks for null and falls back to main-thread.
 */
export function createWorkerRenderBridge(): RenderBridge | null {
  if (typeof Worker === 'undefined') return null

  let worker: Worker
  try {
    worker = new Worker(new URL('./render.worker', import.meta.url))
  } catch {
    return null
  }

  let ready = false
  let readyResolve: (() => void) | undefined
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve
  })

  type PendingEntry = {
    resolve: (value: unknown) => void
    reject: (reason: unknown) => void
    type: 'scene' | 'rendered'
  }
  const pending = new Map<string, PendingEntry>()

  // Track the latest buildScene requestId so superseded responses are discarded.
  let latestBuildRequestId: string | null = null

  let reqCounter = 0
  function nextId(): string {
    return `r${++reqCounter}`
  }

  worker.onmessage = (event: MessageEvent) => {
    const msg = event.data as import('./render.worker').WorkerResponse
    if (msg.type === 'ready') {
      ready = true
      readyResolve?.()
      return
    }
    if (msg.type === 'scene') {
      // Discard stale buildScene responses
      if (msg.requestId !== latestBuildRequestId) return
      const entry = pending.get(msg.requestId)
      if (entry) {
        pending.delete(msg.requestId)
        entry.resolve(msg.scene)
      }
      return
    }
    if (msg.type === 'rendered') {
      const entry = pending.get(msg.requestId)
      if (entry) {
        pending.delete(msg.requestId)
        entry.resolve(msg.output)
      }
      return
    }
    if (msg.type === 'error') {
      const entry = pending.get(msg.requestId)
      if (entry) {
        pending.delete(msg.requestId)
        entry.reject(new Error(msg.error))
      }
    }
  }

  worker.onerror = (event) => {
    const err = new Error(event.message ?? 'Worker error')
    for (const entry of pending.values()) {
      entry.reject(err)
    }
    pending.clear()
  }

  return {
    async buildScene(doc, params) {
      if (!ready) await readyPromise
      const requestId = nextId()
      latestBuildRequestId = requestId
      return new Promise<DocumentScene>((resolve, reject) => {
        pending.set(requestId, { resolve: resolve as (v: unknown) => void, reject, type: 'scene' })
        const msg: import('./render.worker').WorkerRequest = {
          type: 'buildScene',
          doc,
          params,
          requestId,
        }
        worker.postMessage(msg)
      })
    },
    async render(scene, doc) {
      if (!ready) await readyPromise
      const requestId = nextId()
      return new Promise<RenderOutput>((resolve, reject) => {
        pending.set(requestId, {
          resolve: resolve as (v: unknown) => void,
          reject,
          type: 'rendered',
        })
        const msg: import('./render.worker').WorkerRequest = {
          type: 'render',
          scene,
          doc,
          requestId,
        }
        worker.postMessage(msg)
      })
    },
    async registerFontFace(font) {
      if (!ready) await readyPromise
      const msg: import('./render.worker').WorkerRequest = { type: 'REGISTER_FONT_FACE', font }
      worker.postMessage(msg)
    },
    invalidateGeometryCaches() {
      const msg: import('./render.worker').WorkerRequest = { type: 'invalidate' }
      worker.postMessage(msg)
    },
    getDiagnostics() {
      // Worker diagnostics are not yet surfaced; return empty snapshot.
      return createDiagnosticsService().snapshot()
    },
  }
}

/** In-process async bridge — swap later for WorkerRenderBridge without UI changes. */
export function createMainThreadRenderBridge(): RenderBridge {
  let lastCtx: RenderContext | null = null
  const renderer = getDefaultRenderer()
  const sharedCache = createCacheHub()
  const blockFragments = new Map<string, BlockSceneFragment>()

  return {
    async buildScene(doc, params) {
      const ctx: RenderContext = {
        ...createRenderContext(doc, params),
        cache: sharedCache,
      }
      lastCtx = ctx
      return buildDocumentScene(ctx, blockFragments)
    },
    async render(scene, doc) {
      const ctx =
        lastCtx ??
        createRenderContext(
          doc ??
            ({
              layout: { seed: scene.meta.seed },
            } as WriterDocument),
        )
      if (doc) {
        ctx.document = doc
        ctx.rng = createRngFactory(doc.layout.seed)
      }
      const out = renderer.render(ctx, scene)
      lastCtx = ctx
      return out
    },
    async registerFontFace() {
      // Main-thread bridge already resolves fonts through FontRegistry.
    },
    invalidateGeometryCaches() {
      sharedCache.clearAll()
      blockFragments.clear()
    },
    getDiagnostics() {
      return lastCtx?.diagnostics.snapshot() ?? createDiagnosticsService().snapshot()
    },
  }
}
