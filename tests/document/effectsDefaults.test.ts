import { describe, expect, it, beforeEach } from 'vitest'
import { createDefaultDocument, type WriterDocument } from '@/lib/document'
import { useEditorStore } from '@/hooks/useEditorStore'

function docWithEffects(): WriterDocument {
  const doc = createDefaultDocument()
  const block = {
    ...doc.blocks[0]!,
    effects: [
      { id: 'fx-bleed', type: 'bleed' as const, amount: 0.6, enabled: true },
      { id: 'fx-feather', type: 'feather' as const, amount: 0.4, enabled: true },
    ],
  }
  return {
    ...doc,
    blocks: [block],
    activeBlockId: block.id,
    effects: block.effects,
  }
}

describe('F-01 store create paths — no effects by default', () => {
  beforeEach(() => {
    const doc = docWithEffects()
    useEditorStore.setState({
      document: doc,
      past: [],
      future: [],
      selectedBlock: true,
      selectedBlockIds: [doc.activeBlockId],
    })
  })

  it('addBlock does not copy active block effects', () => {
    const before = useEditorStore.getState().document
    expect(before.blocks[0]!.effects).toHaveLength(2)
    useEditorStore.getState().addBlock()
    const { document: next } = useEditorStore.getState()
    const added = next.blocks[next.blocks.length - 1]!
    expect(added.type).toBe('text')
    expect(added.effects).toEqual([])
    expect(next.blocks[0]!.effects).toHaveLength(2)
  })

  it('addSignatureBlock / addDateBlock / addWriterBlock start with empty effects', () => {
    useEditorStore.getState().addSignatureBlock('توقيع', 'simple', { mode: 'text' })
    useEditorStore.getState().addSignatureBlock('', 'simple', { mode: 'image' })
    useEditorStore.getState().addDateBlock()
    useEditorStore.getState().addWriterBlock('كاتب')
    const types = useEditorStore.getState().document.blocks.map((b) => ({
      type: b.type,
      effects: b.effects,
      motion: b.writingMotion,
      slot: b.templateSlot,
    }))
    const sigs = types.filter((t) => t.type === 'signature')
    const dates = types.filter((t) => t.type === 'date')
    const writers = types.filter((t) => t.type === 'writer')
    expect(sigs.every((s) => s.effects.length === 0)).toBe(true)
    expect(dates.every((d) => d.effects.length === 0)).toBe(true)
    expect(writers.every((w) => w.effects.length === 0)).toBe(true)
    expect(dates.every((d) => d.motion.preset === 'none' && !d.motion.enabled)).toBe(true)
    expect(writers.every((w) => w.motion.preset === 'none' && !w.motion.enabled)).toBe(true)
    expect(sigs.some((s) => s.slot === 'signature-image')).toBe(true)
  })

  it('addBlock does not inherit selection style or motion', () => {
    useEditorStore.getState().setPenId('marker')
    useEditorStore.getState().setWritingMotionPreset('messy')
    useEditorStore.getState().addBlock()
    const { document: next } = useEditorStore.getState()
    const added = next.blocks[next.blocks.length - 1]!
    expect(added.effects).toEqual([])
    expect(added.writingMotion.preset).toBe('none')
    expect(added.writingMotion.enabled).toBe(false)
    expect(added.style.penId).toBe(next.book.defaults.penId)
  })

  it('setPenId does not auto-append pen effects; applyPenEffects does', () => {
    useEditorStore.getState().setPenId('fountain')
    const afterPen = useEditorStore.getState().document.blocks[0]!
    expect(afterPen.style.penId).toBe('fountain')
    expect(afterPen.effects).toHaveLength(2)
    useEditorStore.getState().applyPenEffects()
    const afterApply = useEditorStore.getState().document.blocks[0]!
    expect(afterApply.effects.length).toBeGreaterThan(0)
    expect(afterApply.effects.map((e) => e.type)).not.toEqual(['bleed', 'feather'])
  })
})
