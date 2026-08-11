import type { EffectNode } from '@/lib/effects/EffectGraph'
import type { Material } from '@/types/SceneGraph'
import type { Plugin } from '@/lib/plugins/registry'

/**
 * Builtin plugin effect: fades ink opacity and slightly softens edges.
 * Ink-look only — does not alter glyph transforms (motion belongs to Writing Motion).
 */
export const inkFadeEffect: EffectNode = {
  id: 'inkFade',
  apply(_ctx, input, amount) {
    const out = {
      geometries: input.geometries.map((g) => ({
        ...g,
        transform: { ...g.transform },
        bounds: { ...g.bounds },
      })),
      materials: Object.fromEntries(
        Object.entries(input.materials).map(([k, v]) => [k, { ...v }]),
      ),
      ink: input.ink.map((i) => ({
        ...i,
        filterIds: i.filterIds ? [...i.filterIds] : undefined,
      })),
      filters: input.filters.map((f) => ({ ...f, params: { ...f.params } })),
      strokeWidth: input.strokeWidth,
    }
    const a = Math.max(0, Math.min(1, amount))
    for (const m of Object.values(out.materials) as Material[]) {
      m.opacity = Math.max(0.2, (m.opacity as number) * (1 - a * 0.55)) as Material['opacity']
      m.softEdge = Math.min(1, m.softEdge + a * 0.25)
    }
    return out
  },
}

export const inkFadePlugin: Plugin<'effect'> = {
  kind: 'effect',
  id: 'builtin-ink-fade',
  register(ctx) {
    ctx.registerEffect?.(inkFadeEffect, {
      label: 'Ink fade',
      description: 'Lightens strokes and softens edges',
    })
  },
}
