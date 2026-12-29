import {cleanup, fireEvent, render} from '@testing-library/svelte'
import {afterEach, describe, expect, it, vi} from 'vitest'
import ObsPage from './ObsPage.svelte'
import {config} from '../../test/states'
import {draftOf, validate, type Draft} from '../lib/form'
import {OBS_DEFAULT, type ObsStatus} from '../lib/obs'
import {setLanguage} from '../lib/i18n'

const one = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-el="${name}"]`)
const input = (c: HTMLElement, name: string) => one(c, name)!.querySelector('input')!
const draft = (enabled = false, port = 4747): Draft =>
  draftOf({config: config(), language: 'ru', overlay: {enabled, port}})
const running: ObsStatus = {state: 'running', host: '127.0.0.1', port: 4800, url: 'http://127.0.0.1:4800/', error: ''}

// Renders the page over a draft, like App.svelte.
function mount(props: {draft?: Draft; status?: ObsStatus; onCopy?: () => Promise<boolean>} = {}) {
  const d = props.draft ?? draft()
  const changes: Draft[] = []
  const r = render(ObsPage, {
    draft: d,
    errors: validate(d),
    onchange: (x: Draft) => changes.push(x),
    status: props.status,
    onCopy: props.onCopy,
  })
  return {...r, changes}
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  setLanguage('ru')
})

describe('ObsPage', () => {
  it('four cards in order, plain style, no icons', () => {
    setLanguage('en')
    const {container} = mount()
    const cards = [...container.querySelectorAll<HTMLElement>('[data-el="ObsPage"] > section')]
    expect(cards.map((c) => c.dataset.el)).toEqual(['ObsSettings', 'ObsStatusCard', 'ObsSizeCard', 'ObsPreviewCard'])
    expect(cards.map((c) => c.querySelector('h2')!.textContent)).toEqual(['OBS page', 'Status', 'Size', 'Preview'])
    expect(container.querySelectorAll('img')).toHaveLength(0)
    expect(container.querySelectorAll('[data-tooltip]')).toHaveLength(0)
  })

  it('shows the draft: Enabled off, port 4747; stopped status and the default URL', () => {
    const {container} = mount()
    expect(input(container, 'ObsEnabled').checked).toBe(false)
    expect(input(container, 'port').value).toBe('4747')
    expect(one(container, 'ObsSettingsHint')!.textContent).toContain('после сохранения')
    expect(one(container, 'ObsStatus')!.dataset.state).toBe('stopped')
    expect(one(container, 'ObsStatus')!.textContent).toContain('Выключено')
    expect(one(container, 'ObsUrl')!.textContent).toBe(OBS_DEFAULT.url)
    expect(one(container, 'ObsError')).toBeNull()
    expect(one(container, 'ObsSoundHint')!.textContent).toContain('?sound=0')
  })

  it('Enabled and Port edit the draft only', async () => {
    const {container, changes} = mount()
    await fireEvent.click(input(container, 'ObsEnabled'))
    expect(changes.at(-1)!.overlay).toEqual({enabled: true, port: 4747})
    await fireEvent.input(input(container, 'port'), {target: {value: '5a000'}})
    expect(changes.at(-1)!.overlay).toEqual({enabled: false, port: 5000})
    // Status and URL stay as Go reports them.
    expect(one(container, 'ObsUrl')!.textContent).toBe(OBS_DEFAULT.url)
  })

  it('a port outside 1024-65535 is red with the allowed range; empty too', () => {
    for (const port of [80, 70000, NaN]) {
      const {container, unmount} = mount({draft: draft(true, port)})
      expect(one(container, 'port')!.hasAttribute('data-invalid'), String(port)).toBe(true)
      expect(one(container, 'port/Error')!.textContent).toContain('1024–65535')
      unmount()
    }
    const {container} = mount({draft: draft(true, 1024)})
    expect(one(container, 'port')!.hasAttribute('data-invalid')).toBe(false)
  })

  it('running: green state, the URL, the muted preview', () => {
    setLanguage('en')
    const {container} = mount({draft: draft(true, 4800), status: running})
    expect(one(container, 'ObsStatus')!.dataset.state).toBe('running')
    expect(one(container, 'ObsStatus')!.textContent).toContain('Running')
    expect(one(container, 'ObsUrl')!.textContent).toBe('http://127.0.0.1:4800/')
    expect(one(container, 'ObsPreviewFrame')!.getAttribute('src')).toBe('http://127.0.0.1:4800/?sound=0')
    expect(one(container, 'ObsPreviewOff')).toBeNull()
  })

  it('error: the message, the placeholder instead of the page', () => {
    const msg = 'overlay listen 127.0.0.1:4747: bind: address already in use'
    const {container} = mount({status: {...OBS_DEFAULT, state: 'error', error: msg}})
    expect(one(container, 'ObsStatus')!.dataset.state).toBe('error')
    expect(one(container, 'ObsError')!.textContent).toBe(msg)
    expect(one(container, 'ObsPreviewFrame')).toBeNull()
    expect(one(container, 'ObsPreviewOff')!.textContent).toBeTruthy()
  })

  it('Copy: "Copied" for 1.5 s after a successful copy; nothing on failure', async () => {
    vi.useFakeTimers()
    const onCopy = vi.fn(() => Promise.resolve(true))
    const {container} = mount({status: running, onCopy})
    await fireEvent.click(one(container, 'ObsCopy')!)
    await vi.waitFor(() => expect(one(container, 'ObsCopied')).not.toBeNull())
    expect(onCopy).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1600)
    expect(one(container, 'ObsCopied')).toBeNull()

    cleanup()
    const fail = mount({onCopy: () => Promise.resolve(false)})
    await fireEvent.click(one(fail.container, 'ObsCopy')!)
    await vi.advanceTimersByTimeAsync(10)
    expect(one(fail.container, 'ObsCopied')).toBeNull()
  })

  it('Size: presets show their numbers and shape the preview; the draft stays', async () => {
    const {container, changes} = mount({status: running})
    const aspect = () => Number(one(container, 'ObsPreview')!.style.getPropertyValue('--aspect'))
    const shown = () => ['sourceWidth', 'sourceHeight'].map((n) => one(container, n)!.textContent)
    expect(input(container, 'ObsShape/16:9').checked).toBe(true)
    expect(shown()).toEqual(['1920', '1080'])
    expect(aspect()).toBeCloseTo(16 / 9, 5)
    await fireEvent.click(input(container, 'ObsShape/4:3'))
    expect(shown()).toEqual(['1440', '1080'])
    expect(aspect()).toBeCloseTo(4 / 3, 5)
    expect(changes).toEqual([])
  })

  it('Size: custom starts from the preset; a bad side is red and keeps the preview', async () => {
    const {container} = mount({status: running})
    const aspect = () => Number(one(container, 'ObsPreview')!.style.getPropertyValue('--aspect'))
    await fireEvent.click(input(container, 'ObsShape/4:3'))
    await fireEvent.click(input(container, 'ObsShape/custom'))
    expect(input(container, 'sourceWidth').value).toBe('1440')
    await fireEvent.input(input(container, 'sourceWidth'), {target: {value: '2160'}})
    expect(aspect()).toBeCloseTo(2, 5)
    await fireEvent.input(input(container, 'sourceWidth'), {target: {value: ''}})
    expect(one(container, 'sourceWidth')!.hasAttribute('data-invalid')).toBe(true)
    expect(one(container, 'sourceHeight')!.hasAttribute('data-invalid')).toBe(false)
    expect(one(container, 'ObsSize/Error')!.textContent).toContain('1–8192')
    expect(aspect()).toBeCloseTo(2, 5)
  })

  it('without a draft: only status and preview', () => {
    const {container} = render(ObsPage, {draft: null})
    expect(one(container, 'ObsSettings')).toBeNull()
    expect(one(container, 'ObsStatus')).not.toBeNull()
    expect((one(container, 'ObsCopy') as HTMLButtonElement).disabled).toBe(true)
  })
})
