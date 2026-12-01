import {cleanup, render} from '@testing-library/svelte'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import App from './App.svelte'
import {refState, spinState} from '../test/states'

function mockWails(state: unknown) {
  const w = window as any
  let push: (s: unknown) => void = () => {}
  w.runtime = {EventsOnMultiple: (n: string, cb: (s: unknown) => void) => (n === 'roulette:state' && (push = cb), () => {})}
  w.go = {bindings: {Roulette: {State: () => Promise.resolve(state)}}}
  return (s: unknown) => push(s)
}

describe('App', () => {
  beforeEach(() => {
    // jsdom has no media playback.
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    delete (window as any).runtime
    delete (window as any).go
  })

  it('mounts the screen in the root element', () => {
    mockWails(null)
    const {container} = render(App)
    expect(container.querySelector('main#root [data-el="Canvas"]')).not.toBeNull()
    expect(container.querySelector('[data-el="RouletteStrip"]')).toBeNull()
  })

  it('draws the strip from the first state and follows events', async () => {
    const st = refState()
    const push = mockWails(st)
    const {container} = render(App)
    await vi.waitFor(() => expect(container.querySelectorAll('[data-el="ImageCell"]')).toHaveLength(5))
    const next = {...refState(90), version: 2}
    push(next)
    await vi.waitFor(() => expect(container.querySelectorAll('[data-el="ImageCell"]')).toHaveLength(7))
  })

  // A Settings binding over `form`: Save keeps what it got, or fails with `fail`.
  function mockSettings(form: any, fail = '') {
    const w = window as any
    const saved: any[] = []
    w.go.bindings.Settings = {
      Get: () => Promise.resolve(structuredClone(form)),
      Save: vi.fn((f: any) => {
        saved.push(f)
        return fail ? Promise.reject(fail) : Promise.resolve(structuredClone(f))
      }),
    }
    return saved
  }
  const baseForm = () => ({config: refState().config, language: 'ru', overlay: {enabled: true, port: 4800}})

  it('shows the overlay status from Go and the draft Enabled on the OBS page', async () => {
    mockWails(null)
    const w = window as any
    mockSettings(baseForm())
    w.go.bindings.Overlay = {
      Status: () => Promise.resolve({state: 'running', host: '127.0.0.1', port: 4800, url: 'http://127.0.0.1:4800/', error: ''}),
    }
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)!
    // Only the open page is mounted: Home first.
    expect(el('HomePage')).not.toBeNull()
    expect(el('ObsPage')).toBeNull()
    el('NavObs').click()
    await vi.waitFor(() => expect(el('ObsUrl').textContent).toBe('http://127.0.0.1:4800/'))
    expect(el('HomePage')).toBeNull()
    expect(el('ObsStatus').dataset.state).toBe('running')
    await vi.waitFor(() => expect(el('ObsPreviewFrame').getAttribute('src')).toBe('http://127.0.0.1:4800/?sound=0'))
    const enabled = () => el('ObsEnabled').querySelector('input')!
    await vi.waitFor(() => expect(enabled().checked).toBe(true))
    expect(el('SaveBar')).not.toBeNull()
    // The checkbox edits the draft only; Save sends it.
    enabled().click()
    await vi.waitFor(() => expect(enabled().checked).toBe(false))
    expect(el('ObsStatus').dataset.state).toBe('running')
    expect(el('SaveBar').dataset.dirty).toBe('')
    el('SaveChanges').click()
    await vi.waitFor(() => expect(w.go.bindings.Settings.Save).toHaveBeenCalledTimes(1))
    expect(w.go.bindings.Settings.Save.mock.calls[0][0].overlay).toEqual({enabled: false, port: 4800})
    await vi.waitFor(() => expect(el('SaveBar').dataset.dirty).toBeUndefined())
  })

  it('every page is a new page; the Save bar on Settings and OBS', async () => {
    mockWails(null)
    mockSettings(baseForm())
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)
    const pages: [string, string, boolean][] = [
      ['NavHome', 'HomePage', false],
      ['NavImages', 'ImagesPage', false],
      ['NavSettings', 'SetSpin', true],
      ['NavObs', 'ObsSettings', true],
    ]
    for (const [nav, win, bar] of pages) {
      el(nav)!.click()
      await vi.waitFor(() => expect(el(win), win).not.toBeNull())
      expect(container.querySelectorAll('[data-el="Windows"]'), nav).toHaveLength(0)
      expect(el('SaveBar') !== null, nav).toBe(bar)
    }
    for (const gone of ['CustomizationWindowPrefab', 'MainSettings', 'PlainSave', 'ObsWindow']) expect(el(gone), gone).toBeNull()
  })

  it('saves the draft; the language follows the saved form', async () => {
    mockWails(null)
    const saved = mockSettings(baseForm())
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)!
    el('NavSettings').click()
    await vi.waitFor(() => expect(el('SetLanguage')).not.toBeNull())
    const save = el('SaveChanges') as HTMLButtonElement
    expect(save.disabled).toBe(true)
    el('Language/en').querySelector('input')!.click()
    await vi.waitFor(() => expect(save.disabled).toBe(false))
    // Not applied before Save.
    expect(el('NavHome').getAttribute('aria-label')).toBe('Главная')
    save.click()
    await vi.waitFor(() => expect(el('NavHome').getAttribute('aria-label')).toBe('Home'))
    expect(saved[0].language).toBe('en')
    expect(save.disabled).toBe(true)
  })

  it('a failed save shows the error and keeps the draft', async () => {
    mockWails(null)
    mockSettings(baseForm(), 'save config: disk full')
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)!
    el('NavSettings').click()
    await vi.waitFor(() => expect(el('SetLanguage')).not.toBeNull())
    el('Language/en').querySelector('input')!.click()
    await vi.waitFor(() => expect((el('SaveChanges') as HTMLButtonElement).disabled).toBe(false))
    el('SaveChanges').click()
    await vi.waitFor(() => expect(el('SaveError').textContent).toContain('disk full'))
    expect(el('SaveBar').dataset.dirty).toBe('')
    expect((el('SaveChanges') as HTMLButtonElement).disabled).toBe(false)
  })

  it('leaving with unsaved edits asks: Stay, Discard, Save', async () => {
    mockWails(null)
    const saved = mockSettings(baseForm())
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)
    const edit = async () => {
      el('Language/en')!.querySelector('input')!.click()
      await vi.waitFor(() => expect(el('SaveBar')!.dataset.dirty).toBe(''))
    }
    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('SetLanguage')).not.toBeNull())
    // Clean: no dialog.
    el('NavHome')!.click()
    await vi.waitFor(() => expect(el('HomePage')).not.toBeNull())
    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('SetLanguage')).not.toBeNull())
    await edit()
    // Settings and OBS share the draft: no dialog between them.
    el('NavObs')!.click()
    await vi.waitFor(() => expect(el('ObsPage')).not.toBeNull())
    expect(el('LeaveDialog')).toBeNull()
    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('SetLanguage')).not.toBeNull())

    el('NavImages')!.click()
    await vi.waitFor(() => expect(el('LeaveDialog')).not.toBeNull())
    el('LeaveStay')!.click()
    await vi.waitFor(() => expect(el('LeaveDialog')).toBeNull())
    expect(el('SetLanguage')).not.toBeNull()
    expect(el('SaveBar')!.dataset.dirty).toBe('')

    el('NavHome')!.click()
    await vi.waitFor(() => expect(el('LeaveDialog')).not.toBeNull())
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))
    await vi.waitFor(() => expect(el('LeaveDialog')).toBeNull())

    el('NavHome')!.click()
    await vi.waitFor(() => expect(el('LeaveDialog')).not.toBeNull())
    el('LeaveDiscard')!.click()
    await vi.waitFor(() => expect(el('HomePage')).not.toBeNull())
    expect(saved).toHaveLength(0)
    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('SaveBar')).not.toBeNull())
    expect(el('SaveBar')!.dataset.dirty).toBeUndefined()
    expect(el('Language/ru')!.querySelector('input')!.checked).toBe(true)

    await edit()
    el('NavImages')!.click()
    await vi.waitFor(() => expect(el('LeaveDialog')).not.toBeNull())
    el('LeaveSave')!.click()
    await vi.waitFor(() => expect(el('ImagesPage')).not.toBeNull())
    expect(saved.map((f) => f.language)).toEqual(['en'])
    expect(el('LeaveDialog')).toBeNull()
  })

  it('a failed save in the dialog stays and shows the error', async () => {
    mockWails(null)
    mockSettings(baseForm(), 'save config: disk full')
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)
    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('SetLanguage')).not.toBeNull())
    el('Language/en')!.querySelector('input')!.click()
    await vi.waitFor(() => expect(el('SaveBar')!.dataset.dirty).toBe(''))
    el('NavHome')!.click()
    await vi.waitFor(() => expect(el('LeaveDialog')).not.toBeNull())
    el('LeaveSave')!.click()
    await vi.waitFor(() => expect(el('LeaveError')!.textContent).toContain('disk full'))
    expect(el('HomePage')).toBeNull()
    expect(el('SetLanguage')).not.toBeNull()
  })

  it('starts the music and animates a spin from the state', async () => {
    const play = HTMLMediaElement.prototype.play as unknown as ReturnType<typeof vi.fn>
    const st = spinState({startedAt: Date.now() - 3000})
    mockWails(st)
    const {container, unmount} = render(App)
    await vi.waitFor(() => expect(container.querySelector('[data-el="ImageCell"]')).not.toBeNull())
    // Three seconds in, the strip has moved far past its first cells.
    const first = Number(container.querySelector<HTMLElement>('[data-el="ImageCell"]')!.dataset.cell)
    expect(first).toBeGreaterThan(5)
    const srcs = play.mock.contexts.map((a) => (a as HTMLAudioElement).src)
    expect(srcs.some((s) => /rollMusic/.test(s))).toBe(true)
    expect(srcs.some((s) => /arrowImpact/.test(s))).toBe(true)
    window.dispatchEvent(new Event('pointerdown'))
    unmount()
  })
})
