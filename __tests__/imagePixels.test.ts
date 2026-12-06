import jpeg from 'jpeg-js'
import UPNG from 'upng-js'
import { readImagePixels } from '../lib/imagePixels'
import { paletteFromPixels } from '../utils/clubPalette'

/** A 40 × 40 logo: a teal field with a yellow stripe, on white. */
function logo(): Uint8Array {
  const w = 40, h = 40
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    const [r, g, b] = x < 8 ? [255, 255, 255] : y < 28 ? [11, 110, 138] : [242, 193, 78]
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255
  }
  return data
}

function serve(bytes: Uint8Array) {
  global.fetch = jest.fn(async () => ({ ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) })) as unknown as typeof fetch
}

describe('club colors from a picture on the phone (Dec 5 2026)', () => {
  it('reads a JPEG and finds its colors, readable', async () => {
    serve(new Uint8Array(jpeg.encode({ data: logo(), width: 40, height: 40 }, 95).data))
    const pixels = await readImagePixels('https://x/logo.jpg', 20)
    expect(pixels).not.toBeNull()
    const colors = paletteFromPixels(pixels!)
    expect(colors.length).toBe(2)
  })

  it('reads a PNG', async () => {
    serve(new Uint8Array(UPNG.encode([logo().buffer as ArrayBuffer], 40, 40, 0)))
    const pixels = await readImagePixels('https://x/logo.png', 20)
    expect(paletteFromPixels(pixels!).length).toBe(2)
  })

  it('gives up quietly on anything else, so the standard colors are offered', async () => {
    serve(new Uint8Array([1, 2, 3, 4]))
    expect(await readImagePixels('https://x/logo.webp')).toBeNull()
    global.fetch = jest.fn(async () => { throw new Error('offline') }) as unknown as typeof fetch
    expect(await readImagePixels('https://x/logo.jpg')).toBeNull()
  })
})
