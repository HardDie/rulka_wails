import {afterEach, describe, expect, it, vi} from 'vitest'
import {
  IMAGE_PREFIX, OVERLAY_STATUS_EVENT, STATE_EVENT, UPDATE_STATUS_EVENT, content, imageUrl, obs, onState, roulette,
  settings, update, watchState,
} from './backend'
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
    const names = ['Spin', 'Stop', 'Regenerate', 'DeleteWinner', 'ToggleCover']
    const Roulette = Object.fromEntries(names.map((n, i) => [n, (...a: unknown[]) => {
      calls.push([n, ...a])
      return i % 2 ? Promise.reject(new Error(n)) : Promise.resolve(true)
    }]))
    ;(window as any).go = {bindings: {Roulette}}
    await roulette.spin()
    await expect(roulette.stop()).resolves.toBeUndefined()
    await roulette.regenerate()
    await expect(roulette.deleteWinner()).resolves.toBeUndefined()
    await expect(roulette.toggleCover(3)).resolves.toBeUndefined()
    expect(calls).toEqual([['Spin'], ['Stop'], ['Regenerate'], ['DeleteWinner'], ['ToggleCover', 3]])
  })
})

describe('settings', () => {
  afterEach(() => {
    delete (window as any).go
  })

  const form = () => ({config: makeState().config, language: 'en', overlay: {enabled: false, port: 4747}})

  it('get: the form, or null when Go fails or answers nonsense', async () => {
    ;(window as any).go = {bindings: {Settings: {Get: () => Promise.resolve(form())}}}
    expect(await settings.get()).toEqual(form())
    ;(window as any).go = {bindings: {Settings: {Get: () => Promise.reject(new Error('x'))}}}
    expect(await settings.get()).toBeNull()
    ;(window as any).go = {bindings: {Settings: {Get: () => Promise.resolve({...form(), language: 'de'})}}}
    expect(await settings.get()).toBeNull()
    ;(window as any).go = {bindings: {Settings: {Get: () => Promise.resolve(null)}}}
    expect(await settings.get()).toBeNull()
  })

  it('save: sends the form, resolves to Go\'s; rejects with Go\'s error text', async () => {
    const Save = vi.fn((f: any) => Promise.resolve({...f, language: 'ru'}))
    ;(window as any).go = {bindings: {Settings: {Save}}}
    const f = form() as any
    expect((await settings.save(f)).language).toBe('ru')
    expect(Save).toHaveBeenCalledWith(f)
    ;(window as any).go = {bindings: {Settings: {Save: () => Promise.reject('save config: disk full')}}}
    await expect(settings.save(f)).rejects.toThrow('save config: disk full')
    ;(window as any).go = {bindings: {Settings: {Save: () => Promise.reject(new Error('boom'))}}}
    await expect(settings.save(f)).rejects.toThrow('boom')
    ;(window as any).go = {bindings: {Settings: {Save: () => Promise.resolve(null)}}}
    await expect(settings.save(f)).rejects.toThrow(/bad form/)
  })

  it('preview: sends the config; a Go error is dropped', async () => {
    const Preview = vi.fn(() => Promise.resolve())
    ;(window as any).go = {bindings: {Settings: {Preview}}}
    const c = form().config
    await expect(settings.preview(c)).resolves.toBeUndefined()
    expect(Preview).toHaveBeenCalledWith(c)
    ;(window as any).go = {bindings: {Settings: {Preview: () => Promise.reject(new Error('x'))}}}
    await expect(settings.preview(c)).resolves.toBeUndefined()
    delete (window as any).go
    await expect(settings.preview(c)).resolves.toBeUndefined()
  })

  it('discard: the saved form, or null when Go fails', async () => {
    ;(window as any).go = {bindings: {Settings: {Discard: () => Promise.resolve(form())}}}
    expect(await settings.discard()).toEqual(form())
    ;(window as any).go = {bindings: {Settings: {Discard: () => Promise.reject(new Error('x'))}}}
    expect(await settings.discard()).toBeNull()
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
          CopyURL: fn('CopyURL', 'http://127.0.0.1:4800/'),
        },
      },
    }
    expect(await obs.copyUrl()).toBe(true)
    expect(calls).toEqual([['CopyURL']])
    ;(window as any).go.bindings.Overlay.CopyURL = fn('CopyURL', 'fail')
    expect(await obs.copyUrl()).toBe(false)
  })
})

describe('update', () => {
  afterEach(() => {
    delete (window as any).runtime
    delete (window as any).go
  })

  const avail = {state: 'available', current: '0.2.0', latest: '0.3.0', notesUrl: 'u', done: 0, total: 0, error: ''}

  it('names the status event as Go does', () => {
    expect(UPDATE_STATUS_EVENT).toBe('update:status')
  })

  it('watch: the snapshot, then events; an event beats a late snapshot; junk keeps the last', async () => {
    let push: (s: unknown) => void = () => {}
    let resolve: (s: unknown) => void = () => {}
    ;(window as any).runtime = {EventsOnMultiple: (n: string, cb: any) => (expect(n).toBe(UPDATE_STATUS_EVENT), (push = cb), () => {})}
    ;(window as any).go = {bindings: {Update: {Status: () => new Promise((r) => (resolve = r))}}}
    const cb = vi.fn()
    update.watch(cb)
    push(avail)
    resolve({...avail, state: 'idle'})
    await new Promise((r) => setTimeout(r))
    push({state: 'weird'})
    expect(cb.mock.calls.map(([s]) => s.state)).toEqual(['available', 'available'])
  })

  it('watch: the snapshot when no event came first', async () => {
    ;(window as any).runtime = {EventsOnMultiple: () => () => {}}
    ;(window as any).go = {bindings: {Update: {Status: () => Promise.resolve(avail)}}}
    const cb = vi.fn()
    update.watch(cb)
    await new Promise((r) => setTimeout(r))
    expect(cb.mock.calls.map(([s]) => s.latest)).toEqual(['0.3.0'])
  })

  it('calls the bindings and swallows errors', async () => {
    const calls: string[] = []
    const fn = (name: string, ok: unknown) => () => (calls.push(name), ok === 'fail' ? Promise.reject(new Error(name)) : Promise.resolve(ok))
    ;(window as any).go = {
      bindings: {
        Update: {
          Version: fn('Version', '0.2.0'), Check: fn('Check', 'fail'), Download: fn('Download', null),
          Cancel: fn('Cancel', null), Restart: fn('Restart', 'fail'),
        },
      },
    }
    expect(await update.version()).toBe('0.2.0')
    await update.check()
    await update.download()
    await update.cancel()
    await update.restart()
    expect(calls).toEqual(['Version', 'Check', 'Download', 'Cancel', 'Restart'])
  })

  it('without Wails: version is empty, calls resolve', async () => {
    expect(await update.version()).toBe('')
    await expect(update.check()).resolves.toBeUndefined()
  })
})
