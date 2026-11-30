import {afterEach, describe, expect, it, vi} from 'vitest'
import {
  IMAGE_PREFIX, OVERLAY_STATUS_EVENT, STATE_EVENT, content, imageUrl, language, obs, onState, roulette, timer, watchState,
} from './backend'
import {get} from 'svelte/store'
import {language as current} from './i18n'
import {makeState} from '../../test/states'

describe('backend names', () => {
  it('match the Go constants', () => {
    expect(STATE_EVENT).toBe('roulette:state')
    expect(IMAGE_PREFIX).toBe('/img/')
  })

  it('builds image URLs by entry ID', () => {
    expect(imageUrl(12)).toBe('/img/12')
  })
})

describe('onState', () => {
  afterEach(() => {
    delete (window as any).runtime
  })

  it('listens to the state event until cancelled', () => {
    const off = vi.fn()
    const on = vi.fn(() => off)
    ;(window as any).runtime = {EventsOnMultiple: on}
    const cb = vi.fn()

    const cancel = onState(cb)

    expect(on).toHaveBeenCalledWith(STATE_EVENT, cb, -1)
    cancel()
    expect(off).toHaveBeenCalled()
  })
})

describe('watchState', () => {
  afterEach(() => {
    delete (window as any).runtime
    delete (window as any).go
  })

  it('drops a snapshot older than an event', async () => {
    let push: (s: unknown) => void = () => {}
    let resolve: (s: unknown) => void = () => {}
    ;(window as any).runtime = {EventsOnMultiple: (_n: string, cb: any) => ((push = cb), () => {})}
    ;(window as any).go = {bindings: {Roulette: {State: () => new Promise((r) => (resolve = r))}}}
    const cb = vi.fn()
    watchState(cb)
    push({...makeState(), version: 5})
    resolve({...makeState(), version: 4})
    await Promise.resolve()
    await Promise.resolve()
    expect(cb.mock.calls.map(([s]) => s.version)).toEqual([5])
  })

  it('survives a failing snapshot', async () => {
    ;(window as any).runtime = {EventsOnMultiple: () => () => {}}
    ;(window as any).go = {bindings: {Roulette: {State: () => Promise.reject(new Error('x'))}}}
    const cb = vi.fn()
    watchState(cb)()
    await Promise.resolve()
    expect(cb).not.toHaveBeenCalled()
  })
})

describe('content actions', () => {
  afterEach(() => {
    delete (window as any).go
  })

  it('call the bindings and swallow results and errors', async () => {
    const calls: unknown[][] = []
    const fn = (name: string, fail = false) => (...a: unknown[]) => {
      calls.push([name, ...a])
      return fail ? Promise.reject(new Error(name)) : Promise.resolve({busy: true, cancelled: false, skipped: []})
    }
    ;(window as any).go = {
      bindings: {Roulette: {OpenFile: fn('OpenFile'), OpenFolder: fn('OpenFolder', true), Remove: fn('Remove', true), Clear: fn('Clear')}},
    }
    await expect(content.openFile()).resolves.toBeUndefined()
    await expect(content.openFolder()).resolves.toBeUndefined()
    await expect(content.remove(3)).resolves.toBeUndefined()
    await expect(content.clear()).resolves.toBeUndefined()
    expect(calls).toEqual([['OpenFile'], ['OpenFolder'], ['Remove', 3], ['Clear']])
  })
})

describe('roulette actions', () => {
  afterEach(() => {
    delete (window as any).go
  })

  it('call the bindings and swallow results and errors', async () => {
    const calls: unknown[][] = []
    const names = ['Spin', 'Stop', 'Rotate', 'Regenerate', 'UpdateConfig', 'SetCellCount', 'SaveConfig', 'DeleteWinner', 'ToggleCover']
    const Roulette = Object.fromEntries(names.map((n, i) => [n, (...a: unknown[]) => {
      calls.push([n, ...a])
      return i % 2 ? Promise.reject(new Error(n)) : Promise.resolve(true)
    }]))
    ;(window as any).go = {bindings: {Roulette}}
    const cfg = makeState().config
    await roulette.spin()
    await roulette.stop()
    await roulette.rotate()
    await roulette.regenerate()
    await roulette.updateConfig(cfg)
    await roulette.setCellCount(4)
    await expect(roulette.saveConfig()).resolves.toBeUndefined()
    await expect(roulette.deleteWinner()).resolves.toBeUndefined()
    await expect(roulette.toggleCover(3)).resolves.toBeUndefined()
    expect(calls).toEqual([
      ['Spin'], ['Stop'], ['Rotate'], ['Regenerate'], ['UpdateConfig', cfg], ['SetCellCount', 4], ['SaveConfig'],
      ['DeleteWinner'], ['ToggleCover', 3],
    ])
  })
})

describe('timer actions', () => {
  afterEach(() => {
    delete (window as any).go
  })

  it('call the bindings and swallow results and errors', async () => {
    const calls: unknown[][] = []
    const names = ['TimerToggle', 'TimerStop', 'TimerSwitchDirection', 'SetTimerClock', 'SetTimerPeriod']
    const Roulette = Object.fromEntries(names.map((n, i) => [n, (...a: unknown[]) => {
      calls.push([n, ...a])
      return i % 2 ? Promise.reject(new Error(n)) : Promise.resolve('start')
    }]))
    ;(window as any).go = {bindings: {Roulette}}
    await timer.toggle()
    await expect(timer.stop()).resolves.toBeUndefined()
    await timer.switchDirection()
    await timer.setClock([1, 2, 3, 4])
    await timer.setPeriod([0, 0, 1, 30])
    expect(calls).toEqual([
      ['TimerToggle'], ['TimerStop'], ['TimerSwitchDirection'], ['SetTimerClock', 1, 2, 3, 4], ['SetTimerPeriod', 0, 0, 1, 30],
    ])
  })
})

describe('language actions', () => {
  afterEach(() => {
    delete (window as any).go
    current.set('ru')
  })

  it('loads the stored language', async () => {
    ;(window as any).go = {bindings: {Global: {Language: () => Promise.resolve('en')}}}
    await language.load()
    expect(get(current)).toBe('en')
  })

  it('keeps Russian when Go fails or answers nonsense', async () => {
    ;(window as any).go = {bindings: {Global: {Language: () => Promise.reject(new Error('x'))}}}
    await language.load()
    expect(get(current)).toBe('ru')
    ;(window as any).go = {bindings: {Global: {Language: () => Promise.resolve('xx')}}}
    await language.load()
    expect(get(current)).toBe('ru')
  })

  it('switches at once and asks Go to save', async () => {
    const SetLanguage = vi.fn(() => Promise.resolve())
    ;(window as any).go = {bindings: {Global: {SetLanguage}}}
    await language.set('en')
    expect(get(current)).toBe('en')
    expect(SetLanguage).toHaveBeenCalledWith('en')
    await language.set('de' as any)
    expect(SetLanguage).toHaveBeenCalledTimes(1)
  })
})

describe('obs', () => {
  afterEach(() => {
    delete (window as any).runtime
    delete (window as any).go
  })

  const running = {state: 'running', host: '127.0.0.1', port: 4800, url: 'http://127.0.0.1:4800/', error: ''}

  it('names the status event as Go does', () => {
    expect(OVERLAY_STATUS_EVENT).toBe('overlay:status')
  })

  it('watch: the snapshot, then events; an event beats a late snapshot', async () => {
    let push: (s: unknown) => void = () => {}
    let resolve: (s: unknown) => void = () => {}
    ;(window as any).runtime = {EventsOnMultiple: (n: string, cb: any) => (expect(n).toBe(OVERLAY_STATUS_EVENT), (push = cb), () => {})}
    ;(window as any).go = {bindings: {Overlay: {Status: () => new Promise((r) => (resolve = r))}}}
    const cb = vi.fn()
    obs.watch(cb)
    push(running)
    resolve({...running, state: 'stopped'})
    await new Promise((r) => setTimeout(r))
    expect(cb.mock.calls.map(([s]) => s.state)).toEqual(['running'])
  })

  it('watch: the snapshot when no event came first; bad payloads keep the last', async () => {
    let push: (s: unknown) => void = () => {}
    ;(window as any).runtime = {EventsOnMultiple: (_n: string, cb: any) => ((push = cb), () => {})}
    ;(window as any).go = {bindings: {Overlay: {Status: () => Promise.resolve(running)}}}
    const cb = vi.fn()
    obs.watch(cb)
    await new Promise((r) => setTimeout(r))
    push({state: 'weird'})
    expect(cb.mock.calls.map(([s]) => s.port)).toEqual([4800, 4800])
  })

  it('calls the bindings and swallows errors', async () => {
    const calls: unknown[][] = []
    const fn = (name: string, ok: unknown) => (...a: unknown[]) => (calls.push([name, ...a]), ok === 'fail' ? Promise.reject(new Error(name)) : Promise.resolve(ok))
    ;(window as any).go = {
      bindings: {
        Overlay: {
          Settings: fn('Settings', {enabled: true, port: 4800, host: '127.0.0.1'}),
          SetEnabled: fn('SetEnabled', 'fail'),
          SetPort: fn('SetPort', null),
          CopyURL: fn('CopyURL', 'http://127.0.0.1:4800/'),
        },
      },
    }
    expect(await obs.settings()).toEqual({enabled: true, port: 4800, host: '127.0.0.1'})
    await obs.setEnabled(true)
    await obs.setPort(5000)
    expect(await obs.copyUrl()).toBe(true)
    expect(calls).toEqual([['Settings'], ['SetEnabled', true], ['SetPort', 5000], ['CopyURL']])
    ;(window as any).go.bindings.Overlay.CopyURL = fn('CopyURL', 'fail')
    ;(window as any).go.bindings.Overlay.Settings = fn('Settings', 'fail')
    expect(await obs.copyUrl()).toBe(false)
    expect(await obs.settings()).toBeNull()
  })
})
