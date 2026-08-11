import { describe, expect, it } from 'vitest'
import {
  createSignatureBlock,
  isImageSignature,
  signatureImageSize,
} from '@/lib/document'
import { SvgRenderer } from '@/lib/rendering/SvgRenderer'
import type { DocumentScene } from '@/types/SceneGraph'
import { createCacheHub } from '@/lib/cache'
import { createDiagnosticsService } from '@/lib/diagnostics/DiagnosticsService'
import type { RenderContext } from '@/lib/rendering/RenderContext'
import { createDefaultDocument } from '@/lib/document'
import { color, opacity, pt } from '@/lib/units'

function stubCtx(): RenderContext {
  return {
    document: createDefaultDocument(),
    cache: createCacheHub(),
    fonts: {
      get: () => undefined,
      load: async () => {
        throw new Error('unused')
      },
      loadCustom: async () => {
        throw new Error('unused')
      },
      list: () => [],
    },
    diagnostics: createDiagnosticsService(),
    rng: () => 0.5,
  } as unknown as RenderContext
}

describe('image signature render', () => {
  it('detects image mode and sizes by aspect', () => {
    const sig = {
      ...createSignatureBlock('page-1'),
      imageUrl: 'data:image/png;base64,xx',
      imageNaturalWidth: 200,
      imageNaturalHeight: 100,
      imageWidthPt: 160,
    }
    expect(isImageSignature(sig)).toBe(true)
    expect(signatureImageSize(sig)).toEqual({ widthPt: 160, heightPt: 80 })
    expect(isImageSignature(createSignatureBlock('page-1'))).toBe(false)
  })

  it('emits SVG <image> for photo signatures', () => {
    const href = 'data:image/png;base64,iVBORw0KGgo='
    const scene: DocumentScene = {
      meta: {
        widthPt: pt(200),
        heightPt: pt(200),
        seed: 1,
        margins: { top: pt(36), right: pt(36), bottom: pt(36), left: pt(36) },
        rotationDeg: 0,
        opacity: opacity(1),
        blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 },
        inkBounds: { x: 0, y: 0, width: 120, height: 60 },
      },
      paper: { baseColor: color('#fff') },
      geometries: {},
      materials: {},
      ink: [],
      inkGroups: [
        {
          blockId: 'sig-1',
          blockType: 'signature',
          geometryIds: [],
          ink: [],
          materialIds: [],
          filterIds: [],
          blockTransform: { xPt: 40, yPt: 100, scale: 1, rotationDeg: -4 },
          inkBounds: { x: 0, y: 0, width: 120, height: 60 },
          strokeWidth: 1,
          inkStyle: {
            penId: 'fountain',
            nibType: 'round',
            strokeWidth: 1,
            angleDeg: 0,
            gloss: 0,
            grain: 0,
            bleed: 0,
            softEdge: 0,
          },
          zIndex: 10,
          writeDir: 'ltr',
          image: {
            href,
            width: 120,
            height: 60,
            opacity: 1,
            mime: 'image/png',
          },
        },
      ],
      inkStyle: {
        penId: 'fountain',
        nibType: 'round',
        strokeWidth: 1,
        angleDeg: 0,
        gloss: 0,
        grain: 0,
        bleed: 0,
        softEdge: 0,
      },
      overlays: [],
      defs: { filters: [] },
    }
    const out = SvgRenderer.render(stubCtx(), scene)
    expect(out.markup).toContain('<image href=')
    expect(out.markup).toContain(href)
    expect(out.markup).toContain('data-ink-image="1"')
    expect(out.markup).toContain('data-block-type="signature"')
  })

  it('applies effect filter to photo signature <image> group', () => {
    const href = 'data:image/png;base64,iVBORw0KGgo='
    const scene: DocumentScene = {
      meta: {
        widthPt: pt(200),
        heightPt: pt(200),
        seed: 1,
        margins: { top: pt(36), right: pt(36), bottom: pt(36), left: pt(36) },
        rotationDeg: 0,
        opacity: opacity(1),
        blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 },
        inkBounds: { x: 0, y: 0, width: 120, height: 60 },
      },
      paper: { baseColor: color('#fff') },
      geometries: {},
      materials: {},
      ink: [],
      inkGroups: [
        {
          blockId: 'sig-1',
          blockType: 'signature',
          geometryIds: [],
          ink: [],
          materialIds: [],
          filterIds: ['b0-grain-0'],
          blockTransform: { xPt: 40, yPt: 100, scale: 1, rotationDeg: 0 },
          inkBounds: { x: 0, y: 0, width: 120, height: 60 },
          strokeWidth: 1,
          inkStyle: {
            penId: 'fountain',
            nibType: 'round',
            strokeWidth: 1,
            angleDeg: 0,
            gloss: 0,
            grain: 0.5,
            bleed: 0,
            softEdge: 0,
          },
          zIndex: 10,
          writeDir: 'ltr',
          image: {
            href,
            width: 120,
            height: 60,
            opacity: 0.85,
            mime: 'image/png',
          },
        },
      ],
      inkStyle: {
        penId: 'fountain',
        nibType: 'round',
        strokeWidth: 1,
        angleDeg: 0,
        gloss: 0,
        grain: 0,
        bleed: 0,
        softEdge: 0,
      },
      overlays: [],
      defs: {
        filters: [{ id: 'b0-grain-0', type: 'grain', params: { amount: 0.6 } }],
      },
    }
    const out = SvgRenderer.render(stubCtx(), scene)
    expect(out.markup).toContain('filter="url(#inkEffects-sig-1)"')
    expect(out.markup).toContain('id="inkEffects-sig-1"')
    expect(out.markup).toContain('feTurbulence')
    expect(out.markup).toContain('data-ink-image="1"')
  })

  it('emits paths (not image) for SVG stroke signature groups', () => {
    const scene: DocumentScene = {
      meta: {
        widthPt: pt(200),
        heightPt: pt(200),
        seed: 1,
        margins: { top: pt(36), right: pt(36), bottom: pt(36), left: pt(36) },
        rotationDeg: 0,
        opacity: opacity(1),
        blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 },
        inkBounds: { x: 0, y: 0, width: 80, height: 40 },
      },
      paper: { baseColor: color('#fff') },
      geometries: {
        'b0-sigpath-0': {
          id: 'b0-sigpath-0',
          kind: 'glyph',
          path: 'M 0 0 L 40 0 L 40 20 Z',
          transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
          bounds: { x: pt(0), y: pt(0), width: pt(40), height: pt(20) },
          localBBox: { x1: 0, y1: 0, x2: 40, y2: 20 },
          glyphId: 0,
          cluster: 0,
          role: 'letter',
        },
      },
      materials: {
        'b0-letter': {
          id: 'b0-letter',
          color: color('#111'),
          opacity: opacity(1),
          grain: 0,
          gloss: 0,
          bleed: 0,
          softEdge: 0,
        },
      },
      ink: [{ geometryId: 'b0-sigpath-0', materialId: 'b0-letter' }],
      inkGroups: [
        {
          blockId: 'sig-svg',
          blockType: 'signature',
          geometryIds: ['b0-sigpath-0'],
          ink: [{ geometryId: 'b0-sigpath-0', materialId: 'b0-letter' }],
          materialIds: ['b0-letter'],
          filterIds: [],
          blockTransform: { xPt: 10, yPt: 10, scale: 1, rotationDeg: 0 },
          inkBounds: { x: 0, y: 0, width: 80, height: 40 },
          strokeWidth: 1,
          inkStyle: {
            penId: 'fountain',
            nibType: 'round',
            strokeWidth: 1,
            angleDeg: 0,
            gloss: 0,
            grain: 0,
            bleed: 0,
            softEdge: 0,
          },
          zIndex: 1,
          writeDir: 'ltr',
        },
      ],
      inkStyle: {
        penId: 'fountain',
        nibType: 'round',
        strokeWidth: 1,
        angleDeg: 0,
        gloss: 0,
        grain: 0,
        bleed: 0,
        softEdge: 0,
      },
      overlays: [],
      defs: { filters: [] },
    }
    const out = SvgRenderer.render(stubCtx(), scene)
    expect(out.markup).toContain('<path')
    expect(out.markup).not.toContain('data-ink-image="1"')
    expect(out.markup).toContain('data-block-type="signature"')
  })
})
