import {describe, expect, it, vi} from 'vitest'
import {isWhite, multiplyPixels, parseHex, tinted, tintMatrix} from './tint'

describe('parseHex', () => {
  it('reads rgb and rgba', () => {
    expect(parseHex('#ff0000')).toEqual([1, 0, 0, 1])
    expect(parseHex('#00FF0080')).toEqual([0, 1, 0, 128 / 255])
  })

  it('rejects other forms', () => {
    for (const bad of ['', 'ff0000', '#fff', '#12345', '#gg0000']) {
      expect(() => parseHex(bad)).toThrow()
    }
  })
})

describe('isWhite', () => {
  it('is true only for opaque white', () => {
    expect(isWhite('#ffffff')).toBe(true)
    expect(isWhite('#ffffffff')).toBe(true)
    expect(isWhite('#fffffffe')).toBe(false)
    expect(isWhite('#26b633')).toBe(false)
  })
})

describe('tintMatrix', () => {
  it('puts the channels on the diagonal', () => {
    expect(tintMatrix('#ffffff')).toBe('1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0')
    expect(tintMatrix('#26b633')).toBe('0.149 0 0 0 0 0 0.7137 0 0 0 0 0 0.2 0 0 0 0 0 1 0')
  })
})

describe('multiplyPixels', () => {
  it('multiplies every channel like an 8-bit sRGB feColorMatrix', () => {
    const px = new Uint8ClampedArray([255, 255, 255, 255, 100, 200, 50, 128])
    multiplyPixels(px, '#26b633')
    expect([...px.slice(0, 4)]).toEqual([0x26, 0xb6, 0x33, 255])
    expect([...px.slice(4)]).toEqual([15, 143, 10, 128])
  })

  it('multiplies alpha by an 8-digit color', () => {
    const px = new Uint8ClampedArray([255, 255, 255, 255])
    multiplyPixels(px, '#ffffff80')
    expect(px[3]).toBe(128)
  })
})

describe('tinted', () => {
  it('bakes each sprite and color once', async () => {
    const load = vi.fn(async () => ({width: 1, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255])}) as ImageData)
    const url = vi.fn((d: ImageData) => `data:${[...d.data].join(',')}`)
    expect(await tinted('/s.png', '#ff0000', load, url)).toBe('data:255,0,0,255')
    expect(await tinted('/s.png', '#ff0000', load, url)).toBe('data:255,0,0,255')
    expect(await tinted('/s.png', '#00ff00', load, url)).toBe('data:0,255,0,255')
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('rejects and retries later when the sprite cannot be drawn', async () => {
    const load = vi.fn(async () => Promise.reject(new Error('no canvas')))
    await expect(tinted('/x.png', '#ff0000', load)).rejects.toThrow('no canvas')
    await expect(tinted('/x.png', '#ff0000', load)).rejects.toThrow('no canvas')
    expect(load).toHaveBeenCalledTimes(2)
  })
})
