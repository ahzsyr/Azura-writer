import { describe, expect, it, beforeEach } from 'vitest'
import {
  listPlugins,
  registerPlugin,
  resetPluginsForTests,
  type Plugin,
} from '@/lib/plugins/registry'
import {
  registerBuiltinPlugins,
  resetBuiltinPluginsBootForTests,
} from '@/lib/plugins/bootstrap'
import { inkFadeEffect, inkFadePlugin } from '@/lib/plugins/effects/inkFade'
import {
  EFFECT_META,
  listAddableEffectTypes,
  registerEffectMeta,
} from '@/lib/effects/docEffects'
import {
  EFFECT_REGISTRY,
  runEffectGraph,
  type EffectNode,
  type InkGeometrySet,
} from '@/lib/effects/EffectGraph'
import { createDefaultDocument } from '@/lib/document'
import { createCacheHub } from '@/lib/cache'
import { createDiagnosticsService } from '@/lib/diagnostics/DiagnosticsService'
import { SVG_CAPABILITIES } from '@/lib/rendering/Renderer'
import { identityAffine } from '@/types/SceneGraph'
import type { RenderContext } from '@/lib/rendering/RenderContext'
import { color, opacity, pt } from '@/lib/units'
import { createRngFactory } from '@/lib/random/RNG'

function makeCtx(): RenderContext {
  const doc = createDefaultDocument()
  return {
    document: doc,
    fonts: {} as RenderContext['fonts'],
    rng: createRngFactory(doc.layout.seed),
    cache: createCacheHub(),
    dpi: 72,
    pageUnit: 'pt',
    rendererCapabilities: SVG_CAPABILITIES,
    settings: { showDiagnostics: false, quality: 'high' },
    diagnostics: createDiagnosticsService(),
  }
}

function baseInk(opacityValue = 1): InkGeometrySet {
  return {
    geometries: [
      {
        id: 'g0',
        kind: 'glyph',
        path: 'M0 0 L10 0 L10 10 Z',
        transform: identityAffine(),
        bounds: { x: pt(0), y: pt(0), width: pt(10), height: pt(10) },
        glyphId: 1,
        cluster: 0,
      },
    ],
    materials: {
      ink: {
        id: 'ink',
        color: color('#111'),
        opacity: opacity(opacityValue),
        grain: 0.1,
        gloss: 0.1,
        bleed: 0.1,
        softEdge: 0.1,
      },
    },
    ink: [{ geometryId: 'g0', materialId: 'ink' }],
    filters: [],
  }
}

describe('plugin effects registration', () => {
  beforeEach(() => {
    resetPluginsForTests()
    resetBuiltinPluginsBootForTests()
  })

  it('registers a test effect into EFFECT_REGISTRY and EFFECT_META', () => {
    const node: EffectNode = {
      id: 'testTint',
      apply(_ctx, input) {
        return input
      },
    }
    const plugin: Plugin = {
      kind: 'effect',
      id: 'test-tint-plugin',
      register(ctx) {
        ctx.registerEffect?.(node, {
          label: 'Test tint',
          description: 'No-op test effect',
        })
      },
    }
    registerPlugin(plugin)
    expect(EFFECT_REGISTRY.testTint).toBe(node)
    expect(EFFECT_META.testTint?.label).toBe('Test tint')
    expect(listAddableEffectTypes()).toContain('testTint')
    expect(listPlugins('effect').some((p) => p.id === 'test-tint-plugin')).toBe(true)
  })

  it('idempotent registerPlugin skips duplicate ids', () => {
    registerPlugin(inkFadePlugin)
    registerPlugin(inkFadePlugin)
    expect(listPlugins().filter((p) => p.id === 'builtin-ink-fade')).toHaveLength(1)
  })

  it('registerBuiltinPlugins is idempotent', () => {
    registerBuiltinPlugins()
    registerBuiltinPlugins()
    expect(listPlugins().filter((p) => p.id === 'builtin-ink-fade')).toHaveLength(1)
    expect(EFFECT_REGISTRY.inkFade).toBeDefined()
    expect(listAddableEffectTypes()).toContain('inkFade')
  })

  it('inkFade runEffectGraph reduces opacity', () => {
    registerEffectMeta('inkFade', {
      label: 'Ink fade',
      description: 'Lightens strokes and softens edges',
    })
    EFFECT_REGISTRY.inkFade = inkFadeEffect
    const input = baseInk(1)
    const before = input.materials.ink!.opacity as number
    const out = runEffectGraph(makeCtx(), input, [{ type: 'inkFade', amount: 1 }], {}, {
      type: 'ballpoint',
      angleDeg: 0,
      minWidthPt: 0.3,
      maxWidthPt: 0.6,
    })
    expect(out.materials.ink!.opacity as number).toBeLessThan(before)
    expect(out.materials.ink!.softEdge).toBeGreaterThan(input.materials.ink!.softEdge)
  })
})
