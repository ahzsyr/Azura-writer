import { describe, expect, it } from 'vitest'
import { createRngFactory } from '@/lib/random/RNG'
import { pt, mm, mmToPt, opacity, color } from '@/lib/units'
import { createDefaultDocument, toWriterFile, parseWriterFile, serializeWriterFile } from '@/lib/document'
import { runEffectGraph, type InkGeometrySet } from '@/lib/effects/EffectGraph'
import { createCacheHub } from '@/lib/cache'
import { createDiagnosticsService } from '@/lib/diagnostics/DiagnosticsService'
import { SVG_CAPABILITIES } from '@/lib/rendering/Renderer'
import { identityAffine } from '@/types/SceneGraph'
import type { RenderContext } from '@/lib/rendering/RenderContext'
import { SvgRenderer } from '@/lib/rendering/SvgRenderer'
import type { DocumentScene } from '@/types/SceneGraph'
import { getPenPreset } from '@/lib/pens/registry'

describe('units', () => {
  it('converts mm to pt', () => {
    expect(Number(mmToPt(mm(25.4))).toFixed(2)).toBe('72.00')
  })
  it('clamps opacity', () => {
    expect(opacity(2)).toBe(1)
    expect(opacity(-1)).toBe(0)
  })
})

describe('RNG seed stability', () => {
  it('same seed yields identical streams', () => {
    const a = createRngFactory(42)
    const b = createRngFactory(42)
    const seqA = [a.glyph(0, 0, 0).next(), a.glyph(0, 0, 1).next(), a.paragraph(1).next()]
    const seqB = [b.glyph(0, 0, 0).next(), b.glyph(0, 0, 1).next(), b.paragraph(1).next()]
    expect(seqA).toEqual(seqB)
  })

  it('paragraph streams are independent', () => {
    const rng = createRngFactory(7)
    const p0 = rng.paragraph(0).next()
    const p1 = rng.paragraph(1).next()
    expect(p0).not.toEqual(p1)
  })
})

describe('.wrdoc format', () => {
  it('round-trips versioned document', () => {
    const file = toWriterFile(createDefaultDocument())
    const again = parseWriterFile(serializeWriterFile(file))
    expect(again.version).toBe(2)
    expect(again.document.fontId).toBe('amiri')
  })
})

describe('immutable effect graph', () => {
  it('does not mutate input geometry', () => {
    const doc = createDefaultDocument()
    const ctx = {
      document: doc,
      fonts: {} as RenderContext['fonts'],
      rng: createRngFactory(doc.layout.seed),
      cache: createCacheHub(),
      dpi: 72,
      pageUnit: 'pt' as const,
      rendererCapabilities: SVG_CAPABILITIES,
      settings: { showDiagnostics: false, quality: 'high' as const },
      diagnostics: createDiagnosticsService(),
    }
    const input: InkGeometrySet = {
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
          opacity: opacity(1),
          grain: 0,
          gloss: 0,
          bleed: 0,
          softEdge: 0,
        },
      },
      ink: [{ geometryId: 'g0', materialId: 'ink' }],
      filters: [],
    }
    const before = JSON.stringify(input)
    const pen = getPenPreset('fountain')
    runEffectGraph(ctx, input, pen.effects)
    expect(JSON.stringify(input)).toBe(before)
  })
})

describe('SVG snapshot', () => {
  it('renders deterministic markup for fixed scene', () => {
    const doc = createDefaultDocument()
    const ctx = {
      document: doc,
      fonts: {} as RenderContext['fonts'],
      rng: createRngFactory(1),
      cache: createCacheHub(),
      dpi: 72,
      pageUnit: 'pt' as const,
      rendererCapabilities: SVG_CAPABILITIES,
      settings: { showDiagnostics: false, quality: 'high' as const },
      diagnostics: createDiagnosticsService(),
    }
    const scene: DocumentScene = {
      meta: {
        widthPt: pt(200),
        heightPt: pt(200),
        seed: 1,
        margins: { top: pt(10), right: pt(10), bottom: pt(10), left: pt(10) },
        rotationDeg: 0,
        opacity: opacity(1),
        blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 },
        inkBounds: { x: 40, y: 70, width: 10, height: 10 },
      },
      paper: {
        baseColor: color('#ffffff'),
        pattern: 'none',
        noise: 0,
        shadow: 0,
      },
      geometries: {
        g0: {
          id: 'g0',
          kind: 'glyph',
          path: 'M0 0 L10 0 L10 10 Z',
          transform: { a: 1, b: 0, c: 0, d: 1, e: 40, f: 80 },
          bounds: { x: pt(40), y: pt(70), width: pt(10), height: pt(10) },
          glyphId: 1,
          cluster: 0,
        },
      },
      materials: {
        ink: {
          id: 'ink',
          color: color('#111111'),
          opacity: opacity(1),
          grain: 0,
          gloss: 0,
          bleed: 0,
          softEdge: 0,
        },
      },
      ink: [{ geometryId: 'g0', materialId: 'ink' }],
      inkStyle: {
        penId: 'fountain',
        nibType: 'broad',
        strokeWidth: 1,
        angleDeg: 45,
        gloss: 0.2,
        grain: 0.1,
        bleed: 0.2,
        softEdge: 0.2,
      },
      overlays: [],
      defs: { filters: [] },
    }
    const a = SvgRenderer.render(ctx, scene).markup
    const b = SvgRenderer.render(ctx, scene).markup
    expect(a).toBe(b)
    expect(a).toContain('id="ink"')
    expect(a).toContain('M0 0 L10 0 L10 10 Z')
  })
})
