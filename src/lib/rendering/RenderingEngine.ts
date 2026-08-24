import type { RenderContext } from '@/lib/rendering/RenderContext'
import { effectOverridesForQuality, QUALITY_DPI } from '@/lib/rendering/qualityProfile'
import type { DocumentScene, GlyphGeometry, Geometry, Material, SceneInkGroup } from '@/types/SceneGraph'
import { hashBlock, type BlockHashLayout } from '@/lib/rendering/blockHash'
import { runTextEngine } from '@/lib/typography/TextEngine'
import { runEffectGraph, type InkGeometrySet } from '@/lib/effects/EffectGraph'
import { effectsToSteps } from '@/lib/effects/docEffects'
import { getPenPreset } from '@/lib/pens/registry'
import { runPaperEngine } from '@/lib/paper/Engine'
import { color, opacity, pt, resolvePagePt } from '@/lib/units'
import { nowMs } from '@/lib/diagnostics/DiagnosticsService'
import { hashString } from '@/lib/utils'
import {
  applyWritingMotion,
  averageMotionPressureScale,
  motionPressureScale,
} from '@/lib/motion/WritingMotionEngine'
import { createRngFactory } from '@/lib/random/RNG'
import {
  applyStyleToDocument,
  blocksOnPage,
  isImageSignature,
  normalizeArabicMarks,
  resolveBlockText,
  signatureImageSize,
  type WriterBlock,
  type WriterDocument,
  type WriterSignatureBlock,
} from '@/lib/document'
import {
  INK_BINDINGS,
  inkMaterialIdForRole,
} from '@/lib/typography/GlyphClassification'
import { containsArabic } from '@/lib/typography/HarfBuzz'
import { detectWordGroups, alignLigatureMotion } from '@/lib/typography/arabicClusters'
import { wordBoundaryPressureScale, DEFAULT_PEN_LIFT } from '@/lib/motion/pressureModel'
import { parseSvgSignaturePaths } from '@/lib/signature/svgSignaturePaths'
import {
  applyImageGroupMotion,
  buildImageSignatureFilters,
  imageGroupMotionFromConfig,
  imageOpacityFromEffects,
} from '@/lib/signature/imageSignatureEffects'

function transformPoint(
  t: { a: number; b: number; c: number; d: number; e: number; f: number },
  x: number,
  y: number,
): { x: number; y: number } {
  return {
    x: t.a * x + t.c * y + t.e,
    y: t.b * x + t.d * y + t.f,
  }
}

export function computeInkBounds(geometries: GlyphGeometry[]): {
  x: number
  y: number
  width: number
  height: number
} {
  const real = geometries.filter((g) => g.glyphId >= 0)
  if (!real.length) {
    return { x: 48, y: 48, width: 200, height: 80 }
  }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const g of real) {
    const bb = g.localBBox ?? {
      x1: 0,
      y1: -(g.bounds.height as number) * 0.8,
      x2: (g.bounds.width as number) || 12,
      y2: (g.bounds.height as number) * 0.2,
    }
    const corners = [
      transformPoint(g.transform, bb.x1, bb.y1),
      transformPoint(g.transform, bb.x2, bb.y1),
      transformPoint(g.transform, bb.x1, bb.y2),
      transformPoint(g.transform, bb.x2, bb.y2),
    ]
    for (const p of corners) {
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x)
      maxY = Math.max(maxY, p.y)
    }
  }
  const pad = 4
  return {
    x: minX - pad,
    y: minY - pad,
    width: Math.max(24, maxX - minX + pad * 2),
    height: Math.max(16, maxY - minY + pad * 2),
  }
}

function documentForBlock(doc: WriterDocument, block: WriterBlock): WriterDocument {
  const withStyle = applyStyleToDocument(doc, block.style)
  return {
    ...withStyle,
    text: resolveBlockText(block),
    blockTransform: { ...block.blockTransform },
    writingMotion: { ...block.writingMotion },
    effects: block.effects.map((e) => ({ ...e })),
    penParamOverrides: { ...block.style.penParamOverrides },
    layout: {
      ...withStyle.layout,
      seed: block.writingMotion.seed,
      randomness: block.writingMotion.amount,
    },
  }
}

async function buildBlockInk(
  ctx: RenderContext,
  block: WriterBlock,
  prefix: string,
  /** When set, skip TextEngine and use these geometries (SVG signature strokes). */
  prebuiltGeometries?: GlyphGeometry[],
): Promise<{
  geometries: GlyphGeometry[]
  materials: InkGeometrySet['materials']
  ink: InkGeometrySet['ink']
  filters: InkGeometrySet['filters']
  strokeWidth: number
  inkStyle: DocumentScene['inkStyle']
}> {
  const blockDoc = documentForBlock(ctx.document, block)
  const blockCtx: RenderContext = { ...ctx, document: blockDoc }
  const sourceGeoms =
    prebuiltGeometries ?? (await runTextEngine(blockCtx)).geometries
  const motionConfig = blockDoc.writingMotion
  const rawMotion = applyWritingMotion(
    sourceGeoms,
    motionConfig,
    createRngFactory(motionConfig.seed),
  )
  // C3: align connected Arabic letter forms within each word to prevent
  // within-word baseline drift. Only applied for Arabic text blocks.
  const motion =
    !prebuiltGeometries && containsArabic(blockDoc.text)
      ? alignLigatureMotion(
          rawMotion,
          sourceGeoms,
          detectWordGroups(sourceGeoms, blockDoc.text),
        )
      : rawMotion
  // D2: word-boundary pen-lift pressure map. Only computed for Arabic text when
  // motion is enabled; returns an empty map otherwise (no-op).
  const liftPressureMap: Map<number, number> =
    !prebuiltGeometries && containsArabic(blockDoc.text) && motionConfig.enabled
      ? wordBoundaryPressureScale(
          detectWordGroups(sourceGeoms, blockDoc.text),
          DEFAULT_PEN_LIFT,
        )
      : new Map()
  const pressureScale = averageMotionPressureScale(motionConfig, motion.length)
  const effectivePressure = Math.max(
    0,
    Math.min(1, blockDoc.layout.penPressure * pressureScale),
  )
  const pen = getPenPreset(blockDoc.penId)
  // SVG stroke signatures have no Arabic marks / diacritics.
  const marks = prebuiltGeometries
    ? normalizeArabicMarks({ enabled: false })
    : normalizeArabicMarks(
        block.style.arabicMarks ?? blockDoc.layout.arabicMarks,
      )
  const letterOpacity = (block.style.opacity ?? pen.material.opacity) as number
  const primaryInk: Material = {
    ...pen.material,
    id: INK_BINDINGS.letter,
    color: (blockDoc.layout.inkColor ?? pen.material.color) as Material['color'],
    opacity: opacity(letterOpacity),
  }
  const diacriticBase: Material | null = marks.enabled
    ? {
        ...primaryInk,
        id: INK_BINDINGS.diacritic,
        color: color(String(marks.color)),
        opacity: opacity(marks.opacity * letterOpacity),
      }
    : null
  const materials: InkGeometrySet['materials'] = {
    [primaryInk.id]: { ...primaryInk },
  }
  if (diacriticBase) {
    materials[diacriticBase.id] = { ...diacriticBase }
  }
  // Per-glyph pressure → material opacity + slight scale (less uniform ink).
  const geometriesWithPressure = motion.map((g, i) => {
    const id = `${prefix}${g.id}`
    const p = motionPressureScale(motionConfig, i)
    const s = Math.max(0.88, Math.min(1.12, p))
    return {
      ...g,
      id,
      transform: {
        ...g.transform,
        a: g.transform.a * s,
        b: g.transform.b * s,
        c: g.transform.c * s,
        d: g.transform.d * s,
      },
      bounds: {
        ...g.bounds,
        width: pt((g.bounds.width as number) * Math.abs(s)),
        height: pt((g.bounds.height as number) * Math.abs(s)),
      },
    }
  })
  const inkItems = geometriesWithPressure.map((g, i) => {
    const roleId = inkMaterialIdForRole(g.role, marks.enabled)
    if (g.role === 'diacritic' && marks.enabled) {
      return { geometryId: g.id, materialId: roleId }
    }
    const p = motionPressureScale(motionConfig, i)
    const lift = liftPressureMap.get(i) ?? 1.0
    const matId = `${prefix}ink-p${i}`
    materials[matId] = {
      ...primaryInk,
      id: matId,
      opacity: opacity(
        letterOpacity * Math.max(0.5, Math.min(1, 0.72 + 0.28 * p)) * lift,
      ),
    }
    return { geometryId: g.id, materialId: matId }
  })
  const baseInk: InkGeometrySet = {
    geometries: geometriesWithPressure,
    materials,
    ink: inkItems,
    filters: [],
  }
  const steps = blockDoc.effects?.length
    ? effectsToSteps(blockDoc.effects)
    : pen.effects
  const fxCtx: RenderContext = {
    ...blockCtx,
    document: {
      ...blockDoc,
      layout: { ...blockDoc.layout, penPressure: effectivePressure },
    },
    pressureScale,
    timeContext: motion.length > 0
      ? {
          glyphIndex: Math.floor(motion.length / 2),
          glyphTotal: motion.length,
          strokeProgress: 0.5,
        }
      : undefined,
  }
  const qualityOverrides = effectOverridesForQuality(ctx.settings.quality, steps)
  const mergedOverrides = Object.keys(qualityOverrides).length > 0
    ? { ...blockDoc.penParamOverrides, ...qualityOverrides }
    : blockDoc.penParamOverrides
  let effected = runEffectGraph(
    fxCtx,
    baseInk,
    steps,
    mergedOverrides,
    pen.nib,
  )
  if (marks.enabled && diacriticBase && !marks.inheritEffects) {
    const diacriticGeomIds = new Set(
      motion
        .filter((g) => g.role === 'diacritic')
        .map((g) => `${prefix}${g.id}`),
    )
    const diacriticMaterialIds = new Set(
      effected.ink
        .filter((item) => diacriticGeomIds.has(item.geometryId))
        .map((item) => item.materialId),
    )
    const nextMaterials = { ...effected.materials }
    for (const id of diacriticMaterialIds) {
      const m = nextMaterials[id]
      if (!m) continue
      nextMaterials[id] = {
        ...m,
        grain: diacriticBase.grain,
        gloss: diacriticBase.gloss,
        bleed: diacriticBase.bleed,
        softEdge: diacriticBase.softEdge,
      }
    }
    effected = {
      ...effected,
      materials: nextMaterials,
      ink: effected.ink.map((item) =>
        diacriticGeomIds.has(item.geometryId)
          ? { ...item, filterIds: undefined }
          : item,
      ),
    }
  }
  const filters = effected.filters.map((f) => ({
    ...f,
    id: `${prefix}${f.id}`,
  }))
  // Namespace materials so signature/date ink colors & variants don't clobber other layers.
  const namespacedMaterials: InkGeometrySet['materials'] = {}
  for (const [id, mat] of Object.entries(effected.materials)) {
    const nextId = id.startsWith(prefix) ? id : `${prefix}${id}`
    namespacedMaterials[nextId] = { ...mat, id: nextId }
  }
  const ink = effected.ink.map((item) => ({
    ...item,
    materialId: item.materialId.startsWith(prefix)
      ? item.materialId
      : `${prefix}${item.materialId}`,
    filterIds: item.filterIds?.map((id) => `${prefix}${id}`),
    geometryId: item.geometryId.startsWith(prefix)
      ? item.geometryId
      : `${prefix}${item.geometryId}`,
  }))
  const geometries = effected.geometries.map((g) =>
    g.id.startsWith(prefix) ? (g as GlyphGeometry) : ({ ...g, id: `${prefix}${g.id}` } as GlyphGeometry),
  )
  const strokeWidth =
    effected.strokeWidth ??
    pen.nib.minWidthPt + (pen.nib.maxWidthPt - pen.nib.minWidthPt) * effectivePressure

  return {
    geometries,
    materials: namespacedMaterials,
    ink,
    filters,
    strokeWidth,
    inkStyle: {
      penId: pen.id,
      nibType: pen.nib.type,
      strokeWidth,
      angleDeg: pen.nib.angleDeg,
      gloss: primaryInk.gloss,
      grain: primaryInk.grain,
      bleed: primaryInk.bleed,
      softEdge: primaryInk.softEdge,
    },
  }
}

function resolveInkGroupTransform(block: WriterBlock): SceneInkGroup['blockTransform'] {
  if (isImageSignature(block)) {
    const motion = imageGroupMotionFromConfig(block.writingMotion)
    return applyImageGroupMotion(block.blockTransform, motion)
  }
  return { ...block.blockTransform }
}

function pushInkGroupFromBuild(
  ink: Awaited<ReturnType<typeof buildBlockInk>>,
  block: WriterBlock,
  mergedGeoms: DocumentScene['geometries'],
  mergedMaterials: DocumentScene['materials'],
  mergedInk: DocumentScene['ink'],
  mergedFilters: DocumentScene['defs']['filters'],
  inkGroups: SceneInkGroup[],
  /** When set, use this AABB instead of path-derived bounds (SVG signature frame). */
  inkBoundsOverride?: { x: number; y: number; width: number; height: number },
): { glyphCount: number; bounds: ReturnType<typeof computeInkBounds> } {
  for (const g of ink.geometries) mergedGeoms[g.id] = g
  Object.assign(mergedMaterials, ink.materials)
  mergedInk.push(...ink.ink)
  mergedFilters.push(...ink.filters)
  const bounds =
    inkBoundsOverride ?? computeInkBounds(ink.geometries.filter((g) => g.glyphId >= 0))
  inkGroups.push({
    blockId: block.id,
    blockType: block.type,
    geometryIds: ink.geometries.map((g) => g.id),
    ink: ink.ink,
    materialIds: Object.keys(ink.materials),
    filterIds: ink.filters.map((f) => f.id),
    blockTransform: { ...block.blockTransform },
    inkBounds: bounds,
    strokeWidth: ink.strokeWidth,
    inkStyle: ink.inkStyle,
    zIndex: block.zIndex,
    writeDir: block.style.textDirection === 'ltr' ? 'ltr' : 'rtl',
  })
  return {
    glyphCount: ink.geometries.filter((g) => g.glyphId >= 0).length,
    bounds,
  }
}

function buildImageSignatureGroup(
  block: WriterSignatureBlock & { imageUrl: string },
  prefix: string,
  docEffects: WriterDocument['effects'],
  penId: string,
): {
  group: SceneInkGroup
  filters: DocumentScene['defs']['filters']
} {
  const { widthPt, heightPt } = signatureImageSize(block)
  const bounds = { x: 0, y: 0, width: widthPt, height: heightPt }
  const pen = getPenPreset(block.style.penId || penId)
  const steps = block.effects?.length
    ? effectsToSteps(block.effects)
    : docEffects?.length
      ? effectsToSteps(docEffects)
      : pen.effects
  const { filters, filterIds } = buildImageSignatureFilters(steps, prefix)
  const baseOp = Number(block.style.opacity ?? 1)
  const imgOpacity = imageOpacityFromEffects(baseOp, steps)
  const motion = imageGroupMotionFromConfig(block.writingMotion)
  const blockTransform = applyImageGroupMotion(block.blockTransform, motion)
  const inkStyle = {
    penId: pen.id,
    nibType: pen.nib.type,
    strokeWidth: 1,
    angleDeg: pen.nib.angleDeg,
    gloss: 0,
    grain: filters.some((f) => f.type === 'grain') ? 0.5 : 0,
    bleed: filters.some((f) => f.type === 'bleed') ? 0.5 : 0,
    softEdge: filters.some((f) => f.type === 'softEdge' || f.type === 'feather')
      ? 0.5
      : 0,
  }
  return {
    filters,
    group: {
      blockId: block.id,
      blockType: 'signature',
      geometryIds: [],
      ink: [],
      materialIds: [],
      filterIds,
      blockTransform,
      inkBounds: bounds,
      strokeWidth: 1,
      inkStyle,
      zIndex: block.zIndex,
      writeDir: 'ltr',
      image: {
        href: block.imageUrl,
        width: widthPt,
        height: heightPt,
        opacity: imgOpacity,
        mime: block.imageMime ?? null,
      },
    },
  }
}

/**
 * Cached rendering output for a single block. Keyed by block.id in the
 * BlockFragmentCache so non-dirty blocks skip HarfBuzz reshape and effect
 * graph on every keystroke.
 */
export type BlockSceneFragment = {
  contentHash: string
  geometries: Geometry[]
  materials: Record<string, Material>
  ink: Array<{ geometryId: string; materialId: string; filterIds?: string[] }>
  filters: DocumentScene['defs']['filters']
  strokeWidth: number
  inkStyle: DocumentScene['inkStyle']
  inkGroup: SceneInkGroup
  glyphCount: number
  bounds: { x: number; y: number; width: number; height: number }
}

export async function buildDocumentScene(
  ctx: RenderContext,
  blockFragmentCache?: Map<string, BlockSceneFragment>,
): Promise<DocumentScene> {
  const t0 = nowMs()
  const doc = ctx.document
  const cacheKey = hashString(
    JSON.stringify({
      text: doc.text,
      fontId: doc.fontId,
      penId: doc.penId,
      penParamOverrides: doc.penParamOverrides,
      effects: doc.effects,
      paperId: doc.paperId,
      paperOverrides: doc.paperOverrides,
      uploadedPaperUrl: doc.uploadedPaperUrl,
      layout: doc.layout,
      blockTransform: doc.blockTransform,
      writingMotion: doc.writingMotion,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      customPage: doc.customPage,
      activePageId: doc.activePageId,
      activeBlockId: doc.activeBlockId,
      blocks: doc.blocks,
    }),
  )
  const cached = ctx.cache.scene.get(cacheKey) as DocumentScene | undefined
  if (cached) {
    ctx.diagnostics.record('full', nowMs() - t0)
    return cached
  }

  const { widthPt: pageW, heightPt: pageH } = resolvePagePt(doc)

  const pageBlocks = blocksOnPage(doc)
  // Drop fragment entries for deleted / off-document blocks so Safari memory
  // does not accumulate across page edits.
  if (blockFragmentCache) {
    const liveIds = new Set(doc.blocks.map((b) => b.id))
    for (const id of [...blockFragmentCache.keys()]) {
      if (!liveIds.has(id)) blockFragmentCache.delete(id)
    }
  }
  // Blocks are authoritative — do not overlay stale root projection fields
  // onto the active block (that broke page/block switching). Live edits write
  // through updateBlocksByIds which keeps both block and roots in sync.
  const blocksToRender: WriterBlock[] =
    pageBlocks.length > 0
      ? pageBlocks
      : []

  const tFx = nowMs()
  const mergedGeoms: DocumentScene['geometries'] = {}
  const mergedMaterials: DocumentScene['materials'] = {}
  const mergedInk: DocumentScene['ink'] = []
  const mergedFilters: DocumentScene['defs']['filters'] = []
  const inkGroups: SceneInkGroup[] = []
  let strokeWidth = 1
  let activeBounds = { x: 48, y: 48, width: 200, height: 80 }
  let activeInkStyle: DocumentScene['inkStyle'] | null = null
  let glyphCount = 0

  for (let i = 0; i < blocksToRender.length; i++) {
    const block = blocksToRender[i]!
    const isActive = block.id === doc.activeBlockId || blocksToRender.length === 1
    const prefix = `${block.id}-`

    // Per-block fragment cache lookup
    if (blockFragmentCache) {
      const blockLayout: BlockHashLayout = {
        penPressure: doc.layout.penPressure,
        writingSpeed: doc.layout.writingSpeed,
        pageSize: doc.pageSize,
        orientation: doc.orientation,
        customPage: doc.customPage,
        margins: doc.layout.margins,
        fontSize: block.style.fontSize as number,
        letterSpacing: block.style.letterSpacing as number,
        lineSpacing: block.style.lineSpacing,
      }
      const contentHash = hashBlock(block, blockLayout)
      const cached = blockFragmentCache.get(block.id)
      if (cached && cached.contentHash === contentHash) {
        for (const g of cached.geometries) mergedGeoms[g.id] = g
        Object.assign(mergedMaterials, cached.materials)
        mergedInk.push(...cached.ink)
        mergedFilters.push(...cached.filters)
        inkGroups.push({
          ...cached.inkGroup,
          blockTransform: resolveInkGroupTransform(block),
        })
        glyphCount += cached.glyphCount
        if (isActive) {
          strokeWidth = cached.strokeWidth
          activeBounds = cached.bounds
          activeInkStyle = cached.inkStyle
        }
        continue
      }

      // Cache miss — build fresh then store
      const geomsBefore = Object.keys(mergedGeoms).length
      void geomsBefore

      if (isImageSignature(block)) {
        const { widthPt, heightPt } = signatureImageSize(block)
        const isSvg =
          block.imageMime === 'image/svg+xml' ||
          block.imageUrl.startsWith('data:image/svg+xml')
        const parsed = isSvg
          ? parseSvgSignaturePaths(block.imageUrl, { widthPt, heightPt })
          : null

        if (parsed?.geometries.length) {
          try {
            // Selection chrome must use the image frame, not a rough path AABB —
            // path estimatePathBBox ignores viewBox/transforms and under-fits calligraphy.
            const frameBounds = { x: 0, y: 0, width: widthPt, height: heightPt }
            const ink = await buildBlockInk(ctx, block, prefix, parsed.geometries)
            const pushed = pushInkGroupFromBuild(
              ink, block, mergedGeoms, mergedMaterials, mergedInk, mergedFilters, inkGroups,
              frameBounds,
            )
            const last = inkGroups[inkGroups.length - 1]
            if (last) last.writeDir = 'ltr'
            glyphCount += pushed.glyphCount
            if (isActive) {
              strokeWidth = ink.strokeWidth
              activeBounds = pushed.bounds
              activeInkStyle = ink.inkStyle
            }
            blockFragmentCache.set(block.id, {
              contentHash,
              geometries: ink.geometries,
              materials: ink.materials,
              ink: ink.ink,
              filters: ink.filters,
              strokeWidth: ink.strokeWidth,
              inkStyle: ink.inkStyle,
              inkGroup: inkGroups[inkGroups.length - 1]!,
              glyphCount: pushed.glyphCount,
              bounds: pushed.bounds,
            })
            continue
          } catch (err) {
            console.warn('[signature] SVG stroke build failed; using image mode', err)
          }
        }

        const { group, filters } = buildImageSignatureGroup(
          block, prefix, doc.effects, doc.penId,
        )
        mergedFilters.push(...filters)
        inkGroups.push(group)
        glyphCount += 1
        if (isActive) {
          strokeWidth = 1
          activeBounds = group.inkBounds
          activeInkStyle = group.inkStyle
        }
        blockFragmentCache.set(block.id, {
          contentHash,
          geometries: [],
          materials: {},
          ink: [],
          filters,
          strokeWidth: 1,
          inkStyle: group.inkStyle,
          inkGroup: group,
          glyphCount: 1,
          bounds: group.inkBounds,
        })
        continue
      }

      const ink = await buildBlockInk(ctx, block, prefix)
      const pushed = pushInkGroupFromBuild(
        ink, block, mergedGeoms, mergedMaterials, mergedInk, mergedFilters, inkGroups,
      )
      glyphCount += pushed.glyphCount
      if (isActive) {
        strokeWidth = ink.strokeWidth
        activeBounds = pushed.bounds
        activeInkStyle = ink.inkStyle
      }
      blockFragmentCache.set(block.id, {
        contentHash,
        geometries: ink.geometries,
        materials: ink.materials,
        ink: ink.ink,
        filters: ink.filters,
        strokeWidth: ink.strokeWidth,
        inkStyle: ink.inkStyle,
        inkGroup: inkGroups[inkGroups.length - 1]!,
        glyphCount: pushed.glyphCount,
        bounds: pushed.bounds,
      })
      continue
    }

    // No fragment cache — existing behavior
    if (isImageSignature(block)) {
      const { widthPt, heightPt } = signatureImageSize(block)
      const isSvg =
        block.imageMime === 'image/svg+xml' ||
        block.imageUrl.startsWith('data:image/svg+xml')
      const parsed = isSvg
        ? parseSvgSignaturePaths(block.imageUrl, { widthPt, heightPt })
        : null

      if (parsed?.geometries.length) {
        try {
          const frameBounds = { x: 0, y: 0, width: widthPt, height: heightPt }
          const ink = await buildBlockInk(ctx, block, prefix, parsed.geometries)
          const pushed = pushInkGroupFromBuild(
            ink,
            block,
            mergedGeoms,
            mergedMaterials,
            mergedInk,
            mergedFilters,
            inkGroups,
            frameBounds,
          )
          // Force LTR write order for signature strokes.
          const last = inkGroups[inkGroups.length - 1]
          if (last) last.writeDir = 'ltr'
          glyphCount += pushed.glyphCount
          if (isActive) {
            strokeWidth = ink.strokeWidth
            activeBounds = pushed.bounds
            activeInkStyle = ink.inkStyle
          }
          continue
        } catch (err) {
          console.warn('[signature] SVG stroke build failed; using image mode', err)
        }
      }

      const { group, filters } = buildImageSignatureGroup(
        block,
        prefix,
        doc.effects,
        doc.penId,
      )
      mergedFilters.push(...filters)
      inkGroups.push(group)
      glyphCount += 1
      if (isActive) {
        strokeWidth = 1
        activeBounds = group.inkBounds
        activeInkStyle = group.inkStyle
      }
      continue
    }

    const ink = await buildBlockInk(ctx, block, prefix)
    const pushed = pushInkGroupFromBuild(
      ink,
      block,
      mergedGeoms,
      mergedMaterials,
      mergedInk,
      mergedFilters,
      inkGroups,
    )
    glyphCount += pushed.glyphCount
    if (isActive) {
      strokeWidth = ink.strokeWidth
      activeBounds = pushed.bounds
      activeInkStyle = ink.inkStyle
    }
  }
  ctx.diagnostics.record('effects', nowMs() - tFx)

  const tPaper = nowMs()
  // Per-page paper: merge page-specific overrides on top of document overrides
  const activePage = doc.pages?.find((p) => p.id === doc.activePageId)
  const mergedPaperOverrides = activePage?.paperOverrides
    ? { ...doc.paperOverrides, ...activePage.paperOverrides }
    : doc.paperOverrides
  const paper = runPaperEngine({
    paperId: doc.paperId,
    overrides: mergedPaperOverrides,
    uploadedPaperUrl: doc.uploadedPaperUrl,
    rotationDeg: doc.layout.rotationDeg,
  })
  ctx.diagnostics.record('paper', nowMs() - tPaper)

  const pen = getPenPreset(doc.penId)
  const material = {
    ...pen.material,
    color: doc.layout.inkColor ?? pen.material.color,
  }

  const scene: DocumentScene = {
    meta: {
      widthPt: pageW,
      heightPt: pageH,
      seed: doc.writingMotion?.seed ?? doc.layout.seed,
      margins: doc.layout.margins,
      rotationDeg: doc.layout.rotationDeg,
      opacity: doc.layout.opacity,
      blockTransform: { ...doc.blockTransform },
      inkBounds: activeBounds,
    },
    paper,
    geometries: mergedGeoms,
    materials: Object.keys(mergedMaterials).length ? mergedMaterials : { [material.id]: material },
    ink: mergedInk,
    inkGroups,
    inkStyle: activeInkStyle ?? {
      penId: pen.id,
      nibType: pen.nib.type,
      strokeWidth,
      angleDeg: pen.nib.angleDeg,
      gloss: material.gloss,
      grain: material.grain,
      bleed: material.bleed,
      softEdge: material.softEdge,
    },
    overlays: [],
    defs: { filters: mergedFilters },
    diagnostics: {
      glyphCount,
      nodeCount: Object.keys(mergedGeoms).length + 1,
    },
  }

  ctx.cache.scene.set(cacheKey, scene)
  ctx.diagnostics.setMetric('glyphCount', scene.diagnostics!.glyphCount)
  ctx.diagnostics.setMetric('nodeCount', scene.diagnostics!.nodeCount)
  ctx.diagnostics.setMetric('memoryEstimateBytes', JSON.stringify(scene).length * 2)
  ctx.diagnostics.setCacheSnapshot(ctx.cache.snapshot())
  ctx.diagnostics.record('full', nowMs() - t0)
  return scene
}
