import { describe, expect, it } from 'vitest'
import { kindOf, MAX_PDF_BYTES, numberFiles, prepareFile, PrepareError } from './material'

const scaled = new Blob(['jpeg'], { type: 'image/jpeg' })
const scale = async () => scaled

describe('prepareFile', () => {
  it('scales photos to JPEG and keeps PDFs as they are', async () => {
    const photo = await prepareFile(new File(['png'], 'Tafel.png', { type: 'image/png' }), scale)
    expect(photo).toEqual({ name: 'Tafel.png', mimeType: 'image/jpeg', data: scaled })
    const pdf = new File(['%PDF'], 'Blatt.pdf', { type: 'application/pdf' })
    expect(await prepareFile(pdf, scale)).toEqual({ name: 'Blatt.pdf', mimeType: 'application/pdf', data: pdf })
  })

  it('refuses other files, PDFs too large for a request and photos it cannot read', async () => {
    await expect(prepareFile(new File(['x'], 'notes.docx', { type: 'application/msword' }), scale)).rejects.toEqual(
      new PrepareError('unsupported', 'notes.docx'),
    )
    const big = new File([new Uint8Array(MAX_PDF_BYTES + 1)], 'Buch.pdf', { type: 'application/pdf' })
    await expect(prepareFile(big, scale)).rejects.toMatchObject({ problem: 'pdf-too-large' })
    const broken = () => Promise.reject(new Error('decode'))
    await expect(prepareFile(new File(['x'], 'a.jpg', { type: 'image/jpeg' }), broken)).rejects.toMatchObject({
      problem: 'unreadable',
    })
  })
})

describe('kindOf', () => {
  it('goes by the type, or by the name when the browser gives none', () => {
    expect(kindOf({ type: 'image/heic', name: 'IMG_1.HEIC' })).toBe('image')
    expect(kindOf({ type: '', name: 'IMG_1.HEIC' })).toBe('image')
    expect(kindOf({ type: '', name: 'blatt.PDF' })).toBe('pdf')
    expect(kindOf({ type: 'text/plain', name: 'a.txt' })).toBeUndefined()
  })
})

describe('numberFiles', () => {
  it('numbers the files in their order, photos as pages', () => {
    const blob = new Blob([])
    const files = numberFiles([
      { name: 'image.jpg', mimeType: 'image/jpeg', data: blob },
      { name: 'Arbeits/blatt.pdf', mimeType: 'application/pdf', data: blob },
      { name: 'image.jpg', mimeType: 'image/jpeg', data: blob },
    ])
    expect(files.map((f) => f.name)).toEqual(['01-seite.jpg', '02-Arbeits-blatt.pdf', '03-seite.jpg'])
  })
})
