import type { DocumentScene } from '@/types/SceneGraph'
import type { RenderContext } from '@/lib/rendering/RenderContext'
import { SvgRenderer } from '@/lib/rendering/SvgRenderer'
import { PDFDocument, degrees, rgb } from 'pdf-lib'
import { nowMs } from '@/lib/diagnostics/DiagnosticsService'
import type { SceneInkGroup } from '@/types/SceneGraph'
import {
  PAPER_TEXTURE_OPACITY,
  drawImageCover,
  loadHtmlImage,
  loadSvgAsImage,
  setSvgPixelSize,
  stripPaperTexture,
} from '@/lib/export/svgRaster'

async function dataUrlToBytes(dataUrl: string): Promise<{
  bytes: Uint8Array
  mime: string
}> {
  const res = await fetch(dataUrl)
  const mime = res.headers.get('content-type') || 'image/png'
  const buf = await res.arrayBuffer()
  return { bytes: new Uint8Array(buf), mime }
}

/** Rasterize SVG (or any drawable) data URL to PNG bytes for pdf-lib. */
async function rasterizeDataUrlToPng(dataUrl: string): Promise<Uint8Array> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Failed to decode signature image'))
    image.src = dataUrl
  })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, img.naturalWidth || img.width)
  canvas.height = Math.max(1, img.naturalHeight || img.height)
  const c2d = canvas.getContext('2d')
  if (!c2d) throw new Error('Canvas unavailable')
  c2d.drawImage(img, 0, 0)
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))),
      'image/png',
    )
  })
  return new Uint8Array(await blob.arrayBuffer())
}

async function drawInkGroupImages(
  pdf: PDFDocument,
  page: ReturnType<PDFDocument['addPage']>,
  groups: SceneInkGroup[],
  pageHeight: number,
) {
  for (const grp of groups) {
    if (!grp.image?.href) continue
    const href = grp.image.href
    const mimeHint = (grp.image.mime || '').toLowerCase()
    let embedded
    try {
      if (mimeHint.includes('svg') || href.startsWith('data:image/svg')) {
        const pngBytes = await rasterizeDataUrlToPng(href)
        embedded = await pdf.embedPng(pngBytes)
      } else {
        const { bytes, mime } = await dataUrlToBytes(href)
        if (mime.includes('png') || href.includes('image/png')) {
          embedded = await pdf.embedPng(bytes)
        } else if (
          mime.includes('jpeg') ||
          mime.includes('jpg') ||
          href.includes('image/jpeg')
        ) {
          embedded = await pdf.embedJpg(bytes)
        } else {
          const pngBytes = await rasterizeDataUrlToPng(href)
          embedded = await pdf.embedPng(pngBytes)
        }
      }
    } catch {
      continue
    }
    const bt = grp.blockTransform
    const b = grp.inkBounds
    const drawW = b.width * bt.scale
    const drawH = b.height * bt.scale
    const cx = bt.xPt + b.x + b.width / 2
    const cy = bt.yPt + b.y + b.height / 2
    const pdfX = cx - drawW / 2
    const pdfY = pageHeight - cy - drawH / 2
    page.drawImage(embedded, {
      x: pdfX,
      y: pdfY,
      width: drawW,
      height: drawH,
      rotate: degrees(bt.rotationDeg ?? 0),
      opacity: Math.max(0, Math.min(1, grp.image.opacity ?? 1)),
    })
  }
}

export type ExportFormat = 'svg' | 'pdf' | 'png' | 'jpg'
export type ExportOptions = {
  format: ExportFormat
  dpi?: number
  quality?: number
}

export interface Exporter {
  id: string
  export(ctx: RenderContext, scene: DocumentScene, options: ExportOptions): Promise<Blob>
}

function parsePathToPdfOps(
  path: string,
  pageHeight: number,
  transform: { a: number; b: number; c: number; d: number; e: number; f: number },
): Array<{ op: string; args: number[] }> {
  // Minimal SVG path → PDF-ish line/curve approximation via transform then y-flip
  const ops: Array<{ op: string; args: number[] }> = []
  const apply = (x: number, y: number) => {
    const tx = transform.a * x + transform.c * y + transform.e
    const ty = transform.b * x + transform.d * y + transform.f
    return { x: tx, y: pageHeight - ty }
  }
  const re = /([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g
  let match: RegExpExecArray | null
  let cx = 0
  let cy = 0
  while ((match = re.exec(path))) {
    const cmd = match[1]
    const nums = match[2]
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number)
    if (cmd === 'M' || cmd === 'm') {
      for (let i = 0; i < nums.length; i += 2) {
        if (cmd === 'm') {
          cx += nums[i]
          cy += nums[i + 1]
        } else {
          cx = nums[i]
          cy = nums[i + 1]
        }
        const p = apply(cx, cy)
        ops.push({ op: i === 0 ? 'move' : 'line', args: [p.x, p.y] })
      }
    } else if (cmd === 'L' || cmd === 'l') {
      for (let i = 0; i < nums.length; i += 2) {
        if (cmd === 'l') {
          cx += nums[i]
          cy += nums[i + 1]
        } else {
          cx = nums[i]
          cy = nums[i + 1]
        }
        const p = apply(cx, cy)
        ops.push({ op: 'line', args: [p.x, p.y] })
      }
    } else if (cmd === 'C' || cmd === 'c') {
      for (let i = 0; i + 5 < nums.length; i += 6) {
        let x1 = nums[i]
        let y1 = nums[i + 1]
        let x2 = nums[i + 2]
        let y2 = nums[i + 3]
        let x = nums[i + 4]
        let y = nums[i + 5]
        if (cmd === 'c') {
          x1 += cx
          y1 += cy
          x2 += cx
          y2 += cy
          x += cx
          y += cy
        }
        const p1 = apply(x1, y1)
        const p2 = apply(x2, y2)
        const p = apply(x, y)
        ops.push({ op: 'cubic', args: [p1.x, p1.y, p2.x, p2.y, p.x, p.y] })
        cx = x
        cy = y
      }
    } else if (cmd === 'Q' || cmd === 'q') {
      for (let i = 0; i + 3 < nums.length; i += 4) {
        let x1 = nums[i]
        let y1 = nums[i + 1]
        let x = nums[i + 2]
        let y = nums[i + 3]
        if (cmd === 'q') {
          x1 += cx
          y1 += cy
          x += cx
          y += cy
        }
        // Convert quadratic to cubic
        const c1x = cx + (2 / 3) * (x1 - cx)
        const c1y = cy + (2 / 3) * (y1 - cy)
        const c2x = x + (2 / 3) * (x1 - x)
        const c2y = y + (2 / 3) * (y1 - y)
        const p1 = apply(c1x, c1y)
        const p2 = apply(c2x, c2y)
        const p = apply(x, y)
        ops.push({ op: 'cubic', args: [p1.x, p1.y, p2.x, p2.y, p.x, p.y] })
        cx = x
        cy = y
      }
    } else if (cmd === 'Z' || cmd === 'z') {
      ops.push({ op: 'close', args: [] })
    }
  }
  return ops
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 }
}

export const SvgExporter: Exporter = {
  id: 'svg',
  async export(ctx, scene) {
    const t0 = nowMs()
    const out = SvgRenderer.render(ctx, scene)
    ctx.diagnostics.record('export-svg', nowMs() - t0)
    ctx.diagnostics.setMetric('lastExportBytes', out.markup.length)
    return new Blob([out.markup], { type: 'image/svg+xml;charset=utf-8' })
  },
}

export const PdfExporter: Exporter = {
  id: 'pdf',
  async export(ctx, scene) {
    const t0 = nowMs()
    const w = scene.meta.widthPt as number
    const h = scene.meta.heightPt as number
    const pdf = await PDFDocument.create()
    const page = pdf.addPage([w, h])
    const bg = hexToRgb(scene.paper.baseColor as string)
    page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(bg.r, bg.g, bg.b) })

    // Pattern lines (vector)
    const spacing = scene.paper.patternSpacingPt ?? 28
    if (scene.paper.pattern === 'lined' || scene.paper.pattern === 'exam' || scene.paper.pattern === 'grid') {
      const pc = hexToRgb((scene.paper.patternColor as string) ?? '#cbd5e1')
      for (let y = spacing; y < h; y += spacing) {
        page.drawLine({
          start: { x: 0, y: h - y },
          end: { x: w, y: h - y },
          thickness: 0.5,
          color: rgb(pc.r, pc.g, pc.b),
        })
      }
    }

    for (const item of scene.ink) {
      const g = scene.geometries[item.geometryId]
      const mat = scene.materials[item.materialId]
      if (!g) continue
      const c = hexToRgb((mat?.color as string) ?? '#111')
      const ops = parsePathToPdfOps(g.path, h, g.transform)
      // pdf-lib doesn't expose raw path builder easily — approximate with drawSvgPath if available,
      // else sample as connected segments via drawLine
      let last: { x: number; y: number } | null = null
      for (const op of ops) {
        if (op.op === 'move') {
          last = { x: op.args[0], y: op.args[1] }
        } else if (op.op === 'line' && last) {
          page.drawLine({
            start: last,
            end: { x: op.args[0], y: op.args[1] },
            thickness: 0.7,
            color: rgb(c.r, c.g, c.b),
            opacity: (mat?.opacity as number) ?? 1,
          })
          last = { x: op.args[0], y: op.args[1] }
        } else if (op.op === 'cubic' && last) {
          // Flatten cubic into segments
          const [x1, y1, x2, y2, x, y] = op.args
          const steps = 6
          for (let i = 1; i <= steps; i++) {
            const t = i / steps
            const u = 1 - t
            const nx: number =
              u * u * u * last.x +
              3 * u * u * t * x1 +
              3 * u * t * t * x2 +
              t * t * t * x
            const ny: number =
              u * u * u * last.y +
              3 * u * u * t * y1 +
              3 * u * t * t * y2 +
              t * t * t * y
            page.drawLine({
              start: last,
              end: { x: nx, y: ny },
              thickness: 0.7,
              color: rgb(c.r, c.g, c.b),
              opacity: (mat?.opacity as number) ?? 1,
            })
            last = { x: nx, y: ny }
          }
        }
      }
    }

    if (scene.inkGroups?.length) {
      await drawInkGroupImages(pdf, page, scene.inkGroups, h)
    }

    const bytes = await pdf.save()
    ctx.diagnostics.record('export-pdf', nowMs() - t0)
    ctx.diagnostics.setMetric('lastExportBytes', bytes.byteLength)
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
  },
}

export const RasterExporter: Exporter = {
  id: 'raster',
  async export(ctx, scene, options) {
    const t0 = nowMs()
    const dpi = options.dpi ?? 300
    const textureUrl = scene.paper.textureUrl ?? null
    const baseColor = scene.paper.baseColor || '#ffffff'
    // Nested <image> in SVG-as-<img> is blocked/low-res; draw texture on canvas instead.
    const svgOut = SvgRenderer.render(ctx, stripPaperTexture(scene))
    const scale = dpi / 72
    const width = Math.round(svgOut.widthPt * scale)
    const height = Math.round(svgOut.heightPt * scale)
    const markup = setSvgPixelSize(svgOut.markup, width, height)
    const img = await loadSvgAsImage(markup)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const c2d = canvas.getContext('2d')!
    c2d.fillStyle = baseColor
    c2d.fillRect(0, 0, width, height)
    if (textureUrl) {
      const texture = await loadHtmlImage(textureUrl)
      drawImageCover(c2d, texture, width, height, PAPER_TEXTURE_OPACITY)
    }
    c2d.drawImage(img, 0, 0, width, height)
    const mime = options.format === 'jpg' ? 'image/jpeg' : 'image/png'
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
        mime,
        options.quality ?? 0.92,
      )
    })
    ctx.diagnostics.record('export-raster', nowMs() - t0)
    ctx.diagnostics.setMetric('lastExportBytes', blob.size)
    return blob
  },
}

export async function exportScene(
  ctx: RenderContext,
  scene: DocumentScene,
  options: ExportOptions,
): Promise<Blob> {
  if (options.format === 'svg') return SvgExporter.export(ctx, scene, options)
  if (options.format === 'pdf') return PdfExporter.export(ctx, scene, options)
  return RasterExporter.export(ctx, scene, options)
}

export { exportBookPdf, type BookPdfOptions } from './bookPdf'

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
