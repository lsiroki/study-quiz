/**
 * Photos are scaled down in the browser before they are saved and sent to Gemini (D-27): the long
 * side to at most `MAX_SIDE` pixels, as JPEG, which keeps a page readable at a few hundred KB.
 */
export const MAX_SIDE = 2000
export const JPEG_QUALITY = 0.85

/** The size an image of `width` × `height` is scaled to; never scaled up. */
export function fitWithin(width: number, height: number, maxSide: number = MAX_SIDE): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= maxSide) return { width, height }
  const scale = maxSide / longest
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export class UnreadableImageError extends Error {
  constructor(name: string) {
    super(`Unreadable image: ${name}`)
    this.name = 'UnreadableImageError'
  }
}

/** Scales a photo to `MAX_SIDE` and encodes it as JPEG (also when it was small already). */
export async function scaleImage(file: Blob, name = 'image'): Promise<Blob> {
  const image = await decode(file).catch(() => {
    throw new UnreadableImageError(name)
  })
  try {
    const { width, height } = fitWithin(image.width, image.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new UnreadableImageError(name)
    // A transparent PNG would turn black as JPEG.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(image.source, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new UnreadableImageError(name))), 'image/jpeg', JPEG_QUALITY),
    )
  } finally {
    image.close()
  }
}

interface Decoded {
  source: CanvasImageSource
  width: number
  height: number
  close(): void
}

/** The image, turned upright as its EXIF data says (a phone photo taken sideways). */
async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // Some browsers decode more through <img> (older Safari); try that next.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}
