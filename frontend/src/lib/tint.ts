// Unity Image.color multiplies the sprite: out = sprite * color.
// In CSS this is an SVG feColorMatrix filter (color-interpolation-filters sRGB).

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
