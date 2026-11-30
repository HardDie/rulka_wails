import {fireEvent, render} from '@testing-library/svelte'
import {describe, expect, it, vi} from 'vitest'
import RouletteStrip from './RouletteStrip.svelte'
import {makeState, refState} from '../../test/states'

const all = (c: HTMLElement, name: string) => [...c.querySelectorAll<HTMLElement>(`[data-el="${name}"]`)]
const one = (c: HTMLElement, name: string) => c.querySelector(`[data-el="${name}"]`) as HTMLElement

describe('RouletteStrip', () => {
  it('draws the reference idle strip: 5 cells, images, right arrow', () => {
    const {container} = render(RouletteStrip, {state: refState(), offset: 0})
    const cells = all(container, 'ImageCell')
    expect(cells.map((c) => c.dataset.item)).toEqual(['4', '2', '1', '5', '8'])
    expect(cells[0].style.top).toBe('0px')
    expect(cells[0].style.left).toBe('183px')
    expect(cells[0].style.width).toBe('1000px')
    expect(cells[0].style.height).toBe('196px')

    const imgs = all(container, 'ImageContent') as HTMLImageElement[]
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(['/img/4', '/img/2', '/img/1', '/img/5', '/img/8'])
    expect(imgs[0].alt).toBe('img04')
    expect(imgs[0].style.objectFit).toBe('contain')
    expect(imgs[0].style.width).toBe('970px')
    expect(imgs[0].style.imageRendering).toBe('pixelated')

    expect(one(container, 'ArrowRight')).not.toBeNull()
    expect(one(container, 'ArrowLeft')).toBeNull()
    expect(one(container, 'CellsContainer').style.width).toBe('1366px')
    expect(one(container, 'RouletteStrip').style.transform).toBe('')
  })

  it('tints cells from the config', () => {
    const {container} = render(RouletteStrip, {state: refState(), offset: 0})
    expect(one(container, 'CellBackground').style.background).toBe('rgb(18, 18, 18)')
    expect(one(container, 'CellBorder').querySelector('feColorMatrix')?.getAttribute('values')).toBe(
      '0.2039 0 0 0 0 0 0.5294 0 0 0 0 0 0.2314 0 0 0 0 0 1 0',
    )
  })

  it('follows the offset prop', async () => {
    const st = refState()
    const {container, rerender} = render(RouletteStrip, {state: st, offset: 0})
    await rerender({state: st, offset: 103})
    const cells = all(container, 'ImageCell')
    expect(cells.map((c) => c.dataset.cell)).toEqual(['0', '1', '2', '3', '4', '5'])
    // Cells keep their offset-0 boxes; the track moves them all.
    expect(cells[0].style.top).toBe('0px')
    const track = container.querySelector<HTMLElement>('.track')!
    expect(track.style.transform).toBe('translate3d(0px, -103px, 0px)')
  })

  it('keeps the same cell nodes while the strip moves within a cell', async () => {
    const st = refState()
    const {container, rerender} = render(RouletteStrip, {state: st, offset: 30})
    const before = all(container, 'ImageCell')
    await rerender({state: st, offset: 90})
    const after = all(container, 'ImageCell')
    expect(after).toHaveLength(before.length)
    after.forEach((n, i) => expect(n).toBe(before[i]))
  })

  it('draws empty cells without images', () => {
    const {container} = render(RouletteStrip, {state: makeState(), offset: 0})
    expect(all(container, 'ImageCell')).toHaveLength(5)
    expect(all(container, 'ImageContent')).toHaveLength(0)
  })

  it('rotates the work frame and counter-rotates the cell views', () => {
    const {container} = render(RouletteStrip, {state: refState(90), offset: 0})
    expect(one(container, 'RouletteStrip').style.transform).toBe('rotate(-90deg)')
    expect(one(container, 'RouletteStrip').style.width).toBe('1040px')
    const cell = one(container, 'ImageCell')
    const view = cell.firstElementChild as HTMLElement
    expect(view.style.transform).toBe('rotate(90deg)')
    expect(view.style.width).toBe('187px')
    expect(all(container, 'ImageCell')).toHaveLength(7)
    expect((one(container, 'ImageContent') as HTMLElement).style.width).toBe('157px')
  })

  it('covers closed cells unless open, and mirrors the left arrow', () => {
    const st = refState()
    st.config.cellMode = 2
    st.config.arrowsPresence = [true, true]
    st.strip.cells[2].open = true
    const {container} = render(RouletteStrip, {state: st, offset: 0})
    const covered = all(container, 'ImageCell').map((c) => !!c.querySelector('[data-el="CellCover"]'))
    expect(covered).toEqual([true, true, false, true, true])
    expect(one(container, 'ArrowLeft').style.transform).toBe('scaleX(-1)')
  })

  it('swings the arrows and slides covers from the animator props', async () => {
    const st = refState()
    st.config.cellMode = 2
    st.config.arrowsPresence = [true, true]
    const {container, rerender} = render(RouletteStrip, {state: st, offset: 0, swing: 1, covers: new Map([[1, 0.5]])})
    expect(one(container, 'ArrowRight').style.transform).toBe('rotate(25deg)')
    expect(one(container, 'ArrowLeft').style.transform).toBe('rotate(-25deg) scaleX(-1)')
    const shifted = (k: number) => (all(container, 'CellCover')[k].parentElement as HTMLElement).style.transform
    expect(shifted(0)).toBe('')
    expect(shifted(1)).toBe('translate(-1000px)')
    await rerender({state: st, offset: 0, swing: 0, covers: new Map([[1, 1]])})
    expect(one(container, 'ArrowRight').style.transform).toBe('')
    expect(all(container, 'CellCover')).toHaveLength(4)
  })

  it('uses smooth filtering, native size and tinted arrows from the config', () => {
    const st = makeState({images: 1, cells: [1]})
    st.items[0].width = 100
    st.items[0].height = 50
    st.config.imageParameters.filtation = true
    st.config.imageParameters.imageFill = 0
    st.config.customSprites.find((s) => s.elementID === 'SPRITE_ARROW_RIGHT_IMG')!.outerColor = {r: 1, g: 0, b: 0, a: 1}
    const {container} = render(RouletteStrip, {state: st, offset: 0})
    const img = one(container, 'ImageContent')
    expect(img.style.imageRendering).toBe('auto')
    expect(img.style.width).toBe('100px')
    expect(img.style.objectFit).toBe('fill')
    expect(one(container, 'ArrowRight').style.filter).toMatch(/^url\("?#arrow-right-/)
    expect(container.querySelector('filter[id^="arrow-right-"]')).not.toBeNull()
  })

  it('passes clicks on Closed cells, including empty ones, to onCellClick', async () => {
    const st = makeState({images: 2, cells: [1, 0, 2]})
    st.config.cellMode = 2
    const onCellClick = vi.fn()
    const {container} = render(RouletteStrip, {state: st, offset: 0, onCellClick})
    const hits = all(container, 'CellHit')
    expect(hits).toHaveLength(5)
    // PreserveAspect: the hit box is the padded content box, like ImageContent.
    expect(hits[1].style.width).toBe('970px')
    await fireEvent.click(hits[1])
    await fireEvent.click(hits[2])
    expect(onCellClick.mock.calls).toEqual([[1], [2]])
  })

  it('takes no clicks without onCellClick or outside Closed mode', async () => {
    const st = refState()
    st.config.cellMode = 2
    expect(all(render(RouletteStrip, {state: st, offset: 0}).container, 'CellHit')).toHaveLength(0)
    const open = refState()
    const {container} = render(RouletteStrip, {state: open, offset: 0, onCellClick: vi.fn()})
    expect(all(container, 'CellHit')).toHaveLength(0)
  })
})
