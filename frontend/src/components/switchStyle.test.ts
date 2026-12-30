// The Switch style of the work window (ADR 026).
import {render} from '@testing-library/svelte'
import {describe, expect, it} from 'vitest'
import WorkWindow from './WorkWindow.svelte'
import {refState} from '../../test/states'
import {drawnRect, pointerRect} from '../lib/strip'
import {isSwitch} from '../lib/theme'

const all = (c: HTMLElement, name: string) => [...c.querySelectorAll<HTMLElement>(`[data-el="${name}"]`)]
const state = (rot = 0) => {
  const st = refState(rot)
  st.config.style = 'switch'
  st.config.arrowsPresence = [true, true]
  return st
}

describe('Switch style', () => {
  it('replaces frames and arrows with one frame and one outline', () => {
    const {container} = render(WorkWindow, {state: state()})
    for (const n of ['Border', 'RouletterBackground', 'CellBorder', 'CellBackground', 'ArrowLeft', 'ArrowRight']) {
      expect(all(container, n), n).toHaveLength(0)
    }
    expect(all(container, 'SwitchFrame')).toHaveLength(1)
    expect(all(container, 'Pointer')).toHaveLength(1)
    expect(all(container, 'ImageContent')).toHaveLength(5)
  })

  it('the Rulka style draws none of it', () => {
    const {container} = render(WorkWindow, {state: refState()})
    for (const n of ['SwitchFrame', 'Pointer']) expect(all(container, n), n).toHaveLength(0)
  })

  it('the outline pulses with the arrow swing', () => {
    const {container} = render(WorkWindow, {state: state(), frame: {offset: 0, swing: 1, covers: new Map()}})
    expect(all(container, 'Pointer')[0].style.transform).toBe('scale(1.02)')
  })

  it('covers whole cells in Closed mode', () => {
    const st = state()
    st.config.cellMode = 2
    const {container} = render(WorkWindow, {state: st})
    expect(all(container, 'CellCover')).toHaveLength(5)
    expect(all(container, 'CellCover')[0].style.inset).toBe('0px')
    expect(all(container, 'CellCoverBorder')).toHaveLength(0)
  })

  it('pointerRect is the cell box in the middle of the field', () => {
    expect(pointerRect(state().config, {x: 10, y: 10, w: 1366, h: 1020})).toEqual({x: 193, y: 422, w: 1000, h: 196})
  })

  it('drawnRect resolves object-fit', () => {
    const rect = {x: 10, y: 20, w: 400, h: 1000}
    expect(drawnRect({rect, fit: 'contain'}, {w: 300, h: 450})).toEqual({x: 10, y: 220, w: 400, h: 600})
    expect(drawnRect({rect, fit: 'fill'}, {w: 300, h: 450})).toBe(rect)
  })

  it('isSwitch: only the switch style', () => {
    expect([{style: 'switch'}, {style: 'rulka'}, {}, null].map(isSwitch)).toEqual([true, false, false, false])
  })
})
