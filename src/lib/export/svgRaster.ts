/** Shared helpers for high-quality SVG → canvas export (photo + video). */

import type { DocumentScene } from '@/types/SceneGraph'
import { color } from '@/lib/units'

/** Matches paper texture opacity in SvgRenderer.buildPaper. */
export const PAPER_TEXTURE_OPACITY = 0.92

/** Omit nested paper texture so export can draw it at full canvas resolution. */
export function stripPaperTexture(scene: DocumentScene): DocumentScene {
  if (!scene.paper.textureUrl) return scene
  return {
    ...scene,
    // Transparent base so the canvas-drawn texture shows through the SVG paper layer.
    paper: { ...scene.paper, textureUrl: null, baseColor: color('transparent') },
  }
}

/** Set SVG width/height to target pixels; keep viewBox in page units. */
export function setSvgPixelSize(markup: string, width: number, height: number): string {
  return markup.replace(/<svg\b([^>]*)>/, (_m, attrs: string) => {
    const cleaned = String(attrs)
      .replace(/\swidth="[^"]*"/g, '')
      .replace(/\sheight="[^"]*"/g, '')
    return `<svg${cleaned} width="${width}" height="${height}">`
  })
}

export function loadHtmlImage(url: string, signal?: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const onAbort = () => {
      reject(new DOMException('Export cancelled', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    img.onload = () => {
      signal?.removeEventListener('abort', onAbort)
      resolve(img)
    }
    img.onerror = () => {
      signal?.removeEventListener('abort', onAbort)
      reject(new Error('Failed to load image for export'))
    }
    // blob: and data: are same-origin; avoid CORS taint on canvas exports
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous'
    }
    img.src = url
  })
}

/** Object-fit: cover — same as SVG preserveAspectRatio="xMidYMid slice". */
export function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  destW: number,
  destH: number,
  opacity = 1,
) {
  const iw =
    'naturalWidth' in img
      ? Math.max(1, (img as HTMLImageElement).naturalWidth || (img as HTMLImageElement).width || 1)
      : destW
  const ih =
    'naturalHeight' in img
      ? Math.max(1, (img as HTMLImageElement).naturalHeight || (img as HTMLImageElement).height || 1)
      : destH
  const scale = Math.max(destW / iw, destH / ih)
  const sw = destW / scale
  const sh = destH / scale
  const sx = (iw - sw) / 2
  const sy = (ih - sh) / 2
  ctx.save()
  ctx.globalAlpha = opacity
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, destW, destH)
  ctx.restore()
}

export async function loadSvgAsImage(
  markup: string,
  signal?: AbortSignal,
): Promise<HTMLImageElement> {
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError')
  }
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    return await loadHtmlImage(url, signal)
  } finally {
    URL.revokeObjectURL(url)
  }
}
