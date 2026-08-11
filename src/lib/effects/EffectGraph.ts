import type { RenderContext } from '@/lib/rendering/RenderContext'
import type { Geometry, GlyphGeometry, Material } from '@/types/SceneGraph'
import { identityAffine } from '@/types/SceneGraph'
import type { Nib } from '@/lib/nibs'
import { pt } from '@/lib/units'

export type InkGeometrySet = {
  geometries: Geometry[]
  materials: Record<string, Material>
  ink: Array<{ geometryId: string; materialId: string; filterIds?: string[] }>
  filters: Array<{ id: string; type: string; params: Record<string, number> }>
  strokeWidth?: number
}

export type EffectNode = {
  id: string
  apply(ctx: RenderContext, input: InkGeometrySet, amount: number): InkGeometrySet
}

function cloneSet(input: InkGeometrySet): InkGeometrySet {
  return {
    geometries: input.geometries.map((g) => ({
      ...g,
      transform: { ...g.transform },
      bounds: { ...g.bounds },
    })),
    materials: Object.fromEntries(Object.entries(input.materials).map(([k, v]) => [k, { ...v }])),
    ink: input.ink.map((i) => ({ ...i, filterIds: i.filterIds ? [...i.filterIds] : undefined })),
    filters: input.filters.map((f) => ({ ...f, params: { ...f.params } })),
    strokeWidth: input.strokeWidth,
  }
}

export const pressureEffect: EffectNode = {
  id: 'pressure',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    const pressure = ctx.document.layout.penPressure
    // Time-aware: pressure varies during writing (lighter at start, builds up)
    const timeScale = ctx.timeContext
      ? 0.7 + 0.6 * Math.sin(ctx.timeContext.strokeProgress * Math.PI)
      : 1
    out.geometries = out.geometries.map((g, i) => {
      if (g.kind !== 'glyph') return g
      const rng = ctx.rng.root.fork(9000 + i)
      const scale = 1 + rng.nextSigned(0.22 * amount * pressure * timeScale)
      return {
        ...g,
        transform: {
          ...g.transform,
          a: g.transform.a * scale,
          d: g.transform.d * (0.9 + 0.2 * pressure * amount * timeScale),
        },
      }
    })
    if (out.strokeWidth != null) {
      out.strokeWidth = out.strokeWidth * (0.75 + 0.5 * pressure * amount * timeScale)
    }
    return out
  },
}

export const jitterEffect: EffectNode = {
  id: 'jitter',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    const motionAmt = ctx.document.writingMotion?.enabled
      ? ctx.document.writingMotion.amount
      : ctx.document.layout.randomness
    const r = Math.max(0.15, motionAmt) * amount
    out.geometries = out.geometries.map((g, i) => {
      const rng = ctx.rng.root.fork(9100 + i)
      const rot = rng.nextSigned(0.08 * r)
      const cos = Math.cos(rot)
      const sin = Math.sin(rot)
      const { a, b, c, d, e, f } = g.transform
      return {
        ...g,
        transform: {
          a: a * cos - b * sin,
          b: a * sin + b * cos,
          c: c * cos - d * sin,
          d: c * sin + d * cos,
          e: e + rng.nextSigned(2.4 * r),
          f: f + rng.nextSigned(2.2 * r),
        },
      }
    })
    return out
  },
}

export const bleedEffect: EffectNode = {
  id: 'bleed',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    const ps = Math.max(0.5, Math.min(1.5, ctx.pressureScale ?? 1))
    // Time-aware: bleed increases at slow/end of stroke (ink pools when pen dwells)
    const timeBoost = ctx.timeContext
      ? 1 + ctx.timeContext.strokeProgress * 0.4
      : 1
    const effective = amount * ps * timeBoost
    if (!ctx.rendererCapabilities.supportsFilters && effective > 0) {
      for (const m of Object.values(out.materials)) {
        m.bleed = Math.min(1, m.bleed + effective * 0.45)
        m.softEdge = Math.min(1, m.softEdge + effective * 0.35)
      }
      return out
    }
    const filterId = `bleed-${out.filters.length}`
    out.filters.push({
      id: filterId,
      type: 'bleed',
      params: { amount: effective, blur: 0.4 + effective * 1.2 },
    })
    out.ink = out.ink.map((i) => ({
      ...i,
      filterIds: [...(i.filterIds ?? []), filterId],
    }))
    for (const m of Object.values(out.materials)) {
      m.bleed = Math.min(1, m.bleed + effective * 0.65)
    }
    return out
  },
}

export const grainEffect: EffectNode = {
  id: 'grain',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    const ps = Math.max(0.5, Math.min(1.5, ctx.pressureScale ?? 1))
    const effective = amount * ps
    const filterId = `grain-${out.filters.length}`
    if (ctx.rendererCapabilities.supportsFilters) {
      out.filters.push({ id: filterId, type: 'grain', params: { amount: Math.max(0.25, effective) } })
      out.ink = out.ink.map((i) => ({
        ...i,
        filterIds: [...(i.filterIds ?? []), filterId],
      }))
    }
    for (const m of Object.values(out.materials)) {
      m.grain = Math.min(1, m.grain + effective * 0.7)
      m.opacity = Math.max(0.45, (m.opacity as number) - effective * 0.12) as Material['opacity']
    }
    return out
  },
}

export const featherEffect: EffectNode = {
  id: 'feather',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    if (ctx.rendererCapabilities.supportsBlur) {
      out.filters.push({
        id: `feather-${out.filters.length}`,
        type: 'feather',
        params: { amount, blur: 0.35 + amount * 0.9 },
      })
      const fid = out.filters[out.filters.length - 1].id
      out.ink = out.ink.map((i) => ({ ...i, filterIds: [...(i.filterIds ?? []), fid] }))
    }
    for (const m of Object.values(out.materials)) {
      m.softEdge = Math.min(1, m.softEdge + amount * 0.55)
      m.bleed = Math.min(1, m.bleed + amount * 0.3)
    }
    return out
  },
}

export const poolingEffect: EffectNode = {
  id: 'pooling',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    const ps = Math.max(0.5, Math.min(1.5, ctx.pressureScale ?? 1))
    const effective = amount * ps
    const extras: GlyphGeometry[] = []
    out.geometries.forEach((g, i) => {
      const rng = ctx.rng.root.fork(9200 + i)
      if (rng.next() > effective * 0.55) return
      const r = 0.7 + rng.next() * 2.2 * effective
      extras.push({
        id: `pool-${i}`,
        kind: 'glyph',
        path: `M ${-r} 0 a ${r} ${r * 0.65} 0 1 0 ${r * 2} 0 a ${r} ${r * 0.65} 0 1 0 ${-r * 2} 0`,
        transform: {
          ...identityAffine(),
          e: g.transform.e + rng.nextSigned(2.2),
          f: g.transform.f + rng.nextSigned(1.6),
        },
        bounds: {
          x: pt(g.transform.e - r),
          y: pt(g.transform.f - r),
          width: pt(r * 2),
          height: pt(r * 2),
        },
        glyphId: -1,
        cluster: -1,
      })
      const matId = out.ink[0]?.materialId ?? 'ink'
      out.ink.push({ geometryId: `pool-${i}`, materialId: matId })
    })
    out.geometries = [...out.geometries, ...extras]
    return out
  },
}

export const softEdgeEffect: EffectNode = {
  id: 'softEdge',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    for (const m of Object.values(out.materials)) {
      m.softEdge = Math.min(1, amount)
    }
    if (ctx.rendererCapabilities.supportsBlur) {
      out.filters.push({
        id: `soft-${out.filters.length}`,
        type: 'softEdge',
        params: { blur: 0.25 + amount * 0.85 },
      })
      const fid = out.filters[out.filters.length - 1].id
      out.ink = out.ink.map((i) => ({ ...i, filterIds: [...(i.filterIds ?? []), fid] }))
    }
    return out
  },
}

export const glossEffect: EffectNode = {
  id: 'gloss',
  apply(_ctx, input, amount) {
    const out = cloneSet(input)
    for (const m of Object.values(out.materials)) {
      m.gloss = Math.min(1, Math.max(amount, 0.35))
    }
    return out
  },
}

export const strokeVariationEffect: EffectNode = {
  id: 'strokeVariation',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    if (out.strokeWidth != null) {
      const rng = ctx.rng.root.fork(9300)
      out.strokeWidth = out.strokeWidth * (1 + rng.nextSigned(0.35 * amount))
    }
    out.geometries = out.geometries.map((g, i) => {
      if (g.kind !== 'glyph') return g
      const rng = ctx.rng.root.fork(9301 + i)
      const s = 1 + rng.nextSigned(0.12 * amount)
      return {
        ...g,
        transform: { ...g.transform, a: g.transform.a * s, d: g.transform.d * s },
      }
    })
    return out
  },
}

export const inkAccumulationEffect: EffectNode = {
  id: 'inkAccumulation',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    // Time-aware: ink builds up over time (more opacity toward end of stroke)
    const timeBoost = ctx.timeContext
      ? 1 + ctx.timeContext.strokeProgress * 0.5
      : 1
    for (const m of Object.values(out.materials)) {
      m.opacity = Math.min(1, (m.opacity as number) + amount * 0.18 * timeBoost) as Material['opacity']
    }
    const pools = out.geometries.filter((g) => g.kind === 'glyph' && g.glyphId < 0)
    for (const g of pools) {
      const inkItem = out.ink.find((i) => i.geometryId === g.id)
      if (!inkItem) continue
      const mat = out.materials[inkItem.materialId]
      if (mat) {
        const darkId = `${inkItem.materialId}-accum`
        if (!out.materials[darkId]) {
          out.materials[darkId] = {
            ...mat,
            id: darkId,
            opacity: Math.min(1, (mat.opacity as number) + amount * 0.35 * timeBoost) as Material['opacity'],
          }
        }
        inkItem.materialId = darkId
      }
    }
    void ctx
    return out
  },
}

export const dryInkEffect: EffectNode = {
  id: 'dryInk',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    // Low pressure → more dry ink (inverse relationship)
    const ps = Math.max(0.5, Math.min(1.5, ctx.pressureScale ?? 1))
    // Time-aware: dry ink increases at the start (pen warming up) and after fast movements
    const timeScale = ctx.timeContext
      ? 1 + (1 - ctx.timeContext.strokeProgress) * 0.4
      : 1
    const effective = amount * (2 - ps) * timeScale
    out.geometries.forEach((g, i) => {
      if (g.kind !== 'glyph' || g.glyphId < 0) return
      const rng = ctx.rng.root.fork(9400 + i)
      if (rng.next() > effective * 0.4) return
      const inkItem = out.ink.find((x) => x.geometryId === g.id)
      if (!inkItem) return
      const mat = out.materials[inkItem.materialId]
      if (!mat) return
      const dryId = `dry-${i}`
      out.materials[dryId] = {
        ...mat,
        id: dryId,
        opacity: Math.max(0.25, (mat.opacity as number) * (0.45 + rng.next() * 0.35)) as Material['opacity'],
        grain: Math.min(1, mat.grain + amount * 0.4),
      }
      inkItem.materialId = dryId
    })
    return out
  },
}

export const inkSkipEffect: EffectNode = {
  id: 'inkSkip',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    // Low pressure → more ink skip (inverse relationship)
    const ps = Math.max(0.5, Math.min(1.5, ctx.pressureScale ?? 1))
    const effective = amount * (2 - ps)
    out.geometries.forEach((g, i) => {
      if (g.kind !== 'glyph' || g.glyphId < 0) return
      const rng = ctx.rng.root.fork(9450 + i)
      if (rng.next() > effective * 0.12) return
      const inkItem = out.ink.find((x) => x.geometryId === g.id)
      if (!inkItem) return
      const mat = out.materials[inkItem.materialId]
      if (!mat) return
      const skipId = `skip-${i}`
      out.materials[skipId] = {
        ...mat,
        id: skipId,
        opacity: Math.max(0.02, (mat.opacity as number) * 0.08) as Material['opacity'],
      }
      inkItem.materialId = skipId
    })
    return out
  },
}

export const edgeRoughnessEffect: EffectNode = {
  id: 'edgeRoughness',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    for (const m of Object.values(out.materials)) {
      m.softEdge = Math.min(1, m.softEdge + amount * 0.5)
      m.grain = Math.min(1, m.grain + amount * 0.35)
    }
    if (ctx.rendererCapabilities.supportsFilters) {
      out.filters.push({
        id: `rough-${out.filters.length}`,
        type: 'grain',
        params: { amount: 0.3 + amount * 0.5 },
      })
      const fid = out.filters[out.filters.length - 1].id
      out.ink = out.ink.map((i) => ({ ...i, filterIds: [...(i.filterIds ?? []), fid] }))
    }
    return out
  },
}

export const pressureToInkEffect: EffectNode = {
  id: 'pressureToInk',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    const p = ctx.document.layout.penPressure
    for (const m of Object.values(out.materials)) {
      m.opacity = Math.max(
        0.35,
        Math.min(1, (m.opacity as number) * (0.55 + p * amount * 0.55)),
      ) as Material['opacity']
    }
    if (out.strokeWidth != null) {
      out.strokeWidth = out.strokeWidth * (0.65 + p * amount * 0.7)
    }
    return out
  },
}

export const writingSpeedEffect: EffectNode = {
  id: 'writingSpeed',
  apply(ctx, input, amount) {
    const out = cloneSet(input)
    const speed = ctx.document.layout.writingSpeed ?? 0.5
    // Faster writing → less pressure feel, more feather
    const pressureFactor = 1 - speed * amount * 0.35
    const feather = speed * amount
    if (out.strokeWidth != null) {
      out.strokeWidth = out.strokeWidth * (0.75 + 0.35 * pressureFactor)
    }
    for (const m of Object.values(out.materials)) {
      m.opacity = Math.max(0.4, (m.opacity as number) * (0.7 + 0.3 * pressureFactor)) as Material['opacity']
      m.softEdge = Math.min(1, m.softEdge + feather * 0.4)
    }
    if (ctx.rendererCapabilities.supportsBlur && feather > 0.1) {
      out.filters.push({
        id: `speed-feather-${out.filters.length}`,
        type: 'feather',
        params: { amount: feather, blur: 0.2 + feather * 0.8 },
      })
      const fid = out.filters[out.filters.length - 1].id
      out.ink = out.ink.map((i) => ({ ...i, filterIds: [...(i.filterIds ?? []), fid] }))
    }
    return out
  },
}

export const EFFECT_REGISTRY: Record<string, EffectNode> = {
  pressure: pressureEffect,
  jitter: jitterEffect,
  bleed: bleedEffect,
  grain: grainEffect,
  feather: featherEffect,
  pooling: poolingEffect,
  softEdge: softEdgeEffect,
  gloss: glossEffect,
  strokeVariation: strokeVariationEffect,
  inkAccumulation: inkAccumulationEffect,
  dryInk: dryInkEffect,
  inkSkip: inkSkipEffect,
  edgeRoughness: edgeRoughnessEffect,
  pressureToInk: pressureToInkEffect,
  writingSpeed: writingSpeedEffect,
}

/** Allow plugins to register additional effect nodes. */
export function registerEffectNode(node: EffectNode) {
  EFFECT_REGISTRY[node.id] = node
}

export type EffectStep = { type: string; amount: number }

/** Apply nib width envelope from pressure × nib min/max. */
export function applyNibEnvelope(
  input: InkGeometrySet,
  nib: Nib,
  penPressure: number,
): InkGeometrySet {
  const out = cloneSet(input)
  const t = Math.max(0, Math.min(1, penPressure))
  out.strokeWidth = nib.minWidthPt + (nib.maxWidthPt - nib.minWidthPt) * t
  return out
}

export function runEffectGraph(
  ctx: RenderContext,
  input: InkGeometrySet,
  steps: EffectStep[],
  overrides: Record<string, number> = {},
  nib?: Nib,
): InkGeometrySet {
  let current = nib
    ? applyNibEnvelope(input, nib, ctx.document.layout.penPressure)
    : cloneSet(input)
  for (const step of steps) {
    const node = EFFECT_REGISTRY[step.type]
    if (!node) continue
    const amount = overrides[step.type] ?? step.amount
    current = node.apply(ctx, current, amount)
  }
  return current
}
