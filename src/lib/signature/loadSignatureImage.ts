import type { SignatureImageMime } from '@/lib/document'
import { DEFAULT_SIGNATURE_IMAGE_WIDTH_PT } from '@/lib/document'

export type LoadedSignatureImage = {
  imageUrl: string
  imageMime: SignatureImageMime
  imageNaturalWidth: number
  imageNaturalHeight: number
  imageWidthPt: number
}

function mimeFromFile(file: File): SignatureImageMime | null {
  const t = (file.type || '').toLowerCase()
  if (t === 'image/png' || t === 'image/jpeg' || t === 'image/webp' || t === 'image/svg+xml') {
    return t
  }
  const name = file.name.toLowerCase()
  if (name.endsWith('.png')) return 'image/png'
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg'
  if (name.endsWith('.webp')) return 'image/webp'
  if (name.endsWith('.svg')) return 'image/svg+xml'
  return null
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

function probeImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () =>
      resolve({
        width: Math.max(1, img.naturalWidth || img.width || 1),
        height: Math.max(1, img.naturalHeight || img.height || 1),
      })
    img.onerror = () => reject(new Error('Could not decode signature image'))
    img.src = dataUrl
  })
}

/** Read PNG / JPG / WebP / SVG into a persistable data URL + natural size. */
export async function loadSignatureImageFile(
  file: File,
): Promise<LoadedSignatureImage> {
  const mime = mimeFromFile(file)
  if (!mime) {
    throw new Error('Use a PNG, JPG, WebP, or SVG signature image')
  }
  const imageUrl = await readAsDataUrl(file)
  if (!imageUrl.startsWith('data:')) {
    throw new Error('Failed to encode signature image')
  }
  const size = await probeImageSize(imageUrl)
  return {
    imageUrl,
    imageMime: mime,
    imageNaturalWidth: size.width,
    imageNaturalHeight: size.height,
    imageWidthPt: DEFAULT_SIGNATURE_IMAGE_WIDTH_PT,
  }
}
