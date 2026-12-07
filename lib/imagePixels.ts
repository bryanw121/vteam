import jpeg from 'jpeg-js'
import UPNG from 'upng-js'

/**
 * The pixels of a picture (Dec 5 2026, club colors), on the phone: the file's bytes decoded in
 * JavaScript (JPEG or PNG; pictures picked in the app are JPEG), every pixel sampled down to about
 * `size` × `size`. Null for anything else or on any error: the editor then offers the standard
 * colors. The web reads pixels with a canvas instead (imagePixels.web.ts).
 */
export async function readImagePixels(uri: string, size = 64): Promise<Uint8ClampedArray | null> {
  try {
    const res = await fetch(uri)
    if (!res.ok) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.length > 8_000_000) return null
    let width = 0, height = 0, data: Uint8Array | null = null
    if (bytes[0] === 0xff && bytes[1] === 0xd8) {
      const out = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 256, formatAsRGBA: true })
      width = out.width; height = out.height; data = out.data
    } else if (bytes[0] === 0x89 && bytes[1] === 0x50) {
      const png = UPNG.decode(bytes.buffer)
      width = png.width; height = png.height; data = new Uint8Array(UPNG.toRGBA8(png)[0])
    } else {
      return null
    }
    if (!data || !width || !height) return null
    const step = Math.max(1, Math.floor(Math.max(width, height) / size))
    const out: number[] = []
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const i = (y * width + x) * 4
        out.push(data[i], data[i + 1], data[i + 2], data[i + 3])
      }
    }
    return new Uint8ClampedArray(out)
  } catch {
    return null
  }
}
