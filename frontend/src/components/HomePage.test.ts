import {fireEvent, render} from '@testing-library/svelte'
import {afterEach, describe, expect, it, vi} from 'vitest'
import HomePage from './HomePage.svelte'
import {makeState} from '../../test/states'
import {setLanguage} from '../lib/i18n'
import type {State} from '../lib/model'
import {UPDATE_DEFAULT, type UpdateStatus} from '../lib/update'

const one = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-el="${name}"]`)!
const button = (c: HTMLElement, name: string) => one(c, name) as HTMLButtonElement

const handlers = () => ({onRoll: vi.fn(), onStop: vi.fn(), onDeleteWinner: vi.fn(), onShuffle: vi.fn()})

describe('HomePage', () => {
  afterEach(() => setLanguage('ru'))

  it('shows only the Roulette card with four text buttons', () => {
    const {container} = render(HomePage, {})
    expect([...container.querySelectorAll('[data-el^="Home"]')].map((e) => (e as HTMLElement).dataset.el))
      .toEqual(['HomePage', 'HomeRoulette', 'HomeFoot'])
    expect([...one(container, 'HomeRoulette').querySelectorAll('button')].map((b) => b.dataset.el))
      .toEqual(['Roll', 'Stop', 'DeleteWinner', 'Shuffle'])
    expect(container.querySelectorAll('img')).toHaveLength(0)
    for (const b of container.querySelectorAll('button')) expect(b.textContent!.trim(), b.dataset.el).not.toBe('')
    expect(button(container, 'Roll').textContent).toBe('Крутить')
    // No setting, no loading, no timer on Home (ADR 018).
    expect(container.querySelectorAll('input')).toHaveLength(0)
    for (const gone of ['HomeImages', 'HomeTimer', 'LoadFolder', 'LoadImage', 'ImageCount', 'LastFolder']) {
      expect(one(container, gone), gone).toBeNull()
    }
  })

  it('wires the buttons', async () => {
    const on = handlers()
    const st = {...makeState({images: 3}), winner: {cell: 1, item: 2}} as unknown as State
    const {container} = render(HomePage, {state: st, ...on})
    const pairs: [string, keyof typeof on][] = [
      ['Roll', 'onRoll'], ['Stop', 'onStop'], ['DeleteWinner', 'onDeleteWinner'], ['Shuffle', 'onShuffle'],
    ]
    for (const [el, fn] of pairs) {
      await fireEvent.click(button(container, el))
      expect(on[fn], el).toHaveBeenCalledOnce()
    }
  })

  it('disables roll while loading, delete winner without a winner', async () => {
    const {container, rerender} = render(HomePage, {state: makeState(), ...handlers()})
    expect(button(container, 'DeleteWinner').disabled).toBe(true)
    expect(button(container, 'Roll').disabled).toBe(false)
    await rerender({state: {...makeState(), loading: true}})
    expect(button(container, 'Roll').disabled).toBe(true)
    // Stop and Shuffle stay: a load does not block them in Go.
    expect(button(container, 'Stop').disabled).toBe(false)
    expect(button(container, 'Shuffle').disabled).toBe(false)
  })

  it('text follows the language', async () => {
    const {container} = render(HomePage, {})
    setLanguage('en')
    await vi.waitFor(() => expect(button(container, 'Roll').textContent).toBe('Roll'))
    expect(one(container, 'HomeRoulette').querySelector('h2')!.textContent).toBe('Roulette')
  })
})

describe('HomePage version and update', () => {
  afterEach(() => setLanguage('ru'))

  const up = (p: Partial<UpdateStatus>): UpdateStatus => ({...UPDATE_DEFAULT, current: '0.2.0', ...p})

  it('shows the version with the Update button left of it', () => {
    const {container} = render(HomePage, {version: '0.2.0'})
    const foot = one(container, 'HomeFoot')
    expect(one(foot, 'AppVersion').textContent).toBe('v0.2.0')
    const kids = [...foot.querySelectorAll('[data-el]')].map((e) => (e as HTMLElement).dataset.el)
    expect(kids).toEqual(['UpdateOpen', 'AppVersion'])
    expect(button(container, 'UpdateOpen').textContent).toBe('Обновить')
  })

  it('a dev build shows dev', () => {
    const {container} = render(HomePage, {version: 'dev', update: up({state: 'dev', current: 'dev'})})
    expect(one(container, 'AppVersion').textContent).toBe('dev')
  })

  it('opening checks once from idle; Close and Escape hide it', async () => {
    const onUpdate = vi.fn()
    const {container, rerender} = render(HomePage, {version: '0.2.0', update: up({}), onUpdate})
    const sheet = one(container, 'UpdatePanel')
    expect(sheet.classList.contains('open')).toBe(false)
    await fireEvent.click(button(container, 'UpdateOpen'))
    expect(sheet.classList.contains('open')).toBe(true)
    expect(onUpdate.mock.calls).toEqual([['check']])
    await fireEvent.click(button(container, 'UpdateClose'))
    expect(sheet.classList.contains('open')).toBe(false)
    expect(document.activeElement).toBe(button(container, 'UpdateOpen'))

    // Not idle: opening shows the state, no new check.
    await rerender({update: up({state: 'downloading', latest: '0.3.0', done: 1, total: 4})})
    await fireEvent.click(button(container, 'UpdateOpen'))
    expect(onUpdate.mock.calls).toEqual([['check']])
    expect(one(container, 'UpdateProgress')).not.toBeNull()
    await fireEvent.keyDown(window, {key: 'Escape'})
    expect(sheet.classList.contains('open')).toBe(false)
    // Closing does not cancel.
    expect(onUpdate.mock.calls).toEqual([['check']])
  })

  it('forwards the panel buttons', async () => {
    const onUpdate = vi.fn()
    const {container} = render(HomePage, {update: up({state: 'available', latest: '0.3.0'}), onUpdate})
    await fireEvent.click(button(container, 'UpdateOpen'))
    await fireEvent.click(button(container, 'UpdateDownload'))
    expect(onUpdate.mock.calls).toEqual([['download']])
  })
})
