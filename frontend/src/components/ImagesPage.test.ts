import {fireEvent, render} from '@testing-library/svelte'
import {afterEach, describe, expect, it, vi} from 'vitest'
import ImagesPage from './ImagesPage.svelte'
import {makeState} from '../../test/states'
import {setLanguage} from '../lib/i18n'
import type {State} from '../lib/model'

const one = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-el="${name}"]`)!
const all = (c: HTMLElement, name: string) => [...c.querySelectorAll<HTMLElement>(`[data-el="${name}"]`)]
const button = (c: HTMLElement, name: string) => one(c, name) as HTMLButtonElement
const texts = (c: HTMLElement, name: string) => all(c, name).map((e) => e.textContent)

const handlers = () => ({onOpenFolder: vi.fn(), onOpenFile: vi.fn(), onClear: vi.fn(), onRemove: vi.fn()})
function filtering(st: State, filtation: boolean): State {
  const next = structuredClone(st)
  next.config.imageParameters.filtation = filtation
  return next
}

describe('ImagesPage', () => {
  afterEach(() => setLanguage('ru'))

  it('empty: one line of text, Clear disabled, text buttons only', () => {
    const {container} = render(ImagesPage, {state: makeState()})
    expect(one(container, 'ImagesEmpty').textContent).toBe('Картинки не загружены')
    expect(one(container, 'ImageList')).toBeNull()
    expect(one(container, 'ImagesCount').textContent).toBe('0')
    expect(button(container, 'ImagesClear').disabled).toBe(true)
    expect(button(container, 'ImagesLoadFolder').disabled).toBe(false)
    for (const b of container.querySelectorAll('button')) expect(b.textContent!.trim(), b.dataset.el).not.toBe('')
    expect(container.querySelectorAll('img')).toHaveLength(0)
  })

  it('rows: number, thumbnail, name with title, Remove', () => {
    const {container} = render(ImagesPage, {state: makeState({images: 3})})
    expect(one(container, 'ImagesEmpty')).toBeNull()
    expect(texts(container, 'ImageNumber')).toEqual(['1', '2', '3'])
    expect(texts(container, 'ImageName')).toEqual(['img01', 'img02', 'img03'])
    expect(all(container, 'ImageName')[1].title).toBe('img02')
    const thumbs = all(container, 'ImageThumb') as HTMLImageElement[]
    expect(thumbs.map((i) => i.getAttribute('src'))).toEqual(['/img/1', '/img/2', '/img/3'])
    expect(thumbs[0].getAttribute('loading')).toBe('lazy')
    expect(texts(container, 'ImageRemove')).toEqual(['Убрать', 'Убрать', 'Убрать'])
    expect(one(container, 'ImagesCount').textContent).toBe('3')
  })

  it('forwards clicks; Remove passes the row index', async () => {
    const on = handlers()
    const {container} = render(ImagesPage, {state: makeState({images: 3}), ...on})
    await fireEvent.click(button(container, 'ImagesLoadFolder'))
    await fireEvent.click(button(container, 'ImagesLoadImage'))
    await fireEvent.click(button(container, 'ImagesClear'))
    await fireEvent.click(all(container, 'ImageRemove')[2])
    expect(on.onOpenFolder).toHaveBeenCalledOnce()
    expect(on.onOpenFile).toHaveBeenCalledOnce()
    expect(on.onClear).toHaveBeenCalledOnce()
    expect(on.onRemove).toHaveBeenCalledWith(2)
  })

  it('renumbers after a removal in Go', async () => {
    const st = makeState({images: 4})
    const {container, rerender} = render(ImagesPage, {state: st})
    await rerender({state: {...st, items: st.items.filter((_, i) => i !== 1)}})
    expect(texts(container, 'ImageNumber')).toEqual(['1', '2', '3'])
    expect(texts(container, 'ImageName')).toEqual(['img01', 'img03', 'img04'])
  })

  it('buttons wait for a running load', () => {
    const {container} = render(ImagesPage, {state: {...makeState({images: 2}), loading: true}})
    for (const b of ['ImagesLoadFolder', 'ImagesLoadImage', 'ImagesClear']) expect(button(container, b).disabled, b).toBe(true)
  })

  it('thumbnail smoothing follows filtation', async () => {
    const st = makeState({images: 1})
    const {container, rerender} = render(ImagesPage, {state: filtering(st, false)})
    expect(one(container, 'ImageThumb').style.imageRendering).toBe('pixelated')
    await rerender({state: filtering(st, true)})
    expect(one(container, 'ImageThumb').style.imageRendering).toBe('auto')
  })

  it('follows the language', async () => {
    const {container} = render(ImagesPage, {state: makeState()})
    setLanguage('en')
    await vi.waitFor(() => expect(one(container, 'ImagesEmpty').textContent).toBe('No images loaded'))
    expect(button(container, 'ImagesClear').textContent).toBe('Clear')
  })
})
