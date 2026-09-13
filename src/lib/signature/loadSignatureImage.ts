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

const ACCEPT =
  'image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg'

/** Open a hidden file picker and load the chosen signature image. */
export function pickSignatureImageFile(): Promise<LoadedSignatureImage | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = ACCEPT
    input.style.display = 'none'
    const cleanup = () => {
      input.remove()
    }
    input.onchange = async () => {
      const file = input.files?.[0]
      cleanup()
      if (!file) {
        resolve(null)
        return
      }
      try {
        resolve(await loadSignatureImageFile(file))
      } catch (err) {
        console.error(err)
        window.alert(err instanceof Error ? err.message : 'Could not load signature image')
        resolve(null)
      }
    }
    // Cancel without change — resolve null on next tick if still mounted
    input.addEventListener('cancel', () => {
      cleanup()
      resolve(null)
    })
    document.body.appendChild(input)
    input.click()
  })
}

/** Apply a dropped/selected File onto a signature block via the store updater. */
export async function applySignatureImageFile(
  file: File,
  update: (loaded: LoadedSignatureImage) => void,
): Promise<boolean> {
  try {
    update(await loadSignatureImageFile(file))
    return true
  } catch (err) {
    console.error(err)
    window.alert(err instanceof Error ? err.message : 'Could not load signature image')
    return false
  }
}
