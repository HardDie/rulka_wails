import {fireEvent, render} from '@testing-library/svelte'
import {describe, expect, it, vi} from 'vitest'
import MainWindow from './MainWindow.svelte'
import CustomizationWindow from './CustomizationWindow.svelte'
import PlainSave from './PlainSave.svelte'
import {config} from '../../test/states'
import type {Config} from '../lib/model'
import {TIMER_IDLE} from '../lib/timer'

const one = (c: HTMLElement, name: string) => c.querySelector(`[data-el="${name}"]`) as HTMLElement
const field = (c: HTMLElement, name: string) => one(c, name).querySelector('input') as HTMLInputElement

describe('MainWindow settings', () => {
  it('shows the config and sends edits as new configs', async () => {
    const onConfig = vi.fn<(c: Config) => void>()
    const onCellCount = vi.fn()
    const {container} = render(MainWindow, {config: config(), cellCount: 5, onConfig, onCellCount})
    expect(field(container, 'RollSpeed').value).toBe('2000')
    expect(field(container, 'CellCount').value).toBe('5')

    await fireEvent.input(field(container, 'RollSpeed'), {target: {value: '12x5'}})
    expect(field(container, 'RollSpeed').value).toBe('125')
    expect(onConfig.mock.lastCall![0].moveSpeed).toBe(125)

    await fireEvent.input(field(container, 'CellCount'), {target: {value: '0'}})
    expect(onCellCount).toHaveBeenCalledWith(1)

    // Empty: no change until something is typed; blur shows the value again.
    onConfig.mockClear()
    await fireEvent.input(field(container, 'CellGap'), {target: {value: ''}})
    expect(onConfig).not.toHaveBeenCalled()
    await fireEvent.blur(field(container, 'CellGap'))
    expect(field(container, 'CellGap').value).toBe('10')

    await fireEvent.click(one(container, 'RandomMode'))
    expect(onConfig.mock.lastCall![0].allowDuplicates).toBe(2)
    await fireEvent.click(one(container, 'ToggleFiltration'))
    expect(onConfig.mock.lastCall![0].imageParameters.filtation).toBe(true)
  })

  it('wires the action buttons', async () => {
    const on = {onRoll: vi.fn(), onStop: vi.fn(), onRotate: vi.fn(), onRegenerate: vi.fn(), onDeleteWinner: vi.fn()}
    const {container} = render(MainWindow, {config: config(), ...on})
    const els = ['RollButton', 'StopButton', 'SwitchDireciton', 'RegenerateButton', 'DeleteCurrentElementButton']
    for (const el of els) await fireEvent.click(one(container, el))
    for (const f of Object.values(on)) expect(f).toHaveBeenCalledOnce()
    expect(one(container, 'DeleteCurrentElementButton').hasAttribute('data-inert')).toBe(false)
    expect(one(container, 'TimerName').textContent).toBe('Период автозапуска')
  })

  it('wires the timer: buttons, icons and the eight fields', async () => {
    const on = {
      onTimerToggle: vi.fn(), onTimerStop: vi.fn(), onTimerDirection: vi.fn(), onTimerClock: vi.fn(), onTimerPeriod: vi.fn(),
    }
    const timer = {...TIMER_IDLE, clock: [0, 1, 2, 3], period: [0, 0, 0, 90]}
    const {container, rerender} = render(MainWindow, {config: config(), timer, ...on})
    const trigger = one(container, 'TriggerTimer')
    const period = one(container, 'Period')
    const texts = (el: HTMLElement) => [...el.querySelectorAll('input')].map((i) => i.value)
    expect(texts(trigger)).toEqual(['00', '01', '02', '03'])
    expect(texts(period)).toEqual(['00', '00', '00', '90'])
    expect(trigger.hasAttribute('data-inert')).toBe(false)

    for (const el of ['StartTimerForward', 'StopTimer', 'StartTimerBackward']) await fireEvent.click(one(trigger, el))
    expect(on.onTimerToggle).toHaveBeenCalledOnce()
    expect(on.onTimerStop).toHaveBeenCalledOnce()
    expect(on.onTimerDirection).toHaveBeenCalledOnce()

    const secs = one(period, 'Seconds') as HTMLInputElement
    await fireEvent.input(secs, {target: {value: '7x'}})
    expect(secs.value).toBe('7')
    expect(on.onTimerPeriod).toHaveBeenLastCalledWith([0, 0, 0, 7])
    await fireEvent.blur(secs)
    expect(secs.value).toBe('90')
    await fireEvent.input(one(trigger, 'Days'), {target: {value: ''}})
    expect(on.onTimerClock).toHaveBeenLastCalledWith([0, 1, 2, 3])
    await fireEvent.blur(one(trigger, 'Days'))

    const img = (el: string) => one(trigger, el).querySelector('img')!.getAttribute('src')
    expect(img('StartTimerForward')).toMatch(/rollButton/)
    expect(img('StartTimerBackward')).toMatch(/revertedDirection/)
    await rerender({timer: {...timer, running: true, forward: false, clock: [0, 0, 0, -1]}})
    expect(img('StartTimerForward')).toMatch(/pauseButton/)
    expect(img('StartTimerBackward')).toMatch(/forwardDirection/)
    expect(texts(trigger)).toEqual(['00', '00', '00', '-01'])
  })

  it('without timer handlers the timer is inert', () => {
    const {container} = render(MainWindow, {config: config()})
    const trigger = one(container, 'TriggerTimer')
    expect(one(trigger, 'StartTimerForward').hasAttribute('data-inert')).toBe(true)
    expect(one(trigger, 'Seconds').hasAttribute('data-inert')).toBe(true)
    expect([...trigger.querySelectorAll('input')].map((i) => i.value)).toEqual(['00', '00', '00', '00'])
  })

  it('draws without a config', () => {
    const {container} = render(MainWindow, {})
    expect(field(container, 'RollSpeed').value).toBe('0')
    expect(field(container, 'RollSpeed').hasAttribute('data-inert')).toBe(true)
  })
})

describe('CustomizationWindow', () => {
  it('edits arrows, geometry, colors and plays previews', async () => {
    const onConfig = vi.fn<(c: Config) => void>()
    const onTestSound = vi.fn()
    const {container, rerender} = render(CustomizationWindow, {config: config(), onConfig, onTestSound})
    expect(field(container, 'ArrowPivot').value).toBe('85')

    await fireEvent.click(one(container, 'LeftArrowToggle'))
    expect(onConfig.mock.lastCall![0].arrowsPresence).toEqual([true, true])

    await fireEvent.input(field(container, 'ArrowSize'), {target: {value: '40'}})
    expect(onConfig.mock.lastCall![0].arrowConfig.cellCoverage).toBe(0.4)

    const color = one(one(container, 'SpriteElementEditor (3)'), 'InnerColor').querySelector('input')!
    expect(color.value).toBe('#121212')
    await fireEvent.input(color, {target: {value: '#00ff00'}})
    const even = onConfig.mock.lastCall![0].customSprites.find((s) => s.elementID === 'SPRITE_CELL_EVEN_IMG')!
    expect(even.innerColor).toMatchObject({r: 0, g: 1, b: 0})

    await fireEvent.click(one(one(container, 'ARROW_SOUND'), 'ClearButton'))
    expect(onConfig).toHaveBeenCalledTimes(4)

    const play = one(one(container, 'ROLL_WINNER'), 'PlayButton')
    await fireEvent.click(play)
    expect(onTestSound).toHaveBeenCalledWith('ROLL_WINNER_IMG')
    await rerender({playing: new Set(['ROLL_WINNER_IMG'])})
    expect(play.getAttribute('aria-pressed')).toBe('true')
    expect(one(one(container, 'SpriteElementEditor'), 'SpritePath').textContent).toBe('Default Sprite')
  })
})

describe('PlainSave (P6.2 stop-gap)', () => {
  it('shows the unsaved note, turns primary and calls onSave', async () => {
    const onSave = vi.fn()
    const {container, rerender} = render(PlainSave, {unsaved: true, onSave})
    const button = one(container, 'PlainSaveButton')
    expect(button.hasAttribute('data-unsaved')).toBe(true)
    expect(button.classList.contains('primary')).toBe(true)
    expect(button.textContent).toBe('Сохранить изменения')
    expect(one(container, 'PlainSaveNote').textContent).toBe('Есть несохранённые изменения')
    await fireEvent.click(button)
    expect(onSave).toHaveBeenCalledOnce()
    await rerender({unsaved: false})
    expect(button.hasAttribute('data-unsaved')).toBe(false)
    expect(button.classList.contains('primary')).toBe(false)
    expect(one(container, 'PlainSaveNote')).toBeNull()
  })
})
