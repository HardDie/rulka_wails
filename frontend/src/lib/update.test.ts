import {describe, expect, it} from 'vitest'
import {
  UPDATE_DEFAULT, asUpdate, formatMB, isNewer, needsCheck, parseVersion, percent, progressMB, retryAction,
  updateView, versionLabel, type UpdateStatus,
} from './update'

const st = (p: Partial<UpdateStatus>): UpdateStatus => ({...UPDATE_DEFAULT, current: '0.2.0', ...p})

describe('asUpdate', () => {
  it('takes a Go status', () => {
    const x = {state: 'downloading', current: '0.2.0', latest: '0.3.0', notesUrl: 'u', done: 5, total: 10, error: ''}
    expect(asUpdate(x, UPDATE_DEFAULT)).toEqual(x)
  })

  it('fills missing fields', () => {
    expect(asUpdate({state: 'dev'}, UPDATE_DEFAULT)).toEqual({...UPDATE_DEFAULT, state: 'dev'})
    expect(asUpdate({state: 'error', done: NaN, total: 'x'}, UPDATE_DEFAULT)).toMatchObject({done: 0, total: 0})
  })

  it('keeps the current status for junk', () => {
    const cur = st({state: 'ready'})
    for (const x of [null, undefined, 'idle', 3, {}, {state: 'weird'}]) expect(asUpdate(x, cur)).toBe(cur)
  })
})

describe('versions', () => {
  it('parses X.Y.Z and vX.Y.Z only', () => {
    expect(parseVersion('0.2.0')).toEqual([0, 2, 0])
    expect(parseVersion('v1.10.3')).toEqual([1, 10, 3])
    for (const v of ['dev', '', '1.2', '1.2.3-rc1', 'v1.2.x']) expect(parseVersion(v), v).toBeNull()
  })

  it('compares numerically', () => {
    expect(isNewer('0.10.0', '0.9.9')).toBe(true)
    expect(isNewer('v0.3.0', '0.2.0')).toBe(true)
    expect(isNewer('1.0.0', '1.0.0')).toBe(false)
    expect(isNewer('0.2.0', '0.3.0')).toBe(false)
    expect(isNewer('', '0.2.0')).toBe(false)
    expect(isNewer('0.3.0', 'dev')).toBe(false)
  })

  it('labels the version', () => {
    expect(versionLabel('0.2.0')).toBe('v0.2.0')
    expect(versionLabel('v1.2.3')).toBe('v1.2.3')
    expect(versionLabel('dev')).toBe('dev')
    expect(versionLabel('1.2.3-dirty')).toBe('dev')
    expect(versionLabel('')).toBe('')
    expect(versionLabel(null)).toBe('')
  })
})

describe('progress', () => {
  it('percent while downloading, 100 when ready', () => {
    expect(percent(st({state: 'downloading', done: 1, total: 3}))).toBe(33)
    expect(percent(st({state: 'downloading', done: 0, total: 10}))).toBe(0)
    expect(percent(st({state: 'downloading', done: 20, total: 10}))).toBe(100)
    expect(percent(st({state: 'downloading', done: 5, total: -1}))).toBeNull()
    expect(percent(st({state: 'downloading', done: 0, total: 0}))).toBeNull()
    expect(percent(st({state: 'ready', done: 10, total: 10}))).toBe(100)
    expect(percent(st({state: 'available'}))).toBeNull()
  })

  it('formats MB with one decimal', () => {
    expect(formatMB(0)).toBe('0.0')
    expect(formatMB(1048576)).toBe('1.0')
    expect(formatMB(4_000_000)).toBe('3.8')
    expect(formatMB(-5)).toBe('0.0')
    expect(progressMB(st({done: 2_000_000, total: 4_000_000}))).toBe('1.9 / 3.8')
    expect(progressMB(st({done: 2_000_000, total: -1}))).toBe('1.9')
  })
})

describe('updateView', () => {
  const buttons = (s: UpdateStatus) => updateView(s).buttons.map((b) => [b.el, b.action, b.primary])

  it('checks only from idle', () => {
    expect(needsCheck(st({state: 'idle'}))).toBe(true)
    for (const s of ['checking', 'upToDate', 'available', 'downloading', 'ready', 'error', 'dev'] as const) {
      expect(needsCheck(st({state: s})), s).toBe(false)
    }
  })

  it('maps every state', () => {
    expect(updateView(st({state: 'idle'}))).toMatchObject({message: 'PORT_UPDATE_IDLE', progress: false})
    expect(buttons(st({state: 'idle'}))).toEqual([['UpdateCheck', 'check', false]])

    expect(updateView(st({state: 'checking'}))).toEqual({message: 'PORT_UPDATE_CHECKING', value: '', notes: '', progress: false, buttons: []})

    expect(updateView(st({state: 'upToDate', latest: '0.2.0'}))).toMatchObject({message: 'PORT_UPDATE_UP_TO_DATE', value: 'v0.2.0'})
    expect(buttons(st({state: 'upToDate'}))).toEqual([['UpdateCheck', 'check', false]])

    const av = st({state: 'available', latest: '0.3.0', notesUrl: 'https://x/v0.3.0'})
    expect(updateView(av)).toMatchObject({message: 'PORT_UPDATE_AVAILABLE', value: 'v0.3.0', notes: 'https://x/v0.3.0', progress: false})
    expect(buttons(av)).toEqual([['UpdateDownload', 'download', true]])

    const dl = st({state: 'downloading', latest: '0.3.0', done: 1, total: 2})
    expect(updateView(dl)).toMatchObject({message: 'PORT_UPDATE_DOWNLOADING', value: 'v0.3.0', progress: true, notes: ''})
    expect(buttons(dl)).toEqual([['UpdateCancel', 'cancel', false]])

    const ready = st({state: 'ready', latest: '0.3.0'})
    expect(updateView(ready)).toMatchObject({message: 'PORT_UPDATE_READY', value: 'v0.3.0', progress: true})
    expect(buttons(ready)).toEqual([['UpdateRestart', 'restart', true]])

    expect(updateView(st({state: 'dev', current: 'dev'}))).toEqual({message: 'PORT_UPDATE_DEV', value: '', notes: '', progress: false, buttons: []})
  })

  it('error: Retry repeats the failed step', () => {
    const checkFailed = st({state: 'error', error: 'offline'})
    expect(updateView(checkFailed)).toMatchObject({message: 'PORT_UPDATE_ERROR', value: 'offline'})
    expect(retryAction(checkFailed)).toBe('check')
    expect(buttons(checkFailed)).toEqual([['UpdateRetry', 'check', false]])
    const downloadFailed = st({state: 'error', latest: '0.3.0', error: 'checksum mismatch'})
    expect(retryAction(downloadFailed)).toBe('download')
    expect(buttons(downloadFailed)).toEqual([['UpdateRetry', 'download', false]])
  })
})
