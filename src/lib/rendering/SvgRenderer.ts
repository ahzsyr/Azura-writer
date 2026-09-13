import type { Renderer } from '@/lib/rendering/Renderer'
import { SVG_CAPABILITIES } from '@/lib/rendering/Renderer'
import type { RenderContext, RenderOutput } from '@/lib/rendering/RenderContext'
import type { DocumentScene, InkStyle } from '@/types/SceneGraph'
import { affineToSvg } from '@/types/SceneGraph'
import { nowMs } from '@/lib/diagnostics/DiagnosticsService'

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
}

/** Merge a filter subset into one SVG filter chain (grain+bleed+feather). */
function buildMergedInkFilter(
  scene: DocumentScene,
  filters: DocumentScene['defs']['filters'],
  filterDomId: string,
): string {
  if (!filters.length) return ''

  const parts: string[] = [
    `<filter id="${filterDomId}" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB">`,
    `<feFlood flood-opacity="0" result="bg"/>`,
  ]

  let input = 'SourceGraphic'
  filters.forEach((f, i) => {
    const out = `fx${i}`
    if (f.type === 'grain') {
      const amt = Math.max(0.2, f.params.amount ?? 0.5)
      parts.push(`
        <feTurbulence type="fractalNoise" baseFrequency="${0.55 + amt * 0.9}" numOctaves="4" seed="${scene.meta.seed}" result="noise${i}"/>
        <feColorMatrix in="noise${i}" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${0.45 * amt} 0" result="grainA${i}"/>
        <feComposite in="${input}" in2="grainA${i}" operator="arithmetic" k1="0" k2="1" k3="${-0.55 * amt}" k4="0" result="${out}"/>
      `)
    } else if (f.type === 'bleed' || f.type === 'feather' || f.type === 'softEdge') {
      const blur = f.params.blur ?? f.params.amount ?? 0.4
      parts.push(`
        <feGaussianBlur in="${input}" stdDeviation="${blur * 0.7}" result="blur${i}"/>
        <feMerge result="${out}">
          <feMergeNode in="blur${i}"/>
          <feMergeNode in="${input}"/>
        </feMerge>
      `)
    } else {
      parts.push(`<feOffset in="${input}" dx="0" dy="0" result="${out}"/>`)
    }
    input = out
  })

  parts.push(`<feMerge><feMergeNode in="${input}"/></feMerge>`)
  parts.push(`</filter>`)
  return parts.join('\n')
}

function filtersForGroup(
  scene: DocumentScene,
  filterIds: string[],
): DocumentScene['defs']['filters'] {
  if (!filterIds.length) return []
  const byId = new Map(scene.defs.filters.map((f) => [f.id, f]))
  return filterIds.map((id) => byId.get(id)).filter(Boolean) as DocumentScene['defs']['filters']
}

function buildFilterDefs(scene: DocumentScene): string {
  const groups = scene.inkGroups
  if (groups?.length) {
    return groups
      .map((grp) =>
        buildMergedInkFilter(
          scene,
          filtersForGroup(scene, grp.filterIds),
          `inkEffects-${grp.blockId}`,
        ),
      )
      .filter(Boolean)
      .join('\n')
  }
  return buildMergedInkFilter(scene, scene.defs.filters, 'inkEffects')
}

function buildPaper(scene: DocumentScene): string {
  const w = scene.meta.widthPt as number
  const h = scene.meta.heightPt as number
  const p = scene.paper
  const parts: string[] = []
  parts.push(`<rect width="${w}" height="${h}" fill="${p.baseColor}"/>`)

  if (p.textureUrl) {
    parts.push(
      `<image href="${escapeXml(p.textureUrl)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" opacity="0.92"/>`,
    )
  }

  const spacing = p.patternSpacingPt ?? 28
  const stroke = p.patternColor ?? '#cbd5e1'
  if (p.pattern === 'lined' || p.pattern === 'exam') {
    for (let y = spacing; y < h; y += spacing) {
      parts.push(`<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${stroke}" stroke-width="0.6"/>`)
    }
    if (p.pattern === 'exam') {
      parts.push(`<line x1="72" y1="0" x2="72" y2="${h}" stroke="#f87171" stroke-width="0.8"/>`)
    }
  }
  if (p.pattern === 'grid') {
    for (let y = spacing; y < h; y += spacing) {
      parts.push(`<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${stroke}" stroke-width="0.45"/>`)
    }
    for (let x = spacing; x < w; x += spacing) {
      parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="${stroke}" stroke-width="0.45"/>`)
    }
  }
  if (p.pattern === 'dots') {
    for (let y = spacing; y < h; y += spacing) {
      for (let x = spacing; x < w; x += spacing) {
        parts.push(`<circle cx="${x}" cy="${y}" r="0.7" fill="${stroke}"/>`)
      }
    }
  }

  if ((p.noise ?? 0) > 0) {
    parts.push(`<filter id="paperNoise"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2"/>
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${p.noise! * 0.35} 0"/></filter>
      <rect width="${w}" height="${h}" filter="url(#paperNoise)" opacity="0.5"/>`)
  }

  if ((p.shadow ?? 0) > 0) {
    parts.push(
      `<rect width="${w}" height="${h}" fill="none" stroke="rgba(0,0,0,${0.15 * (p.shadow ?? 0)})" stroke-width="${6 * (p.shadow ?? 0)}"/>`,
    )
  }

  return `<g id="paper">${parts.join('\n')}</g>`
}

function penPathAttrs(style: InkStyle, fill: string, op: number): string {
  const sw = style.strokeWidth
  const type = style.nibType
  if (type === 'pencil') {
    return `fill="${fill}" fill-opacity="${op * 0.88}" stroke="${fill}" stroke-opacity="${0.35 * op}" stroke-width="${Math.max(0.2, sw * 0.35)}"`
  }
  if (type === 'ballpoint') {
    return `fill="${fill}" fill-opacity="${op}" stroke="${fill}" stroke-opacity="${0.55 * op}" stroke-width="${Math.max(0.25, sw * 0.45)}"`
  }
  if (type === 'broad' || type === 'fountain') {
    return `fill="${fill}" fill-opacity="${op}" stroke="${fill}" stroke-opacity="${0.4 * op}" stroke-width="${Math.max(0.35, sw * 0.65)}"`
  }
  if (type === 'gel') {
    return `fill="${fill}" fill-opacity="${Math.min(1, op * 1.05)}" stroke="rgba(255,255,255,${style.gloss * 0.45})" stroke-width="${Math.max(0.2, sw * 0.3)}"`
  }
  if (type === 'marker') {
    return `fill="${fill}" fill-opacity="${op * 0.92}" stroke="${fill}" stroke-opacity="${0.5 * op}" stroke-width="${Math.max(0.8, sw * 1.1)}" stroke-linejoin="round"`
  }
  if (type === 'brush') {
    return `fill="${fill}" fill-opacity="${op}" stroke="${fill}" stroke-opacity="${0.45 * op}" stroke-width="${Math.max(0.5, sw * 0.95)}" stroke-linejoin="round"`
  }
  if (type === 'calligraphy') {
    const skew = Math.tan((style.angleDeg * Math.PI) / 180) * 0.15
    return `fill="${fill}" fill-opacity="${op}" stroke="${fill}" stroke-width="${Math.max(0.4, sw * 0.85)}" transform-origin="center" style="transform:skewX(${skew}rad)"`
  }
  return `fill="${fill}" fill-opacity="${op}"`
}

function buildGroupPaths(
  scene: DocumentScene,
  geometryIds: string[],
  inkItems: DocumentScene['ink'],
  style: InkStyle,
  glyphIndexStart: { value: number },
  opts?: { fillOnly?: boolean; strokeReveal?: boolean },
): string {
  const byId = scene.geometries
  const idSet = new Set(geometryIds)
  const fillOnly = opts?.fillOnly === true
  const strokeReveal = opts?.strokeReveal !== false
  return inkItems
    .filter((item) => idSet.has(item.geometryId))
    .map((item) => {
      const g = byId[item.geometryId]
      if (!g) return ''
      const mat = scene.materials[item.materialId]
      const fill = (mat?.color as string) ?? '#111'
      const op = (mat?.opacity as number) ?? 1
      // Signature SVG photos are filled artwork — pen stroke attrs draw a contour
      // ring that shows up as "lines around the signature" in video export.
      const attrs = fillOnly
        ? `fill="${fill}" fill-opacity="${op}"`
        : penPathAttrs(
            {
              ...style,
              gloss: mat?.gloss ?? style.gloss,
              grain: mat?.grain ?? style.grain,
            },
            fill,
            op,
          )
      const isReal = g.kind === 'glyph' && g.glyphId >= 0
      const di = isReal ? glyphIndexStart.value++ : -1
      // Bounds center (not transform.e/f) — SVG signature strokes share one
      // scale transform; centers preserve left-to-right Write order.
      const cx =
        (g.bounds.x as number) + (g.bounds.width as number) / 2
      const cy =
        (g.bounds.y as number) + (g.bounds.height as number) / 2
      const gw = Math.max(1, g.bounds.width as number)
      const role = (g.kind === 'glyph' && g.role) ? g.role : 'letter'
      const lineIdx =
        g.kind === 'glyph' && typeof g.lineIndex === 'number' && Number.isFinite(g.lineIndex)
          ? Math.max(0, Math.floor(g.lineIndex))
          : 0
      const revealAttr = strokeReveal ? '' : ' data-stroke-reveal="0"'
      const dataAttr = `data-glyph-index="${di}" data-line-index="${lineIdx}" data-role="${role}" data-ink-glyph="1"${revealAttr} data-x="${cx.toFixed(2)}" data-y="${cy.toFixed(2)}" data-w="${gw.toFixed(2)}" class="ink-glyph"`
      if (!fillOnly && style.nibType === 'calligraphy') {
        const angle = (style.angleDeg * Math.PI) / 180
        const ox = Math.cos(angle) * style.strokeWidth * 0.35
        const oy = Math.sin(angle) * style.strokeWidth * 0.35
        return `<g transform="${affineToSvg(g.transform)}" ${dataAttr}>
          <path d="${g.path}" ${attrs.replace(/style="[^"]*"/, '')} transform="translate(${ox} ${oy})" opacity="0.55"/>
          <path d="${g.path}" ${attrs.replace(/style="[^"]*"/, '')}/>
        </g>`
      }
      return `<path d="${g.path}" transform="${affineToSvg(g.transform)}" ${attrs} ${dataAttr}/>`
    })
    .join('\n')
}

export function groupTransform(
  bt: { xPt: number; yPt: number; scale: number; rotationDeg: number },
  bounds: { x: number; y: number; width: number; height: number },
): string {
  const ox = bounds.x + bounds.width / 2
  const oy = bounds.y + bounds.height / 2
  const angle = bt.rotationDeg ?? 0
  return [
    `translate(${bt.xPt} ${bt.yPt})`,
    `translate(${ox} ${oy})`,
    `rotate(${angle})`,
    `scale(${bt.scale})`,
    `translate(${-ox} ${-oy})`,
  ].join(' ')
}

/** CSS transform for HTML overlay chrome — pivot is relative to the bounds box origin. */
export function groupTransformCss(
  bt: { xPt: number; yPt: number; scale: number; rotationDeg: number },
  bounds: { x: number; y: number; width: number; height: number },
): string {
  const ox = bounds.width / 2
  const oy = bounds.height / 2
  const angle = bt.rotationDeg ?? 0
  return [
    `translate(${bt.xPt}px, ${bt.yPt}px)`,
    `translate(${ox}px, ${oy}px)`,
    `rotate(${angle}deg)`,
    `scale(${bt.scale})`,
    `translate(${-ox}px, ${-oy}px)`,
  ].join(' ')
}

/** Keep SVG ink groups aligned with the selection chrome during live transform edits. */
function findInkGroup(host: HTMLElement, blockId: string): SVGGElement | null {
  const scoped =
    (host.querySelector(`[data-block-id="${CSS.escape(blockId)}"]`) as SVGGElement | null) ??
    (host.querySelector(`#ink-${CSS.escape(blockId)}`) as SVGGElement | null)
  if (scoped) return scoped
  if (typeof document !== 'undefined') {
    return document.getElementById(`ink-${blockId}`) as SVGGElement | null
  }
  return null
}

/**
 * Apply the SAME CSS transform model as the HTML selection chrome.
 * SVG presentation `transform` attributes use a different pivot space than
 * absolutely-positioned overlay divs — CSS `transform-box: fill-box` makes
 * the ink group behave like the overlay (origin at ink top-left).
 */
export function syncInkGroupTransforms(
  host: HTMLElement,
  blocks: Array<{ id: string; blockTransform: { xPt: number; yPt: number; scale: number; rotationDeg: number } }>,
  boundsMap: Record<string, { x: number; y: number; width: number; height: number }>,
  fallbackBounds: { x: number; y: number; width: number; height: number },
): void {
  const applyCss = (el: SVGGElement, bt: { xPt: number; yPt: number; scale: number; rotationDeg: number }, bounds: { x: number; y: number; width: number; height: number }) => {
    el.removeAttribute('transform')
    el.style.transformBox = 'fill-box'
    el.style.transformOrigin = '0 0'
    el.style.transform = groupTransformCss(bt, bounds)
  }

  for (const block of blocks) {
    const el = findInkGroup(host, block.id)
    if (!el) continue
    const bounds = boundsMap[block.id] ?? fallbackBounds
    applyCss(el, block.blockTransform, bounds)
  }
  const legacy = host.querySelector('#ink[data-editor-block="true"]') as SVGGElement | null
  if (legacy && blocks.length === 1) {
    const block = blocks[0]!
    const bounds = boundsMap[block.id] ?? fallbackBounds
    applyCss(legacy, block.blockTransform, bounds)
  }
}

/** Measure untransformed ink bounds from live SVG (authoritative for chrome alignment). */
export function measureInkGroupBounds(
  host: HTMLElement,
  blockIds: string[],
): Record<string, { x: number; y: number; width: number; height: number }> {
  const out: Record<string, { x: number; y: number; width: number; height: number }> = {}
  for (const id of blockIds) {
    const el = findInkGroup(host, id)
    if (!el) continue
    const prevAttr = el.getAttribute('transform')
    const prevStyle = el.style.transform
    const prevBox = el.style.transformBox
    const prevOrigin = el.style.transformOrigin
    el.removeAttribute('transform')
    el.style.transform = 'none'
    el.style.transformBox = ''
    el.style.transformOrigin = ''
    try {
      const bb = el.getBBox()
      if (Number.isFinite(bb.x) && bb.width > 0 && bb.height > 0) {
        out[id] = {
          x: bb.x,
          y: bb.y,
          width: Math.max(24, bb.width),
          height: Math.max(16, bb.height),
        }
      }
    } catch {
      /* element not rendered yet */
    }
    if (prevAttr != null) el.setAttribute('transform', prevAttr)
    else el.removeAttribute('transform')
    el.style.transform = prevStyle
    el.style.transformBox = prevBox
    el.style.transformOrigin = prevOrigin
  }
  return out
}

function buildInk(scene: DocumentScene): string {
  const style = scene.inkStyle
  const glyphIndex = { value: 0 }

  const groups = scene.inkGroups?.length ? scene.inkGroups : null

  if (groups) {
    // Assign glyph indices in document order (Write animation), paint by z-index.
    // Each block gets only its own effect filter — never a merged stack from all layers.
    const withPaths = groups.map((grp) => {
      const inkTransform = groupTransform(grp.blockTransform, grp.inkBounds)
      const hasFx = grp.filterIds.length > 0
      const groupFilter = hasFx ? ` filter="url(#inkEffects-${grp.blockId})"` : ''
      const content = buildInkGroupContent(scene, grp, style, glyphIndex)
      return {
        zIndex: grp.zIndex,
        markup: `<g id="ink-${grp.blockId}" data-block-id="${grp.blockId}" data-block-type="${grp.blockType}" data-z-index="${grp.zIndex}" data-write-dir="${grp.writeDir ?? 'rtl'}" data-editor-block="true" transform="${inkTransform}"${groupFilter}>${content}</g>`,
      }
    })
    return [...withPaths]
      .sort((a, b) => a.zIndex - b.zIndex)
      .map((g) => g.markup)
      .join('\n')
  }

  // Legacy flat ink fallback
  const hasFx = scene.defs.filters.length > 0
  const groupFilter = hasFx ? ` filter="url(#inkEffects)"` : ''
  const paths = buildGroupPaths(
    scene,
    Object.keys(scene.geometries),
    scene.ink,
    style,
    glyphIndex,
  )
  const bt = scene.meta.blockTransform
  const bounds = scene.meta.inkBounds
  const inkTransform = groupTransform(bt, bounds)
  return `<g id="ink" data-editor-block="true" transform="${inkTransform}"${groupFilter}>${paths}</g>`
}

function buildInkGroupContent(
  scene: DocumentScene,
  grp: NonNullable<DocumentScene['inkGroups']>[number],
  style: InkStyle,
  glyphIndex: { value: number },
): string {
  if (grp.image?.href) {
    const di = glyphIndex.value++
    const op = Math.max(0, Math.min(1, grp.image.opacity ?? 1))
    return `<image href="${escapeXml(grp.image.href)}" x="0" y="0" width="${grp.image.width}" height="${grp.image.height}" preserveAspectRatio="xMidYMid meet" opacity="${op}" data-glyph-index="${di}" data-line-index="0" data-ink-glyph="1" data-ink-image="1" data-stroke-reveal="0" data-x="${(grp.image.width / 2).toFixed(2)}" data-y="${(grp.image.height / 2).toFixed(2)}" data-w="${grp.image.width.toFixed(2)}" class="ink-glyph"/>`
  }
  const isSignature = grp.blockType === 'signature'
  const groupStyle = { ...(grp.inkStyle ?? style), strokeWidth: grp.strokeWidth }
  return buildGroupPaths(scene, grp.geometryIds, grp.ink, groupStyle, glyphIndex, {
    fillOnly: isSignature,
    strokeReveal: !isSignature,
  })
}

function buildEditorInkLayers(scene: DocumentScene): import('@/lib/rendering/RenderContext').InkEditorLayer[] {
  const style = scene.inkStyle
  const groups = scene.inkGroups ?? []
  const glyphIndex = { value: 0 }
  // Stable document-order glyph indices (match full SVG / write animation)
  const ordered = [...groups].sort((a, b) => {
    const az = a.zIndex
    const bz = b.zIndex
    return az - bz
  })
  // First pass: assign indices in document order of inkGroups (not paint order)
  const contentById = new Map<string, string>()
  for (const grp of groups) {
    contentById.set(grp.blockId, buildInkGroupContent(scene, grp, style, glyphIndex))
  }
  return ordered.map((grp) => {
    const hasFx = grp.filterIds.length > 0
    const groupFilter = hasFx ? ` filter="url(#inkEffects-${grp.blockId})"` : ''
    const content = contentById.get(grp.blockId) ?? ''
    const inner = `<g id="ink-${grp.blockId}" data-block-id="${grp.blockId}" data-block-type="${grp.blockType}" data-z-index="${grp.zIndex}" data-write-dir="${grp.writeDir ?? 'rtl'}" data-editor-block="true"${groupFilter}>${content}</g>`
    return {
      blockId: grp.blockId,
      blockType: grp.blockType,
      writeDir: (grp.writeDir ?? 'rtl') as 'rtl' | 'ltr',
      zIndex: grp.zIndex,
      bounds: { ...grp.inkBounds },
      innerMarkup: inner,
    }
  })
}

export const SvgRenderer: Renderer = {
  id: 'svg',
  capabilities: SVG_CAPABILITIES,
  render(ctx: RenderContext, scene: DocumentScene): RenderOutput {
    const t0 = nowMs()
    const w = scene.meta.widthPt as number
    const h = scene.meta.heightPt as number
    const opacity = scene.meta.opacity
    const defs = buildFilterDefs(scene)
    const paper = buildPaper(scene)
    const markup = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>${defs}</defs>
  <g opacity="${opacity}">
    ${paper}
    ${buildInk(scene)}
  </g>
</svg>`
    const paperMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>${defs}</defs>
  <g opacity="${opacity}">${paper}</g>
</svg>`
    const inkLayers = buildEditorInkLayers(scene)
    ctx.diagnostics.record('svg', nowMs() - t0)
    return {
      kind: 'svg',
      markup,
      paperMarkup,
      defsMarkup: defs,
      inkLayers,
      widthPt: w,
      heightPt: h,
    }
  },
}

export function getDefaultRenderer(): Renderer {
  return SvgRenderer
}
