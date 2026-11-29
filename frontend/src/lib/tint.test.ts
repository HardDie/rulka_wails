import {describe, expect, it} from 'vitest'
import {isWhite, parseHex, tintMatrix} from './tint'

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
