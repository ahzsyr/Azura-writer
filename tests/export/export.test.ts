import { describe, expect, it } from 'vitest'
import { createDefaultDocument } from '@/lib/document'
import { createCacheHub } from '@/lib/cache'
import { createDiagnosticsService } from '@/lib/diagnostics/DiagnosticsService'
import { createRngFactory } from '@/lib/random/RNG'
import { SVG_CAPABILITIES } from '@/lib/rendering/Renderer'
import { SvgRenderer } from '@/lib/rendering/SvgRenderer'
import type { RenderContext } from '@/lib/rendering/RenderContext'
import type { DocumentScene } from '@/types/SceneGraph'
import { color, opacity, pt } from '@/lib/units'
import { RuleBasedAssistant } from '@/lib/assistant'
import { getPenPreset } from '@/lib/pens/registry'
import { runPaperEngine } from '@/lib/paper/Engine'

describe('export svg preserves layers', () => {
  it('includes paper and ink groups', () => {
    const doc = createDefaultDocument()
    const ctx: RenderContext = {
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
    const scene: DocumentScene = {
      meta: {
        widthPt: pt(100),
        heightPt: pt(100),
        seed: 1,
        margins: { top: pt(10), right: pt(10), bottom: pt(10), left: pt(10) },
        rotationDeg: 0,
        opacity: opacity(1),
        blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 },
        inkBounds: { x: 20, y: 35, width: 5, height: 5 },
      },
      paper: runPaperEngine({ paperId: 'lined' }),
      geometries: {
        g0: {
          id: 'g0',
          kind: 'glyph',
          path: 'M0 0 L5 0 L5 5 Z',
          transform: { a: 1, b: 0, c: 0, d: 1, e: 20, f: 40 },
          bounds: { x: pt(20), y: pt(35), width: pt(5), height: pt(5) },
          glyphId: 1,
          cluster: 0,
        },
      },
      materials: {
        ink: {
          id: 'ink',
          color: color('#123456'),
          opacity: opacity(0.9),
          grain: 0,
          gloss: 0,
          bleed: 0,
          softEdge: 0,
        },
      },
      ink: [{ geometryId: 'g0', materialId: 'ink' }],
      inkStyle: {
        penId: 'gel',
        nibType: 'gel',
        strokeWidth: 0.5,
        angleDeg: 0,
        gloss: 0.5,
        grain: 0,
        bleed: 0,
        softEdge: 0,
      },
      overlays: [],
      defs: { filters: [] },
    }
    const svg = SvgRenderer.render(ctx, scene).markup
    expect(svg).toContain('id="paper"')
    expect(svg).toContain('id="ink"')
    expect(svg).toContain('#123456')
  })

  it('applies signature/date filters only to their own ink groups', () => {
    const doc = createDefaultDocument()
    const ctx: RenderContext = {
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
    const inkStyle = {
      penId: 'fountain',
      nibType: 'fountain',
      strokeWidth: 0.8,
      angleDeg: 0,
      gloss: 0,
      grain: 0,
      bleed: 0,
      softEdge: 0,
    }
    const scene: DocumentScene = {
      meta: {
        widthPt: pt(200),
        heightPt: pt(200),
        seed: 2,
        margins: { top: pt(10), right: pt(10), bottom: pt(10), left: pt(10) },
        rotationDeg: 0,
        opacity: opacity(1),
        blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 },
        inkBounds: { x: 20, y: 35, width: 5, height: 5 },
      },
      paper: runPaperEngine({ paperId: 'plain' }),
      geometries: {
        'b0-g0': {
          id: 'b0-g0',
          kind: 'glyph',
          path: 'M0 0 L5 0 L5 5 Z',
          transform: { a: 1, b: 0, c: 0, d: 1, e: 20, f: 40 },
          bounds: { x: pt(20), y: pt(35), width: pt(5), height: pt(5) },
          glyphId: 1,
          cluster: 0,
        },
        'b1-g0': {
          id: 'b1-g0',
          kind: 'glyph',
          path: 'M0 0 L4 0 L4 4 Z',
          transform: { a: 1, b: 0, c: 0, d: 1, e: 80, f: 120 },
          bounds: { x: pt(80), y: pt(116), width: pt(4), height: pt(4) },
          glyphId: 2,
          cluster: 0,
        },
      },
      materials: {
        'b0-ink': {
          id: 'b0-ink',
          color: color('#111111'),
          opacity: opacity(1),
          grain: 0,
          gloss: 0,
          bleed: 0,
          softEdge: 0,
        },
        'b1-ink': {
          id: 'b1-ink',
          color: color('#334455'),
          opacity: opacity(1),
          grain: 0.4,
          gloss: 0,
          bleed: 0.3,
          softEdge: 0,
        },
      },
      ink: [
        { geometryId: 'b0-g0', materialId: 'b0-ink' },
        { geometryId: 'b1-g0', materialId: 'b1-ink', filterIds: ['b1-grain-0'] },
      ],
      inkGroups: [
        {
          blockId: 'text-1',
          blockType: 'text',
          geometryIds: ['b0-g0'],
          ink: [{ geometryId: 'b0-g0', materialId: 'b0-ink' }],
          materialIds: ['b0-ink'],
          filterIds: [],
          blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 },
          inkBounds: { x: 20, y: 35, width: 5, height: 5 },
          strokeWidth: 0.8,
          inkStyle,
          zIndex: 0,
          writeDir: 'rtl',
        },
        {
          blockId: 'signature-1',
          blockType: 'signature',
          geometryIds: ['b1-g0'],
          ink: [{ geometryId: 'b1-g0', materialId: 'b1-ink', filterIds: ['b1-grain-0'] }],
          materialIds: ['b1-ink'],
          filterIds: ['b1-grain-0'],
          blockTransform: { xPt: 40, yPt: 100, scale: 1, rotationDeg: -4 },
          inkBounds: { x: 80, y: 116, width: 4, height: 4 },
          strokeWidth: 1.2,
          inkStyle: { ...inkStyle, penId: 'calligraphy', nibType: 'calligraphy' },
          zIndex: 10,
          writeDir: 'ltr',
        },
      ],
      inkStyle,
      overlays: [],
      defs: {
        filters: [{ id: 'b1-grain-0', type: 'grain', params: { amount: 0.7 } }],
      },
    }
    const svg = SvgRenderer.render(ctx, scene).markup
    expect(svg).toContain('id="inkEffects-signature-1"')
    expect(svg).not.toContain('id="inkEffects-text-1"')
    expect(svg).toMatch(
      /id="ink-signature-1"[^>]*filter="url\(#inkEffects-signature-1\)"/,
    )
    expect(svg).toMatch(/id="ink-text-1"[^>]*>/)
    expect(svg).not.toMatch(/id="ink-text-1"[^>]*filter=/)
    // Must not dump every layer into one shared filter applied to all groups
    expect(svg).not.toContain('id="inkEffects"')
    expect(svg).toContain('#111111')
    expect(svg).toContain('#334455')
  })
})

describe('assistant provider', () => {
  it('returns local suggestions', async () => {
    const assistant = new RuleBasedAssistant()
    const result = await assistant.suggest({ document: createDefaultDocument() })
    expect(result.suggestions.length).toBeGreaterThan(0)
  })
})

describe('pen presets', () => {
  it('loads eight pens', () => {
    expect(getPenPreset('pencil').label).toBe('Pencil')
    expect(getPenPreset('fountain').effects.some((e) => e.type === 'pooling')).toBe(true)
  })
})
