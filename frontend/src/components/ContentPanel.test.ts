import {fireEvent, render} from '@testing-library/svelte'
import {describe, expect, it, vi} from 'vitest'
import ContentPanel from './ContentPanel.svelte'
import MainWindow from './MainWindow.svelte'
import {makeState} from '../../test/states'
import en from '../i18n/en.json' with {type: 'json'}

const all = (c: HTMLElement, name: string) => [...c.querySelectorAll<HTMLElement>(`[data-el="${name}"]`)]
const one = (c: HTMLElement, name: string) => c.querySelector(`[data-el="${name}"]`) as HTMLElement
const items = (n: number) => makeState({images: n}).items

describe('ContentPanel', () => {
  it('draws one row per image: number, name, thumbnail, remove', () => {
    const {container} = render(ContentPanel, {items: items(3)})
    const rows = all(container, 'ContentElementView')
    expect(rows).toHaveLength(3)
    expect(rows.map((r) => r.style.top)).toEqual(['0px', '125px', '250px'])
    expect(all(container, 'Numeration').map((e) => e.textContent)).toEqual(['1', '2', '3'])
    expect(all(container, 'ContentName').map((e) => e.textContent)).toEqual(['img01', 'img02', 'img03'])
    const imgs = all(container, 'Image') as HTMLImageElement[]
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(['/img/1', '/img/2', '/img/3'])
    expect(imgs[0].style.imageRendering).toBe('pixelated')
    expect(all(container, 'RemoveButton').every((b) => b.dataset.tooltip === 'TOOLTIP_DELETE')).toBe(true)
  })

  it('centres a short list in the view', () => {
    const {container} = render(ContentPanel, {items: items(2)})
    const content = one(container, 'ContentViewer/Content')
    expect(content.style.height).toBe('245px')
    expect(content.style.top).toBe(`${(1010 - 245) / 2}px`)
    expect(one(container, 'Scrollbar/Handle').style.height).toBe('1010px')
  })

  it('renders an empty list', () => {
    const {container} = render(ContentPanel, {items: []})
    expect(all(container, 'ContentElementView')).toHaveLength(0)
    expect(one(container, 'Viewer')).not.toBeNull()
    expect(one(container, 'StoreWindow')).not.toBeNull()
  })

  it('renumbers after a removal', async () => {
    const list = items(4)
    const {container, rerender} = render(ContentPanel, {items: list})
    await rerender({items: [list[0], list[2], list[3]]})
    expect(all(container, 'Numeration').map((e) => e.textContent)).toEqual(['1', '2', '3'])
    expect(all(container, 'ContentName').map((e) => e.textContent)).toEqual(['img01', 'img03', 'img04'])
  })

  it('smooth thumbnails follow image filtering', () => {
    const {container} = render(ContentPanel, {items: items(1), smooth: true})
    expect(one(container, 'Image').style.imageRendering).toBe('auto')
  })

  it('wires the buttons; the saved-list ones are inert', async () => {
    const on = {onOpenFile: vi.fn(), onOpenFolder: vi.fn(), onClear: vi.fn(), onRemove: vi.fn()}
    const {container} = render(ContentPanel, {items: items(3), ...on})
    await fireEvent.click(one(container, 'OpenFileButton'))
    await fireEvent.click(one(container, 'SaveFileButton'))
    await fireEvent.click(one(container, 'ClearButton'))
    await fireEvent.click(all(container, 'RemoveButton')[1])
    expect(on.onOpenFile).toHaveBeenCalledOnce()
    expect(on.onOpenFolder).toHaveBeenCalledOnce()
    expect(on.onClear).toHaveBeenCalledOnce()
    expect(on.onRemove).toHaveBeenCalledWith(1)
    const save = one(container, 'ContentViewerWindow/SaveButton')
    expect(save.hasAttribute('data-inert')).toBe(true)
    await fireEvent.click(save)
    expect(one(container, 'FileName').querySelector('input')?.maxLength).toBe(18)
  })

  it('uses tooltip keys that exist', () => {
    const {container} = render(ContentPanel, {items: items(1)})
    const keys = [...container.querySelectorAll<HTMLElement>('[data-tooltip]')].map((e) => e.dataset.tooltip!)
    expect(keys.length).toBeGreaterThan(0)
    for (const k of keys) expect(en, k).toHaveProperty(k)
  })
})

describe('MainWindow load buttons', () => {
  it('open a file or a folder', async () => {
    const on = {onOpenFile: vi.fn(), onOpenFolder: vi.fn()}
    const {container} = render(MainWindow, on)
    expect(one(container, 'OpenFolderButton').style.left).toBe('68px')
    await fireEvent.click(one(container, 'OpenFileButton'))
    await fireEvent.click(one(container, 'OpenFolderButton'))
    expect(on.onOpenFile).toHaveBeenCalledOnce()
    expect(on.onOpenFolder).toHaveBeenCalledOnce()
  })

  it('without handlers the buttons are inert', async () => {
    const {container} = render(MainWindow, {})
    expect(one(container, 'OpenFileButton').hasAttribute('data-inert')).toBe(true)
    await fireEvent.click(one(container, 'OpenFileButton'))
  })
})
