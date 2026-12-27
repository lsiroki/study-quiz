import { MAX_BATCH_BYTES } from '../ai/batches'
import type { MaterialInput } from '../storage/Store'
import { scaleImage } from './images'

/**
 * The pages of one upload as the child or parent picks them (D-27): photos (from the camera or
 * as files), scaled down, and PDFs as they are.
 */
export const PDF_MIME = 'application/pdf'

/** The most files in one upload. */
export const MAX_FILES = 20

/** A PDF goes to Gemini in one piece, so it has to fit into one request. */
export const MAX_PDF_BYTES = MAX_BATCH_BYTES

export type FileKind = 'image' | 'pdf'

/** What a picked file is: a photo, a PDF, or nothing the app takes. */
export function kindOf(file: { type: string; name: string }): FileKind | undefined {
  if (file.type === PDF_MIME || /\.pdf$/i.test(file.name)) return 'pdf'
  if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|bmp)$/i.test(file.name)) return 'image'
  return undefined
}

export type PrepareProblem = 'unsupported' | 'pdf-too-large' | 'unreadable'

export class PrepareError extends Error {
  constructor(
    readonly problem: PrepareProblem,
    readonly fileName: string,
  ) {
    super(`${problem}: ${fileName}`)
    this.name = 'PrepareError'
  }
}

/** A picked file, ready to upload: a photo scaled to JPEG, a PDF as it is. */
export async function prepareFile(
  file: File,
  scale: (file: Blob, name: string) => Promise<Blob> = scaleImage,
): Promise<MaterialInput> {
  const kind = kindOf(file)
  if (!kind) throw new PrepareError('unsupported', file.name)
  if (kind === 'pdf') {
    if (file.size > MAX_PDF_BYTES) throw new PrepareError('pdf-too-large', file.name)
    return { name: file.name, mimeType: PDF_MIME, data: file }
  }
  let data: Blob
  try {
    data = await scale(file, file.name)
  } catch (error) {
    console.error(error)
    throw new PrepareError('unreadable', file.name)
  }
  return { name: file.name, mimeType: 'image/jpeg', data }
}

/**
 * The files as they are saved to `material/<upload>/`: numbered in their order, photos as
 * `01-seite.jpg` (a camera names every photo `image.jpg`), PDFs with their own name.
 */
export function numberFiles(files: MaterialInput[]): MaterialInput[] {
  const digits = Math.max(2, String(files.length).length)
  return files.map((file, i) => {
    const n = String(i + 1).padStart(digits, '0')
    const base =
      file.mimeType === PDF_MIME
        ? safeName(file.name.replace(/\.pdf$/i, '')) + '.pdf'
        : 'seite.jpg'
    return { ...file, name: `${n}-${base}` }
  })
}

/** A file name without path separators or control characters, at most 80 characters. */
function safeName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = name.replace(/[/\\\u0000-\u001f]+/g, '-').trim()
  return (cleaned || 'dokument').slice(0, 80)
}
