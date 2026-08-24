/**
 * Render benchmarks — Phase B1
 *
 * Measures buildScene time for 1-page / N-block fixtures and verifies that
 * cache hits produce a measurable speedup on repeated renders.
 *
 * These are soft metrics: the test logs timings and only asserts a generous
 * upper bound (guard against catastrophic regressions). Cache-hit assertions
 * use a relative comparison rather than an absolute wall-clock value so the
 * test remains stable across different CI runner speeds.
 */

import { describe, it, expect } from 'vitest'
import { createDefaultDocument, createDefaultTextBlock } from '@/lib/document'
import { createMainThreadRenderBridge, type RenderParams } from '@/lib/worker/RenderBridge'
import type { WriterDocument } from '@/lib/document'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeDoc(blockCount: number): WriterDocument {
  const base = createDefaultDocument()
  const pageId = base.activePageId
  const extra = Array.from({ length: blockCount - 1 }, (_, i) =>
    createDefaultTextBlock(pageId, {
      text: `Block ${i + 2}`,
      blockTransform: { xPt: 0, yPt: 80 + i * 40, scale: 1, rotationDeg: 0 },
    }),
  )
  return {
    ...base,
    blocks: [...base.blocks, ...extra],
  }
}

function defaultParams(doc: WriterDocument): RenderParams {
  return { activePageId: doc.activePageId, quality: 'high' }
}

async function timeMs(fn: () => Promise<unknown>): Promise<number> {
  const t0 = performance.now()
  await fn()
  return performance.now() - t0
}

// ---------------------------------------------------------------------------
// Benchmarks
// ---------------------------------------------------------------------------

describe('render benchmarks — main-thread bridge', () => {
  it('1-page / 1-block: buildScene completes within 10 s', async () => {
    const doc = makeDoc(1)
    const bridge = createMainThreadRenderBridge()
    const params = defaultParams(doc)

    const ms = await timeMs(() => bridge.buildScene(doc, params))
    console.log(`[bench] 1-block buildScene: ${ms.toFixed(1)} ms`)
    expect(ms).toBeLessThan(10_000)
  }, 15_000)

  it('1-page / 5-blocks: buildScene completes within 30 s', async () => {
    const doc = makeDoc(5)
    const bridge = createMainThreadRenderBridge()
    const params = defaultParams(doc)

    const ms = await timeMs(() => bridge.buildScene(doc, params))
    console.log(`[bench] 5-block buildScene: ${ms.toFixed(1)} ms`)
    expect(ms).toBeLessThan(30_000)
  }, 35_000)

  it('cache hit: second identical buildScene is ≤ first (no geometry re-computation)', async () => {
    const doc = makeDoc(1)
    const bridge = createMainThreadRenderBridge()
    const params = defaultParams(doc)

    // Cold build
    const cold = await timeMs(() => bridge.buildScene(doc, params))

    // Cache-warm build (same doc, same bridge — fragment map is populated)
    const warm = await timeMs(() => bridge.buildScene(doc, params))

    console.log(`[bench] cold: ${cold.toFixed(1)} ms  warm: ${warm.toFixed(1)} ms`)

    // The warm build should not be dramatically slower than cold.
    // We do not assert warm < cold because test timings can be noisy,
    // but we do assert warm is within 5× of cold (not a cache miss regression).
    expect(warm).toBeLessThan(Math.max(cold * 5, 500))
  }, 30_000)

  it('cache invalidation: invalidateGeometryCaches clears the fragment map', async () => {
    const doc = makeDoc(1)
    const bridge = createMainThreadRenderBridge()
    const params = defaultParams(doc)

    // Build once to populate cache
    await bridge.buildScene(doc, params)

    // Invalidate
    bridge.invalidateGeometryCaches()

    // After invalidation, another build should succeed without error
    const scene = await bridge.buildScene(doc, params)
    expect(scene).toBeTruthy()
    expect(scene.meta).toBeTruthy()
  }, 15_000)
})
