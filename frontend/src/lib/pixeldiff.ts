// Perceptual pixel diff for the visual regression tests (P5.2).
// The function is self-contained: e2e passes its source into the page
// and runs it there, so it must not call anything outside its body.
//
// Two RGBA images of the same size are compared pixel by pixel in YIQ
// space (the pixelmatch metric). A pixel matches when some pixel of the
// other image within `radius` is closer than `threshold`, both ways: a
// 1 px shift or soft edge passes, a missing or extra line does not.
// Pixels inside `mask` rects are skipped and left out of `total`.
// `diff` is a picture: mismatches red, masked blue, the rest faded `b`.

export type Rect = [number, number, number, number]

export interface DiffOptions {
  // 0..1, the pixelmatch scale: 0.1 is a just visible color change.
  threshold: number
  // Neighbourhood in px searched for a match.
  radius: number
  mask?: Rect[]
}

export interface DiffResult {
  mismatched: number
  total: number
  diff: Uint8ClampedArray
}

export function pixelDiff(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  width: number,
  height: number,
  opts: DiffOptions,
): DiffResult {
  if (a.length !== width * height * 4 || b.length !== a.length) throw new Error('image size mismatch')
  // 35215 is the largest YIQ delta (black against white).
  const max = 35215 * opts.threshold * opts.threshold
  const r = opts.radius
  const masked = new Uint8Array(width * height)
  for (const [mx, my, mw, mh] of opts.mask ?? []) {
    for (let y = Math.max(0, my); y < Math.min(height, my + mh); y++) {
      for (let x = Math.max(0, mx); x < Math.min(width, mx + mw); x++) masked[y * width + x] = 1
    }
  }
  // Squared YIQ distance between pixel i of p and pixel j of q, alpha over white.
  const delta = (p: Uint8ClampedArray, i: number, q: Uint8ClampedArray, j: number) => {
    const ap = p[i + 3] / 255
    const aq = q[j + 3] / 255
    const r1 = 255 + (p[i] - 255) * ap
    const g1 = 255 + (p[i + 1] - 255) * ap
    const b1 = 255 + (p[i + 2] - 255) * ap
    const r2 = 255 + (q[j] - 255) * aq
    const g2 = 255 + (q[j + 1] - 255) * aq
    const b2 = 255 + (q[j + 2] - 255) * aq
    const dr = r1 - r2
    const dg = g1 - g2
    const db = b1 - b2
    const y = dr * 0.29889531 + dg * 0.58662247 + db * 0.11448223
    const iq = dr * 0.59597799 - dg * 0.2741761 - db * 0.32180189
    const q2 = dr * 0.21147017 - dg * 0.52261711 + db * 0.31114694
    return 0.5053 * y * y + 0.299 * iq * iq + 0.1957 * q2 * q2
  }
  // Reports whether pixel (x, y) of p has a close pixel near (x, y) in q.
  const near = (p: Uint8ClampedArray, q: Uint8ClampedArray, x: number, y: number) => {
    const i = (y * width + x) * 4
    for (let yy = Math.max(0, y - r); yy <= Math.min(height - 1, y + r); yy++) {
      for (let xx = Math.max(0, x - r); xx <= Math.min(width - 1, x + r); xx++) {
        if (delta(p, i, q, (yy * width + xx) * 4) <= max) return true
      }
    }
    return false
  }
  const diff = new Uint8ClampedArray(a.length)
  let mismatched = 0
  let total = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const k = y * width + x
      const i = k * 4
      diff[i + 3] = 255
      if (masked[k]) {
        diff[i + 2] = 255
        continue
      }
      total++
      if (near(a, b, x, y) && near(b, a, x, y)) {
        const gray = 255 - (255 - (b[i] * 0.3 + b[i + 1] * 0.59 + b[i + 2] * 0.11)) * 0.2
        diff[i] = diff[i + 1] = diff[i + 2] = gray
      } else {
        mismatched++
        diff[i] = 255
      }
    }
  }
  return {mismatched, total, diff}
}
