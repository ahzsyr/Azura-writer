import type { WriterDocument } from '@/lib/document'
import type { DocumentScene } from '@/types/SceneGraph'
import type { RenderOutput, RenderContext } from '@/lib/rendering/RenderContext'
import { createCacheHub } from '@/lib/cache'
import { createDiagnosticsService } from '@/lib/diagnostics/DiagnosticsService'
import { createRngFactory } from '@/lib/random/RNG'
import { createFontRegistry, type FontRegistry } from '@/lib/fonts/FontLoader'
import { buildDocumentScene, type BlockSceneFragment } from '@/lib/rendering/RenderingEngine'
import { getDefaultRenderer } from '@/lib/rendering/SvgRenderer'
import { SVG_CAPABILITIES } from '@/lib/rendering/Renderer'

export interface RenderBridge {
  buildScene(doc: WriterDocument): Promise<DocumentScene>
  render(scene: DocumentScene, doc?: WriterDocument): Promise<RenderOutput>
  getDiagnostics(): ReturnType<ReturnType<typeof createDiagnosticsService>['snapshot']>
}

let sharedFonts: FontRegistry | null = null

function fonts(): FontRegistry {
  if (!sharedFonts) sharedFonts = createFontRegistry()
  return sharedFonts
}

export function createRenderContext(doc: WriterDocument): RenderContext {
  return {
    document: doc,
    fonts: fonts(),
    rng: createRngFactory(doc.layout.seed),
    cache: createCacheHub(),
    dpi: 72,
    pageUnit: 'pt',
    rendererCapabilities: SVG_CAPABILITIES,
    settings: { showDiagnostics: true, quality: 'high' },
    diagnostics: createDiagnosticsService(),
  }
}

/** In-process async bridge — swap later for WorkerRenderBridge without UI changes. */
export function createMainThreadRenderBridge(): RenderBridge {
  let lastCtx: RenderContext | null = null
  const renderer = getDefaultRenderer()
  const sharedCache = createCacheHub()
  const blockFragments = new Map<string, BlockSceneFragment>()

  return {
    async buildScene(doc) {
      const ctx: RenderContext = {
        ...createRenderContext(doc),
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
      const key = `${scene.meta.seed}-${scene.diagnostics?.glyphCount}-${renderer.id}`
      const cached = ctx.cache.render.get(key) as RenderOutput | undefined
      if (cached) return cached
      const out = renderer.render(ctx, scene)
      ctx.cache.render.set(key, out)
      lastCtx = ctx
      return out
    },
    getDiagnostics() {
      return lastCtx?.diagnostics.snapshot() ?? createDiagnosticsService().snapshot()
    },
  }
}
