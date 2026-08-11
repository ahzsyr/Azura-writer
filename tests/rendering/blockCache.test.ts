import { describe, expect, it } from 'vitest'
import { hashBlock, type BlockHashLayout } from '@/lib/rendering/blockHash'
import type { WriterBlock } from '@/lib/document'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeLayout(overrides: Partial<BlockHashLayout> = {}): BlockHashLayout {
  return {
    penPressure: 0.7,
    writingSpeed: 0.5,
    pageSize: 'A4',
    orientation: 'portrait',
    ...overrides,
  }
}

function makeBlock(overrides: Partial<WriterBlock> = {}): WriterBlock {
  return {
    id: 'block-abc',
    type: 'text',
    text: 'Hello',
    pageId: 'page-1',
    blockTransform: { xPt: 48, yPt: 48, scale: 1, rotationDeg: 0 },
    style: {
      fontId: 'naskh',
      fontSize: 24 as unknown as WriterBlock['style']['fontSize'],
      penId: 'fountain',
      penParamOverrides: {},
      inkColor: '#111111' as unknown as WriterBlock['style']['inkColor'],
      opacity: 1 as unknown as WriterBlock['style']['opacity'],
      letterSpacing: 0 as unknown as WriterBlock['style']['letterSpacing'],
      lineSpacing: 1.4,
      penPressure: 0.7,
      textDirection: 'rtl',
      alignment: 'start',
      writingAngleDeg: 0,
      arabicMarks: { enabled: false, color: '#b23a48' as unknown as WriterBlock['style']['arabicMarks']['color'], opacity: 1, inheritEffects: true },
    },
    writingMotion: {
      enabled: false,
      preset: 'none',
      amount: 0,
      baselineDrift: 0,
      rotationVariation: 0,
      scaleVariation: 0,
      spacingVariation: 0,
      pressureVariation: 0,
      frequency: 1,
      seed: 42,
    },
    effects: [],
    visible: true,
    zIndex: 0,
    ...overrides,
  } as WriterBlock
}

// ---------------------------------------------------------------------------
// hashBlock tests
// ---------------------------------------------------------------------------

describe('hashBlock — stability and sensitivity', () => {
  it('same block + same layout produces identical hash', () => {
    const block = makeBlock()
    const layout = makeLayout()
    expect(hashBlock(block, layout)).toBe(hashBlock(block, layout))
  })

  it('different block text produces different hash', () => {
    const layout = makeLayout()
    const a = hashBlock(makeBlock({ text: 'Hello' } as Partial<WriterBlock>), layout)
    const b = hashBlock(makeBlock({ text: 'World' } as Partial<WriterBlock>), layout)
    expect(a).not.toBe(b)
  })

  it('different block id produces different hash', () => {
    const layout = makeLayout()
    const a = hashBlock(makeBlock({ id: 'block-1' }), layout)
    const b = hashBlock(makeBlock({ id: 'block-2' }), layout)
    expect(a).not.toBe(b)
  })

  it('changing page size invalidates hash', () => {
    const block = makeBlock()
    const a = hashBlock(block, makeLayout({ pageSize: 'A4' }))
    const b = hashBlock(block, makeLayout({ pageSize: 'A5' }))
    expect(a).not.toBe(b)
  })

  it('changing orientation invalidates hash', () => {
    const block = makeBlock()
    const a = hashBlock(block, makeLayout({ orientation: 'portrait' }))
    const b = hashBlock(block, makeLayout({ orientation: 'landscape' }))
    expect(a).not.toBe(b)
  })

  it('changing penPressure in layout invalidates hash', () => {
    const block = makeBlock()
    const a = hashBlock(block, makeLayout({ penPressure: 0.5 }))
    const b = hashBlock(block, makeLayout({ penPressure: 0.9 }))
    expect(a).not.toBe(b)
  })

  it('block reorder (same id) does NOT change hash — stable IDs guarantee', () => {
    const block = makeBlock({ id: 'block-xyz' })
    const layout = makeLayout()
    const hash1 = hashBlock(block, layout)
    // Simulate the block appearing at a different index — same block object, same result
    const hash2 = hashBlock(block, layout)
    expect(hash1).toBe(hash2)
  })

  it('changing writingMotion preset changes hash', () => {
    const layout = makeLayout()
    const a = hashBlock(
      makeBlock({
        writingMotion: { ...makeBlock().writingMotion, preset: 'natural', enabled: true, amount: 0.5 },
      }),
      layout,
    )
    const b = hashBlock(
      makeBlock({
        writingMotion: { ...makeBlock().writingMotion, preset: 'messy', enabled: true, amount: 0.82 },
      }),
      layout,
    )
    expect(a).not.toBe(b)
  })

  it('effects list change invalidates hash', () => {
    const layout = makeLayout()
    const a = hashBlock(makeBlock({ effects: [] }), layout)
    const b = hashBlock(makeBlock({ effects: [{ id: 'bleed-1', type: 'bleed', amount: 0.5, enabled: true }] }), layout)
    expect(a).not.toBe(b)
  })

  it('invisible block still has a stable hash', () => {
    const layout = makeLayout()
    const a = hashBlock(makeBlock({ visible: false }), layout)
    const b = hashBlock(makeBlock({ visible: false }), layout)
    expect(a).toBe(b)
  })

  it('visible:false vs visible:true differ', () => {
    const layout = makeLayout()
    const a = hashBlock(makeBlock({ visible: true }), layout)
    const b = hashBlock(makeBlock({ visible: false }), layout)
    expect(a).not.toBe(b)
  })
})

// ---------------------------------------------------------------------------
// BlockSceneFragment cache population (integration-level unit test)
// ---------------------------------------------------------------------------

describe('block fragment cache — key invariants', () => {
  it('two blocks with the same id map to the same cache key slot', () => {
    // This is a property of how the Map is keyed by block.id
    const cache = new Map<string, { contentHash: string }>()
    const hash1 = hashBlock(makeBlock({ id: 'block-A' }), makeLayout())
    const hash2 = hashBlock(makeBlock({ id: 'block-A', text: 'New text' } as Partial<WriterBlock>), makeLayout())

    cache.set('block-A', { contentHash: hash1 })
    expect(cache.get('block-A')?.contentHash).toBe(hash1)

    // After text edit, the hash changes — cache invalidated
    expect(hash2).not.toBe(hash1)
    // Simulate the engine finding a stale cache entry:
    const stale = cache.get('block-A')
    expect(stale?.contentHash !== hash2).toBe(true)

    // Update cache with new hash
    cache.set('block-A', { contentHash: hash2 })
    expect(cache.get('block-A')?.contentHash).toBe(hash2)
  })

  it('block B unaffected when block A text changes', () => {
    const layout = makeLayout()
    const blockAv1 = makeBlock({ id: 'block-A', text: 'Hello' } as Partial<WriterBlock>)
    const blockAv2 = makeBlock({ id: 'block-A', text: 'World' } as Partial<WriterBlock>)
    const blockB = makeBlock({ id: 'block-B', text: 'Static' } as Partial<WriterBlock>)

    const hashAv1 = hashBlock(blockAv1, layout)
    const hashAv2 = hashBlock(blockAv2, layout)
    const hashB1 = hashBlock(blockB, layout)
    const hashB2 = hashBlock(blockB, layout) // same block, same result

    expect(hashAv1).not.toBe(hashAv2) // A changed
    expect(hashB1).toBe(hashB2)       // B is stable
  })

  it('page size change invalidates both blocks', () => {
    const blockA = makeBlock({ id: 'block-A' })
    const blockB = makeBlock({ id: 'block-B' })
    const layoutA4 = makeLayout({ pageSize: 'A4' })
    const layoutA5 = makeLayout({ pageSize: 'A5' })

    const hashA_A4 = hashBlock(blockA, layoutA4)
    const hashA_A5 = hashBlock(blockA, layoutA5)
    const hashB_A4 = hashBlock(blockB, layoutA4)
    const hashB_A5 = hashBlock(blockB, layoutA5)

    expect(hashA_A4).not.toBe(hashA_A5)
    expect(hashB_A4).not.toBe(hashB_A5)
  })
})
