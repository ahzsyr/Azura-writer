/**
 * Extract drawable path geometries from an uploaded SVG signature data URL
 * so Writing Motion + Effects + multi-glyph Write can run like typed ink.
 */

import type { GlyphGeometry } from '@/types/SceneGraph'
import { identityAffine } from '@/types/SceneGraph'
import { pt } from '@/lib/units'

export const MAX_SVG_SIGNATURE_PATHS = 400

export type SvgSignatureParseResult = {
  geometries: GlyphGeometry[]
  pathCount: number
}

function decodeSvgDataUrl(imageUrl: string): string | null {
  if (!imageUrl.startsWith('data:image/svg+xml')) return null
  const comma = imageUrl.indexOf(',')
  if (comma < 0) return null
  const meta = imageUrl.slice(5, comma) // after "data:"
  const payload = imageUrl.slice(comma + 1)
  try {
    if (/;base64/i.test(meta)) {
      if (typeof atob === 'function') {
        return atob(payload)
      }
      // Node / Vitest
      return Buffer.from(payload, 'base64').toString('utf8')
    }
    return decodeURIComponent(payload)
  } catch {
    return null
  }
}

function extractNumbers(d: string): number[] {
  const out: number[] = []
  const re = /[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g
  let m: RegExpExecArray | null
  while ((m = re.exec(d))) {
    const n = Number(m[0])
    if (Number.isFinite(n)) out.push(n)
  }
  return out
}

/** Rough axis-aligned bbox from path/poly coordinate numbers. */
export function estimatePathBBox(d: string): {
  x1: number
  y1: number
  x2: number
  y2: number
} | null {
  const nums = extractNumbers(d)
  if (nums.length < 2) return null
  let x1 = Infinity
  let y1 = Infinity
  let x2 = -Infinity
  let y2 = -Infinity
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = nums[i]!
    const y = nums[i + 1]!
    x1 = Math.min(x1, x)
    y1 = Math.min(y1, y)
    x2 = Math.max(x2, x)
    y2 = Math.max(y2, y)
  }
  if (!Number.isFinite(x1) || !Number.isFinite(y1)) return null
  if (x2 <= x1) x2 = x1 + 1
  if (y2 <= y1) y2 = y1 + 1
  return { x1, y1, x2, y2 }
}

function pointsToPathD(points: string, close: boolean): string | null {
  const nums = extractNumbers(points)
  if (nums.length < 4) return null
  const parts: string[] = ['M', String(nums[0]), String(nums[1])]
  for (let i = 2; i + 1 < nums.length; i += 2) {
    parts.push('L', String(nums[i]), String(nums[i + 1]))
  }
  if (close) parts.push('Z')
  return parts.join(' ')
}

type RawPath = { d: string; bbox: { x1: number; y1: number; x2: number; y2: number } }

function collectPathsFromDom(svgText: string): RawPath[] {
  if (typeof DOMParser === 'undefined') return []
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
  if (doc.querySelector('parsererror')) return []
  const out: RawPath[] = []

  for (const el of Array.from(doc.querySelectorAll('path'))) {
    const d = (el.getAttribute('d') || '').trim()
    if (!d) continue
    const bbox = estimatePathBBox(d)
    if (!bbox) continue
    out.push({ d, bbox })
    if (out.length >= MAX_SVG_SIGNATURE_PATHS) break
  }

  if (out.length < MAX_SVG_SIGNATURE_PATHS) {
    for (const el of Array.from(doc.querySelectorAll('polygon'))) {
      const d = pointsToPathD(el.getAttribute('points') || '', true)
      if (!d) continue
      const bbox = estimatePathBBox(d)
      if (!bbox) continue
      out.push({ d, bbox })
      if (out.length >= MAX_SVG_SIGNATURE_PATHS) break
    }
  }

  if (out.length < MAX_SVG_SIGNATURE_PATHS) {
    for (const el of Array.from(doc.querySelectorAll('polyline'))) {
      const d = pointsToPathD(el.getAttribute('points') || '', false)
      if (!d) continue
      const bbox = estimatePathBBox(d)
      if (!bbox) continue
      out.push({ d, bbox })
      if (out.length >= MAX_SVG_SIGNATURE_PATHS) break
    }
  }

  return out
}

/** Regex fallback when DOMParser is unavailable (Node without jsdom). */
function collectPathsFromText(svgText: string): RawPath[] {
  const out: RawPath[] = []
  const pathRe = /<path\b[^>]*\bd\s*=\s*["']([^"']+)["'][^>]*>/gi
  let m: RegExpExecArray | null
  while ((m = pathRe.exec(svgText)) && out.length < MAX_SVG_SIGNATURE_PATHS) {
    const d = m[1]!.trim()
    const bbox = estimatePathBBox(d)
    if (!bbox) continue
    out.push({ d, bbox })
  }
  return out
}

/**
 * Parse an SVG signature data URL into glyph geometries fitted into target pt size.
 * Returns null when the SVG has no usable paths or cannot be decoded.
 */
export function parseSvgSignaturePaths(
  imageUrl: string,
  target: { widthPt: number; heightPt: number },
): SvgSignatureParseResult | null {
  const svgText = decodeSvgDataUrl(imageUrl)
  if (!svgText || !svgText.includes('<')) return null

  let raw = collectPathsFromDom(svgText)
  if (!raw.length) raw = collectPathsFromText(svgText)
  if (!raw.length) return null
  if (raw.length > MAX_SVG_SIGNATURE_PATHS) {
    raw = raw.slice(0, MAX_SVG_SIGNATURE_PATHS)
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of raw) {
    minX = Math.min(minX, p.bbox.x1)
    minY = Math.min(minY, p.bbox.y1)
    maxX = Math.max(maxX, p.bbox.x2)
    maxY = Math.max(maxY, p.bbox.y2)
  }
  const bw = Math.max(1, maxX - minX)
  const bh = Math.max(1, maxY - minY)
  const tw = Math.max(1, target.widthPt)
  const th = Math.max(1, target.heightPt)
  const scale = Math.min(tw / bw, th / bh)
  const ox = (tw - bw * scale) / 2 - minX * scale
  const oy = (th - bh * scale) / 2 - minY * scale

  // Writing order: top-to-bottom, then left-to-right (LTR signatures).
  const ordered = [...raw].sort((a, b) => {
    const ay = (a.bbox.y1 + a.bbox.y2) / 2
    const by = (b.bbox.y1 + b.bbox.y2) / 2
    if (Math.abs(ay - by) > 4) return ay - by
    const ax = (a.bbox.x1 + a.bbox.x2) / 2
    const bx = (b.bbox.x1 + b.bbox.x2) / 2
    return ax - bx
  })

  const geometries: GlyphGeometry[] = ordered.map((p, i) => {
    const { x1, y1, x2, y2 } = p.bbox
    const w = Math.max(1, x2 - x1)
    const h = Math.max(1, y2 - y1)
    return {
      id: `sigpath-${i}`,
      kind: 'glyph',
      path: p.d,
      transform: {
        ...identityAffine(),
        a: scale,
        d: scale,
        e: ox,
        f: oy,
      },
      bounds: {
        x: pt(x1 * scale + ox),
        y: pt(y1 * scale + oy),
        width: pt(w * scale),
        height: pt(h * scale),
      },
      localBBox: { x1, y1, x2, y2 },
      glyphId: i,
      cluster: i,
      role: 'letter',
    }
  })

  return { geometries, pathCount: geometries.length }
}
