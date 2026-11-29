import {fireEvent, render} from '@testing-library/svelte'
import {describe, expect, it, vi} from 'vitest'
import MainWindow from './MainWindow.svelte'
import CustomizationWindow from './CustomizationWindow.svelte'
import Screen from './Screen.svelte'
import {config} from '../../test/states'
import type {Config} from '../lib/model'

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

  it('wires the action buttons; the timer stays inert', async () => {
    const on = {onRoll: vi.fn(), onStop: vi.fn(), onRotate: vi.fn(), onRegenerate: vi.fn(), onDeleteWinner: vi.fn()}
    const {container} = render(MainWindow, {config: config(), ...on})
    const els = ['RollButton', 'StopButton', 'SwitchDireciton', 'RegenerateButton', 'DeleteCurrentElementButton']
    for (const el of els) await fireEvent.click(one(container, el))
    for (const f of Object.values(on)) expect(f).toHaveBeenCalledOnce()
    expect(one(container, 'DeleteCurrentElementButton').hasAttribute('data-inert')).toBe(false)
    expect(one(container, 'TriggerTimer').hasAttribute('data-inert')).toBe(true)
    expect(one(container, 'TimerName').textContent).toBe('Период автозапуска')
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

describe('Screen save button', () => {
  it('turns red while unsaved and calls onSave', async () => {
    const onSave = vi.fn()
    const {container, rerender} = render(Screen, {unsaved: true, onSave})
    expect(one(container, 'SaveButton').hasAttribute('data-unsaved')).toBe(true)
    expect(one(container, 'SaveBorder').querySelector('feColorMatrix')!.getAttribute('values')).toMatch(/^0\.7804/)
    await fireEvent.click(one(container, 'SaveButton'))
    expect(onSave).toHaveBeenCalledOnce()
    await rerender({unsaved: false})
    expect(one(container, 'SaveBorder').querySelector('feColorMatrix')!.getAttribute('values')).toMatch(/^0\.2235/)
  })
})
