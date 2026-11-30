import {describe, expect, it} from 'vitest'
import {imageUrl, newer} from './model'
import {makeState} from '../../test/states'

describe('model', () => {
  it('builds image URLs by entry ID', () => {
    expect(imageUrl(3)).toBe('/img/3')
  })
})

describe('newer', () => {
  const v = (version: number) => Object.assign(makeState(), {version})

  it('takes the first state and never an older one', () => {
    expect(newer(null, v(1))).toBe(true)
    expect(newer(null, null)).toBe(false)
    expect(newer(v(2), v(1))).toBe(false)
    expect(newer(v(2), v(2))).toBe(true)
    expect(newer(v(2), v(3))).toBe(true)
  })
})
