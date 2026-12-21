import {cleanup, fireEvent, render} from '@testing-library/svelte'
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
  // `calls` logs Preview (its config), Discard and Save in order.
  function mockSettings(form: any, fail = '') {
    const w = window as any
    const saved: any[] = []
    const calls: [string, any?][] = []
    w.go.bindings.Settings = {
      Get: () => Promise.resolve(structuredClone(form)),
      Preview: (c: any) => {
        calls.push(['Preview', c])
        return Promise.resolve()
      },
      Discard: () => {
        calls.push(['Discard'])
        return Promise.resolve(structuredClone(form))
      },
      Save: vi.fn((f: any) => {
        calls.push(['Save', f])
        saved.push(f)
        return fail ? Promise.reject(fail) : Promise.resolve(structuredClone(f))
      }),
    }
    return Object.assign(saved, {calls})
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

  it('saves the draft; the language follows the draft at once', async () => {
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
    // Shown before Save (ADR 024); Save keeps it.
    await vi.waitFor(() => expect(el('NavHome').getAttribute('aria-label')).toBe('Home'))
    save.click()
    await vi.waitFor(() => expect(saved).toHaveLength(1))
    expect(el('NavHome').getAttribute('aria-label')).toBe('Home')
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

  it('a valid edit previews at once; an invalid one does not', async () => {
    mockWails(null)
    const {calls} = mockSettings(baseForm())
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)
    const previews = () => calls.filter(([n]) => n === 'Preview').map(([, c]) => c.moveSpeed)
    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('moveSpeed')).not.toBeNull())
    const speed = el('moveSpeed')!.querySelector('input')!
    await fireEvent.input(speed, {target: {value: '1234'}})
    await vi.waitFor(() => expect(previews().at(-1)).toBe(1234))
    const n = previews().length
    await fireEvent.input(speed, {target: {value: ''}})
    await vi.waitFor(() => expect(el('SaveBar')!.dataset.dirty).toBe(''))
    await new Promise((r) => setTimeout(r, 20))
    expect(previews()).toHaveLength(n)
    // The UI language follows the draft before Save.
    el('Language/en')!.querySelector('input')!.click()
    await vi.waitFor(() => expect(el('SetLanguage')!.querySelector('h2')!.textContent).toBe('Language'))
  })

  it('leaving Settings or OBS without Save drops the edits', async () => {
    mockWails(null)
    const saved = mockSettings(baseForm())
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)
    const discards = () => saved.calls.filter(([n]) => n === 'Discard').length
    const edit = async () => {
      el('Language/en')!.querySelector('input')!.click()
      await vi.waitFor(() => expect(el('SaveBar')!.dataset.dirty).toBe(''))
    }
    const clean = async () => {
      await vi.waitFor(() => expect(el('SaveBar')).not.toBeNull())
      expect(el('SaveBar')!.dataset.dirty).toBeUndefined()
      expect(el('Language/ru')!.querySelector('input')!.checked).toBe(true)
    }
    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('SetLanguage')).not.toBeNull())
    // Clean: nothing to drop.
    el('NavHome')!.click()
    await vi.waitFor(() => expect(el('HomePage')).not.toBeNull())
    expect(discards()).toBe(0)

    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('SetLanguage')).not.toBeNull())
    await edit()
    el('NavHome')!.click()
    await vi.waitFor(() => expect(el('HomePage')).not.toBeNull())
    await vi.waitFor(() => expect(discards()).toBe(1))
    expect(el('LeaveDialog')).toBeNull()
    el('NavSettings')!.click()
    await clean()
    expect(el('SetLanguage')!.querySelector('h2')!.textContent).toBe('Язык')

    // Settings to OBS drops them too.
    await edit()
    el('NavObs')!.click()
    await vi.waitFor(() => expect(el('ObsPage')).not.toBeNull())
    await vi.waitFor(() => expect(discards()).toBe(2))
    el('NavSettings')!.click()
    await clean()

    // Saved edits stay.
    await edit()
    el('SaveChanges')!.click()
    await vi.waitFor(() => expect(el('SaveBar')!.dataset.dirty).toBeUndefined())
    el('NavImages')!.click()
    await vi.waitFor(() => expect(el('ImagesPage')).not.toBeNull())
    expect(saved.map((f) => f.language)).toEqual(['en'])
    expect(discards()).toBe(2)
  })

  it('a failed save keeps the edits; leaving still drops them', async () => {
    mockWails(null)
    const {calls} = mockSettings(baseForm(), 'save config: disk full')
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)
    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('SetLanguage')).not.toBeNull())
    el('Language/en')!.querySelector('input')!.click()
    await vi.waitFor(() => expect(el('SaveBar')!.dataset.dirty).toBe(''))
    el('SaveChanges')!.click()
    await vi.waitFor(() => expect(el('SaveError')!.textContent).toContain('disk full'))
    expect(el('SaveBar')!.dataset.dirty).toBe('')
    el('NavHome')!.click()
    await vi.waitFor(() => expect(calls.findIndex(([n]) => n === 'Discard')).toBeGreaterThan(calls.findIndex(([n]) => n === 'Save')))
    el('NavSettings')!.click()
    await vi.waitFor(() => expect(el('SaveBar')).not.toBeNull())
    expect(el('SaveError')).toBeNull()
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
