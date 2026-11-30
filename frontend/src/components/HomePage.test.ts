import {fireEvent, render} from '@testing-library/svelte'
import {afterEach, describe, expect, it, vi} from 'vitest'
import HomePage from './HomePage.svelte'
import {makeState} from '../../test/states'
import {setLanguage} from '../lib/i18n'
import {TIMER_IDLE} from '../lib/timer'
import type {State} from '../lib/model'

const one = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-el="${name}"]`)!
const button = (c: HTMLElement, name: string) => one(c, name) as HTMLButtonElement
const texts = (el: HTMLElement) => [...el.querySelectorAll('input')].map((i) => i.value)

const handlers = () => ({
  onOpenFolder: vi.fn(), onOpenFile: vi.fn(), onRoll: vi.fn(), onStop: vi.fn(), onDeleteWinner: vi.fn(), onShuffle: vi.fn(),
  onTimerToggle: vi.fn(), onTimerStop: vi.fn(), onTimerDirection: vi.fn(), onTimerClock: vi.fn(), onTimerPeriod: vi.fn(),
})

describe('HomePage', () => {
  afterEach(() => setLanguage('ru'))

  it('shows three cards with text buttons only', () => {
    const {container} = render(HomePage, {})
    for (const card of ['HomeImages', 'HomeRoulette', 'HomeTimer']) expect(one(container, card), card).not.toBeNull()
    expect(container.querySelectorAll('img')).toHaveLength(0)
    for (const b of container.querySelectorAll('button')) expect(b.textContent!.trim(), b.dataset.el).not.toBe('')
    expect(button(container, 'Roll').textContent).toBe('Крутить')
    // No setting on Home: only the eight timer fields take input.
    expect(container.querySelectorAll('input')).toHaveLength(8)
  })

  it('shows the image count and the last folder', async () => {
    const {container, rerender} = render(HomePage, {state: makeState()})
    expect(one(container, 'ImageCount').textContent).toBe('0')
    expect(one(container, 'LastFolder').textContent).toBe('Пока нет')
    expect(one(container, 'LastFolder').hasAttribute('title')).toBe(false)
    const path = '/home/streamer/Pictures/a very long folder name for the roulette'
    await rerender({state: {...makeState({images: 10}), lastFolder: path}})
    expect(one(container, 'ImageCount').textContent).toBe('10')
    expect(one(container, 'LastFolder').textContent).toBe(path)
    expect(one(container, 'LastFolder').title).toBe(path)
  })

  it('wires the buttons', async () => {
    const on = handlers()
    const st = {...makeState({images: 3}), winner: {cell: 1, item: 2}} as unknown as State
    const {container} = render(HomePage, {state: st, ...on})
    const pairs: [string, keyof typeof on][] = [
      ['LoadFolder', 'onOpenFolder'], ['LoadImage', 'onOpenFile'], ['Roll', 'onRoll'], ['Stop', 'onStop'],
      ['DeleteWinner', 'onDeleteWinner'], ['Shuffle', 'onShuffle'], ['TimerToggle', 'onTimerToggle'], ['TimerStop', 'onTimerStop'],
    ]
    for (const [el, fn] of pairs) {
      await fireEvent.click(button(container, el))
      expect(on[fn], el).toHaveBeenCalledOnce()
    }
  })

  it('disables load and roll while loading, delete winner without a winner', async () => {
    const {container, rerender} = render(HomePage, {state: makeState(), ...handlers()})
    expect(button(container, 'DeleteWinner').disabled).toBe(true)
    expect(button(container, 'Roll').disabled).toBe(false)
    await rerender({state: {...makeState(), loading: true}})
    for (const el of ['LoadFolder', 'LoadImage', 'Roll']) expect(button(container, el).disabled, el).toBe(true)
    // Stop and Shuffle stay: a load does not block them in Go.
    expect(button(container, 'Stop').disabled).toBe(false)
    expect(button(container, 'Shuffle').disabled).toBe(false)
  })

  it('timer: fields, labels, direction', async () => {
    const on = handlers()
    const autoRoll = {...TIMER_IDLE, clock: [0, 1, 2, 3], period: [0, 0, 0, 90]}
    const {container, rerender} = render(HomePage, {state: {...makeState(), autoRoll} as State, ...on})
    const clock = one(container, 'TimerClock')
    const period = one(container, 'TimerPeriod')
    expect(texts(clock)).toEqual(['00', '01', '02', '03'])
    expect(texts(period)).toEqual(['00', '00', '00', '90'])
    expect(button(container, 'TimerToggle').textContent).toBe('Старт')
    expect(button(container, 'TimerUp').getAttribute('aria-pressed')).toBe('true')
    expect(button(container, 'TimerDown').getAttribute('aria-pressed')).toBe('false')

    // The pressed direction does nothing; the other one switches.
    await fireEvent.click(button(container, 'TimerUp'))
    expect(on.onTimerDirection).not.toHaveBeenCalled()
    await fireEvent.click(button(container, 'TimerDown'))
    expect(on.onTimerDirection).toHaveBeenCalledOnce()

    const secs = one(period, 'Seconds') as HTMLInputElement
    await fireEvent.input(secs, {target: {value: '7x'}})
    expect(secs.value).toBe('7')
    expect(on.onTimerPeriod).toHaveBeenLastCalledWith([0, 0, 0, 7])
    await fireEvent.blur(secs)
    expect(secs.value).toBe('90')
    await fireEvent.input(one(clock, 'Days'), {target: {value: ''}})
    expect(on.onTimerClock).toHaveBeenLastCalledWith([0, 1, 2, 3])

    await rerender({state: {...makeState(), autoRoll: {...autoRoll, running: true, forward: false, clock: [0, 0, 0, -1]}} as State})
    expect(button(container, 'TimerToggle').textContent).toBe('Пауза')
    expect(button(container, 'TimerDown').getAttribute('aria-pressed')).toBe('true')
    await fireEvent.blur(one(clock, 'Days'))
    expect(texts(clock)).toEqual(['00', '00', '00', '-01'])
  })

  it('without timer handlers the fields are disabled; text follows the language', async () => {
    const {container} = render(HomePage, {})
    expect((one(one(container, 'TimerClock'), 'Seconds') as HTMLInputElement).disabled).toBe(true)
    setLanguage('en')
    await vi.waitFor(() => expect(button(container, 'Roll').textContent).toBe('Roll'))
    expect(one(container, 'TimerPeriodField/Hint').textContent).toMatch(/0: never rolls/)
  })
})
