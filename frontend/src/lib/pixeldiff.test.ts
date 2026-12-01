import {describe, expect, it} from 'vitest'
import {pixelDiff} from './pixeldiff'

// A w x h RGBA image filled with `rgb`; `paint` sets single pixels.
function img(w: number, h: number, rgb: [number, number, number], paint: [number, number, [number, number, number]][] = []) {
  const d = new Uint8ClampedArray(w * h * 4)
  for (let k = 0; k < w * h; k++) d.set([...rgb, 255], k * 4)
  for (const [x, y, c] of paint) d.set([...c, 255], (y * w + x) * 4)
  return d
}

const BLACK: [number, number, number] = [0, 0, 0]
const WHITE: [number, number, number] = [255, 255, 255]

describe('pixelDiff', () => {
  it('finds no difference between equal images', () => {
    const a = img(4, 3, [20, 120, 40])
    const r = pixelDiff(a, a.slice(), 4, 3, {threshold: 0.1, radius: 0})
    expect(r).toMatchObject({mismatched: 0, total: 12})
  })

  it('ignores a change below the threshold and counts one above it', () => {
    const a = img(3, 1, [100, 100, 100])
    expect(pixelDiff(a, img(3, 1, [104, 104, 104]), 3, 1, {threshold: 0.1, radius: 0}).mismatched).toBe(0)
    expect(pixelDiff(a, img(3, 1, [160, 160, 160]), 3, 1, {threshold: 0.1, radius: 0}).mismatched).toBe(3)
  })

  it('accepts a 1 px shift within the radius only', () => {
    const a = img(5, 5, BLACK, [[2, 2, WHITE]])
    const b = img(5, 5, BLACK, [[3, 2, WHITE]])
    expect(pixelDiff(a, b, 5, 5, {threshold: 0.1, radius: 0}).mismatched).toBe(2)
    expect(pixelDiff(a, b, 5, 5, {threshold: 0.1, radius: 1}).mismatched).toBe(0)
  })

  it('counts a missing dot both ways', () => {
    // The dot is in a only: a's dot has no white neighbour in b.
    const a = img(5, 5, BLACK, [[2, 2, WHITE]])
    const b = img(5, 5, BLACK)
    expect(pixelDiff(a, b, 5, 5, {threshold: 0.1, radius: 1}).mismatched).toBe(1)
    expect(pixelDiff(b, a, 5, 5, {threshold: 0.1, radius: 1}).mismatched).toBe(1)
  })

  it('skips masked pixels and paints the diff', () => {
    const a = img(4, 1, BLACK)
    const b = img(4, 1, WHITE)
    const r = pixelDiff(a, b, 4, 1, {threshold: 0.1, radius: 0, mask: [[0, 0, 2, 1], [-5, -5, 1, 1]]})
    expect(r.mismatched).toBe(2)
    expect(r.total).toBe(2)
    expect([...r.diff.slice(0, 4)]).toEqual([0, 0, 255, 255])
    expect([...r.diff.slice(8, 12)]).toEqual([255, 0, 0, 255])
    // A match shows the faded reference.
    const same = pixelDiff(b, b, 4, 1, {threshold: 0.1, radius: 0})
    expect([...same.diff.slice(0, 4)]).toEqual([255, 255, 255, 255])
  })

  it('treats transparency as white', () => {
    const a = new Uint8ClampedArray([0, 0, 0, 0])
    const b = img(1, 1, WHITE)
    expect(pixelDiff(a, b, 1, 1, {threshold: 0.1, radius: 0}).mismatched).toBe(0)
  })

  it('rejects images of different sizes', () => {
    expect(() => pixelDiff(img(2, 2, BLACK), img(2, 1, BLACK), 2, 2, {threshold: 0.1, radius: 0})).toThrow('size')
  })
})
