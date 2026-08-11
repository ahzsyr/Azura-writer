import { describe, expect, it, vi, beforeEach } from 'vitest'
import {
  createDefaultDocument,
  createDefaultTextBlock,
  reorderBlocksDocumentOrder,
  reorderBlocksOnPage,
  type WriterDocument,
} from '@/lib/document'
import { handleEditorShortcut } from '@/hooks/useKeyboardShortcuts'
import { useEditorStore } from '@/hooks/useEditorStore'

function withTwoBlocks(): WriterDocument {
  const doc = createDefaultDocument()
  const b2 = createDefaultTextBlock(doc.activePageId, { text: 'Second' })
  const b1 = { ...doc.blocks[0]!, zIndex: 1 }
  const second = { ...b2, zIndex: 2 }
  return {
    ...doc,
    blocks: [b1, second],
    activeBlockId: b1.id,
  }
}

describe('phase2 store transform commit', () => {
  beforeEach(() => {
    const doc = withTwoBlocks()
    useEditorStore.setState({
      document: doc,
      past: [],
      future: [],
      transformBaseline: null,
      selectedBlock: true,
      selectedBlockIds: doc.blocks.map((b) => b.id),
    })
  })

  it('one undo restores pre-drag transform', () => {
    const s = useEditorStore.getState()
    const id = s.document.activeBlockId
    const beforeX = s.document.blocks.find((b) => b.id === id)!.blockTransform.xPt
    s.beginBlockTransform()
    s.applyTransformDeltaToSelection({ dx: 40, dy: 0 })
    s.commitBlockTransform()
    const afterX = useEditorStore.getState().document.blocks.find((b) => b.id === id)!
      .blockTransform.xPt
    expect(afterX).toBe(beforeX + 40)
    useEditorStore.getState().undo()
    const undoneX = useEditorStore.getState().document.blocks.find((b) => b.id === id)!
      .blockTransform.xPt
    expect(undoneX).toBe(beforeX)
  })

  it('multi-select move updates unlocked only', () => {
    const doc = withTwoBlocks()
    const [a, b] = doc.blocks
    useEditorStore.setState({
      document: {
        ...doc,
        blocks: [
          { ...a!, locked: false },
          { ...b!, locked: true },
        ],
      },
      selectedBlockIds: [a!.id, b!.id],
      transformBaseline: null,
      past: [],
    })
    const ax = a!.blockTransform.xPt
    const bx = b!.blockTransform.xPt
    useEditorStore.getState().beginBlockTransform()
    useEditorStore.getState().applyTransformDeltaToSelection({ dx: 12, dy: 0 })
    useEditorStore.getState().commitBlockTransform()
    const next = useEditorStore.getState().document.blocks
    expect(next.find((x) => x.id === a!.id)!.blockTransform.xPt).toBe(ax + 12)
    expect(next.find((x) => x.id === b!.id)!.blockTransform.xPt).toBe(bx)
  })
})

describe('reorderBlocksOnPage', () => {
  it('writes contiguous zIndex with front-first order', () => {
    const doc = withTwoBlocks()
    const [a, b] = doc.blocks
    const next = reorderBlocksOnPage(doc, doc.activePageId, [b!.id, a!.id])
    expect(next.blocks.find((x) => x.id === b!.id)!.zIndex).toBe(2)
    expect(next.blocks.find((x) => x.id === a!.id)!.zIndex).toBe(1)
  })

  it('no-ops when id set mismatches', () => {
    const doc = withTwoBlocks()
    const same = reorderBlocksOnPage(doc, doc.activePageId, ['missing'])
    expect(same).toBe(doc)
  })
})

describe('reorderBlocksDocumentOrder', () => {
  it('reorders page blocks in document/write order', () => {
    const doc = withTwoBlocks()
    const [a, b] = doc.blocks
    const next = reorderBlocksDocumentOrder(doc, doc.activePageId, [b!.id, a!.id])
    expect(next.blocks.map((x) => x.id)).toEqual([b!.id, a!.id])
    expect(next.writingOrder).toBe('custom')
  })

  it('no-ops when already ordered', () => {
    const doc = withTwoBlocks()
    const [a, b] = doc.blocks
    const same = reorderBlocksDocumentOrder(doc, doc.activePageId, [a!.id, b!.id])
    expect(same).toBe(doc)
  })

  it('no-ops when id set mismatches', () => {
    const doc = withTwoBlocks()
    const same = reorderBlocksDocumentOrder(doc, doc.activePageId, ['missing'])
    expect(same).toBe(doc)
  })
})

describe('handleEditorShortcut', () => {
  it('ignores shortcuts while typing in inputs', () => {
    const undo = vi.fn()
    const handled = handleEditorShortcut(
      {
        key: 'z',
        metaKey: true,
        ctrlKey: false,
        shiftKey: false,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent,
      {
        isTyping: true,
        getState: () =>
          ({
            undo,
            canvasFocused: true,
            showShortcutsHelp: false,
          }) as unknown as ReturnType<typeof useEditorStore.getState>,
      },
    )
    expect(handled).toBe(false)
    expect(undo).not.toHaveBeenCalled()
  })

  it('handles undo when not typing', () => {
    const undo = vi.fn()
    const preventDefault = vi.fn()
    const handled = handleEditorShortcut(
      {
        key: 'z',
        metaKey: true,
        ctrlKey: false,
        shiftKey: false,
        preventDefault,
      } as unknown as KeyboardEvent,
      {
        isTyping: false,
        getState: () =>
          ({
            undo,
            canvasFocused: true,
            showShortcutsHelp: false,
          }) as unknown as ReturnType<typeof useEditorStore.getState>,
      },
    )
    expect(handled).toBe(true)
    expect(preventDefault).toHaveBeenCalled()
    expect(undo).toHaveBeenCalled()
  })
})
