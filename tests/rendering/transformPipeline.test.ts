import { describe, expect, it } from 'vitest'
import { createDefaultDocument } from '@/lib/document'
import { createMainThreadRenderBridge, type RenderParams } from '@/lib/worker/RenderBridge'
import { groupTransform } from '@/lib/rendering/SvgRenderer'

describe('transform pipeline', () => {
  it('bakes block transform into SVG ink group markup', async () => {
    const doc = createDefaultDocument()
    doc.blockTransform = { xPt: 50, yPt: 100, scale: 0.5, rotationDeg: -2 }
    doc.blocks[0]!.blockTransform = { ...doc.blockTransform }

    const bridge = createMainThreadRenderBridge()
    const params: RenderParams = { activePageId: doc.activePageId, quality: 'high' }
    const scene = await bridge.buildScene(doc, params)
    const out = await bridge.render(scene, doc)

    const grp = scene.inkGroups?.[0]
    expect(grp).toBeTruthy()
    expect(grp!.blockTransform.scale).toBe(0.5)

    const expected = groupTransform(grp!.blockTransform, grp!.inkBounds)
    expect(out.markup).toContain(`transform="${expected}"`)
    expect(out.markup).toContain('data-block-id="block-1"')
  })

  it('returns different SVG when transform changes (render cache)', async () => {
    const bridge = createMainThreadRenderBridge()
    const doc1 = createDefaultDocument()
    doc1.blockTransform = { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 }
    doc1.blocks[0]!.blockTransform = { ...doc1.blockTransform }

    const doc2 = createDefaultDocument()
    doc2.blockTransform = { xPt: 40, yPt: 80, scale: 0.5, rotationDeg: -2 }
    doc2.blocks[0]!.blockTransform = { ...doc2.blockTransform }

    const p1: RenderParams = { activePageId: doc1.activePageId, quality: 'high' }
    const p2: RenderParams = { activePageId: doc2.activePageId, quality: 'high' }
    const scene1 = await bridge.buildScene(doc1, p1)
    const out1 = await bridge.render(scene1, doc1)
    const scene2 = await bridge.buildScene(doc2, p2)
    const out2 = await bridge.render(scene2, doc2)

    expect(out1.markup).not.toBe(out2.markup)
  })
})
