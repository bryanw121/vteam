/**
 * The pixels of a picture, shrunk to `size` × `size` (Dec 5 2026, club colors): the browser's own
 * decoder through a canvas, so any format the browser shows works. Null when the picture can't be
 * read (a network error, a host without CORS): the editor then offers the standard colors.
 */
export async function readImagePixels(uri: string, size = 64): Promise<Uint8ClampedArray | null> {
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('image'))
      img.src = uri
    })
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, size, size)
    return ctx.getImageData(0, 0, size, size).data
  } catch {
    return null
  }
}
