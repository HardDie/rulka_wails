import {describe, expect, it} from 'vitest'
import {canClear, canDeleteWinner, canLoad, imageCount, lastFolder, thumbRendering} from './home'
import {makeState} from '../../test/states'

describe('home rules', () => {
  it('count and last folder, with and without a state', () => {
    expect(imageCount(null)).toBe(0)
    expect(lastFolder(undefined)).toBe('')
    const st = {...makeState({images: 10}), lastFolder: '/pics'}
    expect(imageCount(st)).toBe(10)
    expect(lastFolder(st)).toBe('/pics')
  })

  it('load and roll wait for a running load', () => {
    expect(canLoad(null)).toBe(true)
    expect(canLoad(makeState())).toBe(true)
    expect(canLoad({...makeState(), loading: true})).toBe(false)
  })

  it('delete winner needs a winner', () => {
    expect(canDeleteWinner(null)).toBe(false)
    expect(canDeleteWinner(makeState())).toBe(false)
    expect(canDeleteWinner({...makeState(), winner: {cell: 2, item: 3}})).toBe(true)
  })

  it('clear needs images and no running load', () => {
    expect(canClear(null)).toBe(false)
    expect(canClear(makeState())).toBe(false)
    expect(canClear(makeState({images: 3}))).toBe(true)
    expect(canClear({...makeState({images: 3}), loading: true})).toBe(false)
  })

  it('thumbnails follow image filtering', () => {
    expect(thumbRendering(null)).toBe('pixelated')
    const st = makeState()
    expect(thumbRendering(st)).toBe(st.config.imageParameters.filtation ? 'auto' : 'pixelated')
    const on = structuredClone(st)
    on.config.imageParameters.filtation = true
    const off = structuredClone(st)
    off.config.imageParameters.filtation = false
    expect(thumbRendering(on)).toBe('auto')
    expect(thumbRendering(off)).toBe('pixelated')
  })
})
