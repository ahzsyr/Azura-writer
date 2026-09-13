import { describe, expect, it } from 'vitest'
import {
  clampBlockFrameWidth,
  clampBlockScale,
  clampBlockTransform,
  createDefaultDocument,
  defaultBlockFrameWidth,
  lineOriginX,
  MIN_BLOCK_FRAME_WIDTH_PT,
  reorderPages,
  resolveWrapContentWidth,
} from '@/lib/document'

describe('block frame transform (v0.2)', () => {
  it('clamps width to minimum', () => {
    expect(clampBlockFrameWidth(10)).toBe(MIN_BLOCK_FRAME_WIDTH_PT)
    expect(clampBlockFrameWidth(240)).toBe(240)
  })

  it('clamps scale to 0.25–4', () => {
    expect(clampBlockScale(0.1)).toBe(0.25)
    expect(clampBlockScale(8)).toBe(4)
    expect(clampBlockScale(1.5)).toBe(1.5)
  })

  it('seeds default document with frame width', () => {
    const doc = createDefaultDocument()
    const w = doc.blocks[0]!.blockTransform.width
    expect(w).toBeTypeOf('number')
    expect(w!).toBeGreaterThanOrEqual(MIN_BLOCK_FRAME_WIDTH_PT)
    expect(doc.blocks[0]!.blockTransform.xPt).toBe(doc.layout.margins.left)
  })

  it('resolveWrapContentWidth uses frame width when set', () => {
    const doc = createDefaultDocument()
    const withFrame = {
      ...doc,
      blockTransform: { ...doc.blockTransform, width: 200 },
    }
    const w = resolveWrapContentWidth(withFrame)
    expect(w).toBeLessThanOrEqual(200)
    expect(w).toBeGreaterThan(0)
  })

  it('resolveWrapContentWidth falls back to page content when width missing', () => {
    const doc = createDefaultDocument()
    const legacy = {
      ...doc,
      blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 },
    }
    const expected = defaultBlockFrameWidth({
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      margins: doc.layout.margins,
    })
    expect(resolveWrapContentWidth(legacy)).toBe(expected)
  })

  it('lineOriginX honors start/center/end for RTL', () => {
    const base = {
      direction: 'rtl' as const,
      marginLeft: 0,
      contentWidth: 200,
      runWidth: 100,
    }
    expect(lineOriginX({ ...base, alignment: 'start' })).toBe(100) // right
    expect(lineOriginX({ ...base, alignment: 'end' })).toBe(0) // left
    expect(lineOriginX({ ...base, alignment: 'center' })).toBe(50)
  })

  it('lineOriginX honors start for LTR', () => {
    expect(
      lineOriginX({
        alignment: 'start',
        direction: 'ltr',
        marginLeft: 10,
        contentWidth: 200,
        runWidth: 50,
      }),
    ).toBe(10)
  })

  it('clampBlockTransform normalizes width/height/scale', () => {
    const t = clampBlockTransform({
      xPt: 0,
      yPt: 0,
      scale: 10,
      rotationDeg: 12,
      width: 5,
      height: 2,
    })
    expect(t.scale).toBe(4)
    expect(t.width).toBe(MIN_BLOCK_FRAME_WIDTH_PT)
    expect(t.height).toBe(16)
  })

  it('reorders pages and renumbers them', () => {
    const doc = createDefaultDocument()
    const page2 = { ...doc.pages[0]!, id: 'page-2', name: 'Page 2', pageNumber: 2 }
    const reordered = reorderPages(
      { ...doc, pages: [doc.pages[0]!, page2] },
      ['page-2', doc.pages[0]!.id],
    )
    expect(reordered.pages.map((p) => p.id)).toEqual(['page-2', doc.pages[0]!.id])
    expect(reordered.pages.map((p) => p.pageNumber)).toEqual([1, 2])
  })
})
