// P8.3: the shared controls carry Rulka's look classes (styles/look.css, ADR 020).
import {fireEvent, render} from '@testing-library/svelte'
import {describe, expect, it, vi} from 'vitest'
import Screen from './Screen.svelte'
import UiButton from './UiButton.svelte'
import UiCard from './UiCard.svelte'
import UiCheck from './UiCheck.svelte'
import UiNumber from './UiNumber.svelte'
import UiRadio from './UiRadio.svelte'
import LeaveDialog from './LeaveDialog.svelte'

const el = (c: HTMLElement, name: string) => c.querySelector(`[data-el="${name}"]`) as HTMLElement

describe('Rulka look of the panel parts', () => {
  it('Screen: bookmark tabs and the blue frame, hidden from readers', () => {
    const {container} = render(Screen)
    const tabs = [...el(container, 'PanelNav').querySelectorAll('button')]
    expect(tabs.every((b) => b.classList.contains('rk-tab'))).toBe(true)
    const frame = el(container, 'PanelFrame')
    expect(frame.classList.contains('rk-window')).toBe(true)
    expect(frame.getAttribute('aria-hidden')).toBe('true')
  })

  it('UiButton: contorlWindow frame; primary is the olive plate', () => {
    const {container} = render(UiButton, {el: 'A', label: 'PORT_HOME_STOP'})
    expect(el(container, 'A').className).toMatch(/rk-control/)
    expect(el(container, 'A').className).not.toMatch(/rk-primary/)
    const p = render(UiButton, {el: 'B', label: 'PORT_HOME_ROLL', primary: true})
    expect(el(p.container, 'B').className).toMatch(/rk-primary/)
    expect(el(p.container, 'B').className).not.toMatch(/rk-control/)
  })

  it('UiCard: a group ring', () => {
    const {container} = render(UiCard, {el: 'C', heading: 'PORT_HOME_ROULETTE'})
    expect(el(container, 'C').classList.contains('rk-group')).toBe(true)
  })

  it('UiNumber: the red ring only while invalid', async () => {
    const {container, rerender} = render(UiNumber, {el: 'n', value: 5})
    const input = container.querySelector('input')!
    expect(input.classList.contains('rk-control')).toBe(true)
    expect(input.classList.contains('rk-danger')).toBe(false)
    await rerender({el: 'n', value: 0, error: [1, 9] as const})
    expect(input.classList.contains('rk-danger')).toBe(true)
  })

  it('UiCheck: a real checkbox over a drawn box', async () => {
    const onchange = vi.fn()
    const {container} = render(UiCheck, {el: 'k', label: 'PORT_SET_SMOOTH', checked: false, onchange})
    const label = el(container, 'k')
    expect(label.classList.contains('rk-choice')).toBe(true)
    const input = label.querySelector('input[type="checkbox"]') as HTMLInputElement
    const box = label.querySelector('.box')!
    expect(input.nextElementSibling).toBe(box)
    expect(box.getAttribute('aria-hidden')).toBe('true')
    await fireEvent.click(input)
    expect(onchange).toHaveBeenCalledWith(true)
  })

  it('UiRadio: real radios over drawn boxes', () => {
    const {container} = render(UiRadio, {
      el: 'r',
      options: [{value: 1, text: 'a'}, {value: 2, text: 'b'}],
      value: 2,
    })
    const options = [...container.querySelectorAll('.option')]
    expect(options.every((o) => o.classList.contains('rk-choice'))).toBe(true)
    expect(options.map((o) => (o.querySelector('input') as HTMLInputElement).checked)).toEqual([false, true])
    expect(options.every((o) => o.querySelector('input + .box'))).toBe(true)
  })

  it('LeaveDialog: a blue Rulka window', () => {
    const {getByRole} = render(LeaveDialog)
    expect(getByRole('alertdialog').classList.contains('rk-window')).toBe(true)
  })
})
