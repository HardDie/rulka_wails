import {fireEvent, render} from '@testing-library/svelte'
import {tick} from 'svelte'
import {afterEach, describe, expect, it} from 'vitest'
import Tooltip from './Tooltip.svelte'
import {language} from '../lib/i18n'

const body = () => document.querySelector('[data-el="TooltipBody"]') as HTMLElement
const text = () => document.querySelector('[data-el="TooltipText"]')!.textContent

function setup() {
  render(Tooltip)
  const host = document.createElement('div')
  host.innerHTML = '<button id="roll" data-tooltip="TOOLTIP_ROLL"></button><div id="cell" data-tooltip-text="img01"></div><p id="plain"></p>'
  document.body.append(host)
  return (id: string) => document.getElementById(id)!
}

afterEach(() => {
  language.set('ru')
  document.body.innerHTML = ''
})

describe('Tooltip', () => {
  it('shows only while left ALT is held over an element with a tooltip', async () => {
    const el = setup()
    await fireEvent.pointerOver(el('roll'))
    expect(body().dataset.shown).toBe('false')
    await fireEvent.keyDown(window, {code: 'AltLeft'})
    expect(body().dataset.shown).toBe('true')
    expect(text()).toBe('Запуск рулетки')
    await fireEvent.keyUp(window, {code: 'AltLeft'})
    expect(body().dataset.shown).toBe('false')
  })

  it('ignores right ALT, hides off tooltips and on blur', async () => {
    const el = setup()
    await fireEvent.pointerOver(el('cell'))
    await fireEvent.keyDown(window, {code: 'AltRight'})
    expect(body().dataset.shown).toBe('false')
    await fireEvent.keyDown(window, {code: 'AltLeft'})
    expect(text()).toBe('img01')
    await fireEvent.pointerOver(el('plain'))
    expect(body().dataset.shown).toBe('false')
    await fireEvent.pointerOver(el('roll'))
    expect(body().dataset.shown).toBe('true')
    await fireEvent.pointerOut(el('roll'), {relatedTarget: null})
    expect(body().dataset.shown).toBe('false')
    await fireEvent.pointerOver(el('roll'))
    await fireEvent.blur(window)
    expect(body().dataset.shown).toBe('false')
  })

  it('follows the language and a switched key', async () => {
    const el = setup()
    await fireEvent.pointerOver(el('roll'))
    await fireEvent.keyDown(window, {code: 'AltLeft'})
    language.set('en')
    await tick()
    expect(text()).toBe('Roll')
    el('roll').dataset.tooltip = 'TOOLTIP_STOP'
    await new Promise((r) => setTimeout(r))
    await tick()
    expect(text()).toBe('Stop')
    await fireEvent(window, new Event('resize'))
    await fireEvent.pointerMove(window, {clientX: 5, clientY: 5})
  })
})
