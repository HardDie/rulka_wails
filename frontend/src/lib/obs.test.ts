import {describe, expect, it} from 'vitest'
import {OBS_DEFAULT, PREVIEW_ASPECT, asStatus, previewUrl, statusKey} from './obs'
import {TABLES} from './i18n'

describe('status', () => {
  it('has a label per state', () => {
    for (const state of ['stopped', 'running', 'error'] as const) {
      const key = statusKey({...OBS_DEFAULT, state})
      expect(TABLES.en[key], key).toBeTruthy()
      expect(TABLES.ru[key], key).toBeTruthy()
    }
  })

  it('accepts Go statuses only', () => {
    const run = {state: 'running', host: '0.0.0.0', port: 4800, url: 'http://127.0.0.1:4800/', error: ''}
    expect(asStatus(run, OBS_DEFAULT)).toEqual(run)
    expect(asStatus({state: 'error'}, OBS_DEFAULT)).toEqual({state: 'error', host: '', port: 4747, url: '', error: ''})
    for (const bad of [null, undefined, 3, {state: 'x'}]) expect(asStatus(bad, OBS_DEFAULT)).toBe(OBS_DEFAULT)
  })
})

describe('preview', () => {
  const running = {...OBS_DEFAULT, state: 'running' as const}

  it('has the work window aspect', () => {
    expect(PREVIEW_ASPECT).toBe('1386 / 1040')
  })

  it('is the page URL with sound off while running', () => {
    expect(previewUrl(running)).toBe('http://127.0.0.1:4747/?sound=0')
    expect(previewUrl({...running, url: 'http://127.0.0.1:4800/?scale=1&sound=1'})).toBe(
      'http://127.0.0.1:4800/?scale=1&sound=0',
    )
    // A busy new port while running: the old one still serves the page.
    expect(previewUrl({...running, error: 'busy'})).toBe('http://127.0.0.1:4747/?sound=0')
  })

  it('is null when stopped, failed or without a usable URL', () => {
    expect(previewUrl(OBS_DEFAULT)).toBeNull()
    expect(previewUrl({...running, state: 'error'})).toBeNull()
    for (const url of ['', 'not a url', 'javascript:alert(1)', 'file:///etc/passwd']) {
      expect(previewUrl({...running, url}), url).toBeNull()
    }
  })
})
