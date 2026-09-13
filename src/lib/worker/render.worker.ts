/**
 * render.worker.ts — off-main-thread rendering worker for AZURA.
 *
 * Runs the same pipeline as `createMainThreadRenderBridge` (buildDocumentScene +
 * SvgRenderer) inside a dedicated Web Worker.
 *
 * HarfBuzz loads via same-origin dynamic import in workers (see HarfBuzz.ts).
 * The editor currently uses the main-thread bridge so Arabic shaping is guaranteed;
 * this worker remains available for batch / future off-main-thread work.
 *
 * Message protocol:
 *   Incoming  → WorkerRequest  (buildScene | render | invalidate)
 *   Outgoing  → WorkerResponse (scene | rendered | error | ready)
 *
 * The worker is stateful: it keeps a shared cache and last RenderContext
 * between render calls so the same `render(scene)` pattern as the main-thread
 * bridge works.
 */

import type { WriterDocument } from '@/lib/document'
import type { DocumentScene } from '@/types/SceneGraph'
import type { RenderOutput, RenderContext } from '@/lib/rendering/RenderContext'
import type { RenderParams } from './RenderBridge'
import { createRenderContext } from './RenderBridge'
import { buildDocumentScene, type BlockSceneFragment } from '@/lib/rendering/RenderingEngine'
import { getDefaultRenderer } from '@/lib/rendering/SvgRenderer'
import { createCacheHub } from '@/lib/cache'
import { createFontRegistry } from '@/lib/fonts/FontLoader'
import type { FontAsset } from '@/lib/fonts/fontFileMeta'
import { preloadHarfBuzz } from '@/lib/typography/HarfBuzz'

// ---------------------------------------------------------------------------
// Message types
// ---------------------------------------------------------------------------

export type WorkerRequest =
  | { type: 'buildScene'; doc: WriterDocument; params: RenderParams; requestId: string }
  | { type: 'render'; scene: DocumentScene; doc?: WriterDocument; requestId: string }
  | { type: 'REGISTER_FONT_FACE'; font: FontAsset }
  | { type: 'invalidate' }

export type WorkerResponse =
  | { type: 'scene'; scene: DocumentScene; requestId: string }
  | { type: 'rendered'; output: RenderOutput; requestId: string }
  | { type: 'error'; error: string; requestId: string }
  | { type: 'ready' }

// ---------------------------------------------------------------------------
// Worker-side state
// ---------------------------------------------------------------------------

const renderer = getDefaultRenderer()
const sharedCache = createCacheHub()
const blockFragments = new Map<string, BlockSceneFragment>()
const fonts = createFontRegistry()
let lastCtx: RenderContext | null = null

// ---------------------------------------------------------------------------
// Message handler
// ---------------------------------------------------------------------------

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data

  if (msg.type === 'invalidate') {
    sharedCache.clearAll()
    blockFragments.clear()
    return
  }

  if (msg.type === 'REGISTER_FONT_FACE') {
    // Protocol stub for future off-thread FontFace registration.
    // The current renderer still loads fonts through FontRegistry by id/url.
    return
  }

  if (msg.type === 'buildScene') {
    const { doc, params, requestId } = msg
    try {
      await preloadHarfBuzz()
      for (const f of doc.customFonts ?? []) {
        await fonts.loadCustom(f.id, f.name, f.dataUrl)
      }
      if (doc.fontId) {
        await fonts.load(doc.fontId)
      }
      // Use the same FontRegistry we preloaded — createRenderContext's singleton
      // would be a different empty registry in this realm.
      const ctx: RenderContext = {
        ...createRenderContext(doc, params),
        fonts,
        cache: sharedCache,
      }
      lastCtx = ctx
      const scene = await buildDocumentScene(ctx, blockFragments)
      const response: WorkerResponse = { type: 'scene', scene, requestId }
      self.postMessage(response)
    } catch (err) {
      const response: WorkerResponse = {
        type: 'error',
        error: err instanceof Error ? err.message : String(err),
        requestId,
      }
      self.postMessage(response)
    }
    return
  }

  if (msg.type === 'render') {
    const { scene, doc, requestId } = msg
    try {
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
      }
      const output = renderer.render(ctx, scene)
      lastCtx = ctx
      const response: WorkerResponse = { type: 'rendered', output, requestId }
      self.postMessage(response)
    } catch (err) {
      const response: WorkerResponse = {
        type: 'error',
        error: err instanceof Error ? err.message : String(err),
        requestId,
      }
      self.postMessage(response)
    }
    return
  }
}

// Signal main thread that worker is ready
const ready: WorkerResponse = { type: 'ready' }
self.postMessage(ready)
