import {describe, expect, it} from 'vitest'
import {canDeleteWinner, canLoad, imageCount, lastFolder} from './home'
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
})
