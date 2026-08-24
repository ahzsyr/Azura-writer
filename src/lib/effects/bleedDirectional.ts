/**
 * Directional bleed effect — Phase D2.2
 *
 * Registers a `bleedDirectional` effect node via `registerEffectNode`.
 * Unlike the frozen `bleedEffect` (which applies isotropic Gaussian blur),
 * this effect reads `ctx.document.paperOverrides.fiberDirectionDeg` to produce
 * asymmetric feGaussianBlur (stdDeviation x ≠ y) + feDisplacementMap along
 * the paper fiber axis.
 *
 * Registration is a side-effect of importing this module. Import it once at
 * application bootstrap (e.g. in the RenderBridge or page entry).
 */

import { registerEffectNode } from '@/lib/effects/EffectGraph'

const REGISTERED_KEY = '__bleedDirectional_registered__'

function register(): void {
  if ((globalThis as Record<string, unknown>)[REGISTERED_KEY]) return
  ;(globalThis as Record<string, unknown>)[REGISTERED_KEY] = true

  registerEffectNode({
    id: 'bleedDirectional',
    apply(ctx, input, amount) {
      if (amount <= 0) return input

      const fiberDeg =
        (ctx.document.paperOverrides as Record<string, number> | undefined)?.[
          'fiberDirectionDeg'
        ] ?? null

      const blur = 0.4 + amount * 1.2
      const angleRad = fiberDeg != null ? (fiberDeg * Math.PI) / 180 : 0
      const isDirectional = fiberDeg != null

      // Anisotropy: blur along fiber is stronger; across fiber is reduced.
      const blurAlong = blur * 1.5
      const blurAcross = blur * 0.5
      const cosA = Math.abs(Math.cos(angleRad))
      const sinA = Math.abs(Math.sin(angleRad))
      const stdX = isDirectional ? blurAlong * cosA + blurAcross * sinA : blur
      const stdY = isDirectional ? blurAlong * sinA + blurAcross * cosA : blur

      const ps = Math.max(0.5, Math.min(1.5, ctx.pressureScale ?? 1))
      const effective = amount * ps

      // Clone the set without modifying frozen structures
      const out = {
        ...input,
        materials: Object.fromEntries(
          Object.entries(input.materials).map(([k, v]) => [k, { ...v }]),
        ),
        ink: [...input.ink],
        filters: [...input.filters],
      }

      if (!ctx.rendererCapabilities.supportsFilters) {
        for (const m of Object.values(out.materials)) {
          m.bleed = Math.min(1, m.bleed + effective * 0.45)
          m.softEdge = Math.min(1, m.softEdge + effective * 0.35)
        }
        return out
      }

      const filterId = `bleedDir-${out.filters.length}`
      out.filters.push({
        id: filterId,
        type: 'bleedDirectional',
        params: {
          amount: effective,
          stdX,
          stdY,
          fiberDeg: fiberDeg ?? 0,
        },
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
  })
}

register()
