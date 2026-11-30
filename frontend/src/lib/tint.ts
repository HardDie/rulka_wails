// Unity Image.color multiplies the sprite: out = sprite * color.
// In CSS: baked once into a canvas image (`tinted`); an SVG feColorMatrix
// filter (color-interpolation-filters sRGB) draws until then.

// [r, g, b, a] in 0..1 from "#rrggbb" or "#rrggbbaa".
export function parseHex(hex: string): [number, number, number, number] {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex)
  if (!m) throw new Error(`bad color: ${hex}`)
  const n = parseInt(m[1], 16)
  const a = m[2] === undefined ? 255 : parseInt(m[2], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a].map((v) => v / 255) as [number, number, number, number]
}

// True when the color leaves the sprite as drawn.
export function isWhite(hex: string): boolean {
  return parseHex(hex).every((v) => v === 1)
}

// `values` of an feColorMatrix that multiplies each channel by `hex`.
export function tintMatrix(hex: string): string {
  const [r, g, b, a] = parseHex(hex).map((v) => +v.toFixed(4))
  return [
    [r, 0, 0, 0, 0],
    [0, g, 0, 0, 0],
    [0, 0, b, 0, 0],
    [0, 0, 0, a, 0],
  ]
    .map((row) => row.join(' '))
    .join(' ')
}

// Multiplies RGBA pixels (unpremultiplied, as getImageData gives them) by
// `hex`, rounding like an 8-bit feColorMatrix in sRGB. In place.
export function multiplyPixels(px: Uint8ClampedArray, hex: string): void {
  const t = parseHex(hex)
  for (let i = 0; i < px.length; i += 4) {
    px[i] = Math.round(px[i] * t[0])
    px[i + 1] = Math.round(px[i + 1] * t[1])
    px[i + 2] = Math.round(px[i + 2] * t[2])
    px[i + 3] = Math.round(px[i + 3] * t[3])
  }
}

// Draws `src` and returns its pixels; the browser default needs a canvas.
export type PixelLoader = (src: string) => Promise<ImageData>

const loadPixels: PixelLoader = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const g = c.getContext('2d')
      if (!g) return reject(new Error('no 2d canvas'))
      g.drawImage(img, 0, 0)
      resolve(g.getImageData(0, 0, c.width, c.height))
    }
    img.onerror = () => reject(new Error(`cannot load ${src}`))
    img.src = src
  })

const toUrl = (d: ImageData): string => {
  const c = document.createElement('canvas')
  c.width = d.width
  c.height = d.height
  c.getContext('2d')!.putImageData(d, 0, 0)
  return c.toDataURL('image/png')
}

const baked = new Map<string, Promise<string>>()

/**
 * The sprite `src` multiplied by `hex`, as an image URL; one bake per pair.
 * Replaces the SVG filter: WebKit re-ran filters on every repaint, which
 * stalled frames mid-spin. Rejects where there is no canvas (jsdom); the
 * caller then keeps the filter.
 */
export function tinted(src: string, hex: string, load: PixelLoader = loadPixels, url = toUrl): Promise<string> {
  const key = `${hex}|${src}`
  let p = baked.get(key)
  if (!p) {
    p = load(src).then((d) => (multiplyPixels(d.data, hex), url(d)))
    baked.set(key, p)
    p.catch(() => baked.delete(key))
  }
  return p
}
