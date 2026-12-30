// The Switch style of the work window (ADR 026).
import {render} from '@testing-library/svelte'
import {describe, expect, it} from 'vitest'
import WorkWindow from './WorkWindow.svelte'
import {refState, spinState} from '../../test/states'
import {centreTitle, drawnRect, frameCut, gameTitle, homeState, pointerRect} from '../lib/strip'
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
    for (const n of ['SwitchFrame', 'SwitchHome', 'Pointer']) expect(all(container, n), n).toHaveLength(0)
  })

  it('the outline pulses with the arrow swing', () => {
    const {container} = render(WorkWindow, {state: state(), frame: {offset: 0, swing: 1, covers: new Map()}})
    expect(all(container, 'PointerOutline')[0].style.transform).toBe('scale(1.02)')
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
    const cut = {left: 28, right: 28, top: 28, bottom: 28}
    expect(pointerRect(state().config, {x: 10, y: 10, w: 1366, h: 1020}, cut)).toEqual({x: 193, y: 422, w: 1000, h: 196})
    // Sideways a 1000 px cell nearly fills the field: the outline stays inside the frame.
    expect(pointerRect(state(90).config, {x: 10, y: 10, w: 1020, h: 1366}, cut)).toMatchObject({x: 50, w: 940})
    // Room to grow at rest.
    expect(pointerRect(state(90).config, {x: 10, y: 10, w: 1020, h: 1366}, cut, 2).w).toBe(470)
  })

  it('the frame leaves a band around it and cuts the cells at its line', () => {
    const {container} = render(WorkWindow, {state: state()})
    expect(all(container, 'SwitchFrame')[0].style.inset).toBe('28px')
    expect(frameCut({left: 10, right: 0, top: 50, bottom: 38}, {w: 146, h: 50})).toEqual({left: 136, right: 146, top: 0, bottom: 12})
  })

  const scaled = (c: HTMLElement) => all(c, 'ImageCell').filter((e) => e.style.transform).map((e) => e.dataset.cell)

  it('at rest the centre cell and the outline grow; not in a spin', () => {
    const rest = render(WorkWindow, {state: state()})
    expect(scaled(rest.container)).toEqual(['2'])
    expect(all(rest.container, 'Pointer')[0].style.transform).toBe('scale(1.07)')
    rest.unmount()
    const st = spinState({rotation: 90})
    st.config.style = 'switch'
    const spin = render(WorkWindow, {state: st})
    expect(scaled(spin.container)).toEqual([])
    expect(all(spin.container, 'Pointer')[0].style.transform).toBe('')
    expect(all(spin.container, 'SwitchTitle')[0].textContent!.trim()).toBe('')
  })

  it('shows the home screen sideways only, with the centre title', () => {
    for (const rot of [0, 180]) {
      const r = render(WorkWindow, {state: state(rot)})
      expect(all(r.container, 'SwitchHome')).toHaveLength(0)
      r.unmount()
    }
    const st = state(90)
    st.items.find((e) => e.id === 8)!.name = '003 Super Mario Odyssey'
    const {container} = render(WorkWindow, {state: st})
    expect(all(container, 'SwitchTitle')[0].textContent!.trim()).toBe('Super Mario Odyssey')
  })

  it('homeState fills the width at its scale and limits the cover', () => {
    const st = state(90)
    const h = homeState(st, 1386, 0.5, 712)
    expect(h.field).toEqual({w: 1020, h: 2752})
    expect(h.config.cellWidth).toBe(712)
    // The state itself is not touched.
    expect(st.config.cellWidth).toBe(1000)
    st.config.cellWidth = 500
    expect(homeState(st, 1386, 0.5, 712).config.cellWidth).toBe(500)
  })

  it('gameTitle drops a list number, not a number in the name', () => {
    expect(['003 Super Mario Odyssey', '01 - Arms', '007', '51 Worldwide Games', '1080 Snowboarding', 'Hades'].map(gameTitle))
      .toEqual(['Super Mario Odyssey', 'Arms', '007', '51 Worldwide Games', '1080 Snowboarding', 'Hades'])
  })

  it('centreTitle: empty for a covered or an empty cell', () => {
    const st = state(90)
    expect(centreTitle(st)).toBe('img08')
    st.config.cellMode = 2
    expect(centreTitle(st)).toBe('')
    st.strip.cells[3].open = true
    expect(centreTitle(st)).toBe('img08')
    st.strip.cells[3].item = 0
    expect(centreTitle(st)).toBe('')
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
