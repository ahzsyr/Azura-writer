import { describe, expect, it } from 'vitest'
import {
  classifyCodePoint,
  classifyGlyphGeometries,
  inkMaterialIdForRole,
  roleFromCluster,
} from '@/lib/typography/GlyphClassification'
import {
  cloneStyle,
  createDefaultArabicMarks,
  createDefaultDocument,
  createTextBlockStyle,
  normalizeArabicMarks,
  parseWriterFile,
  serializeWriterFile,
  toWriterFile,
} from '@/lib/document'
import { runEffectGraph, type InkGeometrySet } from '@/lib/effects/EffectGraph'
import { createCacheHub } from '@/lib/cache'
import { createDiagnosticsService } from '@/lib/diagnostics/DiagnosticsService'
import { SVG_CAPABILITIES } from '@/lib/rendering/Renderer'
import { identityAffine } from '@/types/SceneGraph'
import type { GlyphGeometry } from '@/types/SceneGraph'
import type { RenderContext } from '@/lib/rendering/RenderContext'
import { color, opacity, pt } from '@/lib/units'
import { createRngFactory } from '@/lib/random/RNG'

const FATHA = 0x064e
const DAMMA = 0x064f
const KASRA = 0x0650
const SHADDA = 0x0651
const SUKUN = 0x0652
const ALEF = 0x0627
const BA = 0x0628

function glyph(
  id: string,
  cluster: number,
  role?: GlyphGeometry['role'],
): GlyphGeometry {
  return {
    id,
    kind: 'glyph',
    path: 'M0 0 L8 0 L8 8 Z',
    transform: identityAffine(),
    bounds: { x: pt(0), y: pt(0), width: pt(8), height: pt(8) },
    glyphId: 1,
    cluster,
    role,
  }
}

describe('GlyphClassification', () => {
  it('classifies Arabic combining marks as diacritic', () => {
    expect(classifyCodePoint(FATHA)).toBe('diacritic')
    expect(classifyCodePoint(DAMMA)).toBe('diacritic')
    expect(classifyCodePoint(KASRA)).toBe('diacritic')
    expect(classifyCodePoint(SHADDA)).toBe('diacritic')
    expect(classifyCodePoint(SUKUN)).toBe('diacritic')
    expect(classifyCodePoint(0x0670)).toBe('diacritic')
  })

  it('classifies Arabic letters as letter', () => {
    expect(classifyCodePoint(ALEF)).toBe('letter')
    expect(classifyCodePoint(BA)).toBe('letter')
  })

  it('resolves role from cluster Unicode, not glyph list order', () => {
    // Logical: ب + َ (ba + fatha). Cluster 0 = ba, cluster 1 = fatha.
    // (HarfBuzz must use MONOTONE_CHARACTERS so marks keep cluster 1.)
    const paragraph = String.fromCodePoint(BA, FATHA)
    expect(roleFromCluster(paragraph, 0)).toBe('letter')
    expect(roleFromCluster(paragraph, 1)).toBe('diacritic')

    // Glyph list reordered (mark before base visually) — clusters still correct.
    const reordered = [
      glyph('g0', 1),
      glyph('g1', 0),
    ]
    const classified = classifyGlyphGeometries(reordered, [paragraph])
    expect(classified[0]!.role).toBe('diacritic')
    expect(classified[1]!.role).toBe('letter')
  })

  it('treats default grapheme-merged clusters as letter (why MONOTONE_CHARACTERS is required)', () => {
    // Level-0 HarfBuzz assigns both base and mark glyphs cluster 0.
    const paragraph = String.fromCodePoint(BA, FATHA)
    expect(roleFromCluster(paragraph, 0)).toBe('letter')
    const merged = [glyph('base', 0), glyph('mark', 0)]
    const classified = classifyGlyphGeometries(merged, [paragraph])
    expect(classified.every((g) => g.role === 'letter')).toBe(true)
  })

  it('binds diacritic role to diacriticInk when enabled', () => {
    expect(inkMaterialIdForRole('diacritic', true)).toBe('diacriticInk')
    expect(inkMaterialIdForRole('letter', true)).toBe('primaryInk')
    expect(inkMaterialIdForRole('diacritic', false)).toBe('primaryInk')
    expect(inkMaterialIdForRole('punctuation', true)).toBe('primaryInk')
  })
})

describe('arabicMarks style', () => {
  it('cloneStyle deep-clones arabicMarks', () => {
    const style = createTextBlockStyle({
      arabicMarks: { enabled: true, color: color('#b23a48'), opacity: 0.8, inheritEffects: false },
    })
    const cloned = cloneStyle(style)
    expect(cloned.arabicMarks).toEqual(style.arabicMarks)
    expect(cloned.arabicMarks).not.toBe(style.arabicMarks)
    cloned.arabicMarks.enabled = false
    expect(style.arabicMarks.enabled).toBe(true)
  })

  it('round-trips arabicMarks through .wrdoc', () => {
    const doc = createDefaultDocument()
    doc.layout.arabicMarks = createDefaultArabicMarks({
      enabled: true,
      color: color('#c45c26'),
      opacity: 0.9,
      inheritEffects: true,
    })
    doc.blocks[0]!.style.arabicMarks = normalizeArabicMarks(doc.layout.arabicMarks)
    const again = parseWriterFile(serializeWriterFile(toWriterFile(doc)))
    expect(again.document.layout.arabicMarks.enabled).toBe(true)
    expect(again.document.layout.arabicMarks.color).toBe('#c45c26')
    expect(again.document.layout.arabicMarks.opacity).toBe(0.9)
    expect(again.document.blocks[0]!.style.arabicMarks.enabled).toBe(true)
  })

  it('migrates missing arabicMarks to defaults', () => {
    const doc = createDefaultDocument()
    const raw = JSON.parse(serializeWriterFile(toWriterFile(doc))) as {
      version: number
      kind: string
      document: Record<string, unknown>
    }
    delete (raw.document.layout as Record<string, unknown>).arabicMarks
    for (const b of raw.document.blocks as Array<{ style: Record<string, unknown> }>) {
      delete b.style.arabicMarks
    }
    const again = parseWriterFile(JSON.stringify(raw))
    expect(again.document.layout.arabicMarks.enabled).toBe(false)
    expect(again.document.layout.arabicMarks.inheritEffects).toBe(true)
    expect(again.document.blocks[0]!.style.arabicMarks.enabled).toBe(false)
  })
})

describe('dual ink materials + inheritEffects', () => {
  function makeCtx(doc = createDefaultDocument()): RenderContext {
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

  it('keeps distinct colors and shares grain when inheritEffects is on', () => {
    const letterMat = {
      id: 'primaryInk',
      color: color('#1a3a6b'),
      opacity: opacity(1),
      grain: 0.1,
      gloss: 0.2,
      bleed: 0.1,
      softEdge: 0.1,
    }
    const diaMat = {
      id: 'diacriticInk',
      color: color('#b23a48'),
      opacity: opacity(1),
      grain: 0.1,
      gloss: 0.2,
      bleed: 0.1,
      softEdge: 0.1,
    }
    const input: InkGeometrySet = {
      geometries: [
        { ...glyph('g0', 0, 'letter') },
        { ...glyph('g1', 1, 'diacritic') },
      ],
      materials: {
        primaryInk: { ...letterMat },
        diacriticInk: { ...diaMat },
      },
      ink: [
        { geometryId: 'g0', materialId: 'primaryInk' },
        { geometryId: 'g1', materialId: 'diacriticInk' },
      ],
      filters: [],
    }
    const out = runEffectGraph(makeCtx(), input, [{ type: 'grain', amount: 0.5 }], {}, {
      type: 'ballpoint',
      angleDeg: 0,
      minWidthPt: 0.5,
      maxWidthPt: 1.5,
    })
    expect(out.materials.primaryInk!.color).toBe('#1a3a6b')
    expect(out.materials.diacriticInk!.color).toBe('#b23a48')
    expect(out.materials.primaryInk!.grain).toBeGreaterThan(letterMat.grain)
    expect(out.materials.diacriticInk!.grain).toBe(out.materials.primaryInk!.grain)
  })
})
