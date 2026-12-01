import {fireEvent, render} from '@testing-library/svelte'
import {describe, expect, it, vi} from 'vitest'
import WorkWindow from './WorkWindow.svelte'
import {makeState, refState} from '../../test/states'
import {CellMode} from '../lib/strip'

const one = (c: HTMLElement, name: string) => c.querySelector(`[data-el="${name}"]`) as HTMLElement
const all = (c: HTMLElement, name: string) => [...c.querySelectorAll<HTMLElement>(`[data-el="${name}"]`)]

describe('WorkWindow', () => {
  it('draws background and frame in the default theme before a state', () => {
    const {container} = render(WorkWindow)
    for (const name of ['WorkWindow', 'View', 'RouletterBackground', 'Border']) expect(one(container, name), name).not.toBeNull()
    expect(one(container, 'RouletterBackground').style.background).toBe('rgb(18, 18, 18)')
    expect(one(container, 'Border').querySelector('feColorMatrix')?.getAttribute('values')).toBe(
      '0.149 0 0 0 0 0 0.7137 0 0 0 0 0 0.2 0 0 0 0 0 1 0',
    )
    expect(one(container, 'RouletteStrip')).toBeNull()
  })

  it('keeps the fixed colors and draws the strip at rest', () => {
    const st = refState()
    // Config colors are ignored (ADR 017 §12); Go forces the defaults anyway.
    const bg = st.config.customSprites.find((s) => s.elementID === 'SPRITE_BACKGROUND_IMG')!
    bg.innerColor = {r: 1, g: 0, b: 0, a: 1} as typeof bg.innerColor
    const {container} = render(WorkWindow, {state: st})
    expect(one(container, 'RouletterBackground').style.background).toBe('rgb(18, 18, 18)')
    expect(all(container, 'ImageCell').map((c) => c.dataset.item)).toEqual(['4', '2', '1', '5', '8'])
    expect(one(container, 'RouletteStrip')).not.toBeNull()
  })

  it('moves the strip by the animator frame', () => {
    const {container} = render(WorkWindow, {state: refState(), frame: {offset: 206, swing: 0, covers: new Map()}})
    expect(all(container, 'ImageCell')[0].dataset.cell).toBe('1')
  })

  it('passes cell clicks only when asked', async () => {
    const st = makeState({images: 3, cells: [1, 2, 3]})
    st.config.cellMode = CellMode.Closed
    const view = render(WorkWindow, {state: st})
    expect(all(view.container, 'CellHit')).toHaveLength(0)
    view.unmount()

    const click = vi.fn()
    const {container} = render(WorkWindow, {state: st, onCellClick: click})
    await fireEvent.click(all(container, 'CellHit')[1])
    expect(click).toHaveBeenCalledWith(1)
  })
})
