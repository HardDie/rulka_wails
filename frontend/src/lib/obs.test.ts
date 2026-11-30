import {describe, expect, it} from 'vitest'
import {
  DOT_COLORS, OBS_BUTTONS, OBS_DEFAULT, OBS_LIMITS, PORT_CHARS, asStatus, commitPort, parsePort, statusKey, toggleButton,
  validPort,
} from './obs'
import {TABLES} from './i18n'

describe('port', () => {
  it('mirrors Go: 1024-65535, five digits', () => {
    expect(OBS_LIMITS.port).toEqual([1024, 65535])
    expect(PORT_CHARS).toBe(5)
    expect([1023, 1024, 65535, 65536, 4747.5].map(validPort)).toEqual([false, true, true, false, false])
  })

  it('parses typed text without clamping', () => {
    expect(parsePort('')).toEqual({text: '', port: null})
    expect(parsePort('80')).toEqual({text: '80', port: null})
    expect(parsePort('4747')).toEqual({text: '4747', port: 4747})
    expect(parsePort('a4-8x00')).toEqual({text: '4800', port: 4800})
    expect(parsePort('123456')).toEqual({text: '12345', port: 12345})
    expect(parsePort('99999')).toEqual({text: '99999', port: null})
  })

  it('commits only a valid, different port', () => {
    expect(commitPort('4800', 4747)).toBe(4800)
    expect(commitPort('4747', 4747)).toBeNull()
    expect(commitPort('80', 4747)).toBeNull()
    expect(commitPort('', 4747)).toBeNull()
  })
})

describe('status', () => {
  it('has a label and a color per state', () => {
    for (const state of ['stopped', 'running', 'error'] as const) {
      const key = statusKey({...OBS_DEFAULT, state})
      expect(TABLES.en[key], key).toBeTruthy()
      expect(TABLES.ru[key], key).toBeTruthy()
      expect(DOT_COLORS[state]).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it('accepts Go statuses only', () => {
    const run = {state: 'running', host: '0.0.0.0', port: 4800, url: 'http://127.0.0.1:4800/', error: ''}
    expect(asStatus(run, OBS_DEFAULT)).toEqual(run)
    expect(asStatus({state: 'error'}, OBS_DEFAULT)).toEqual({state: 'error', host: '', port: 4747, url: '', error: ''})
    for (const bad of [null, undefined, 3, {state: 'x'}]) expect(asStatus(bad, OBS_DEFAULT)).toBe(OBS_DEFAULT)
  })
})

describe('buttons', () => {
  it('sit on row 0 with port tooltips', () => {
    expect([OBS_BUTTONS.toggle.col, OBS_BUTTONS.copy.col]).toEqual([0, 1])
    for (const b of Object.values(OBS_BUTTONS)) expect(TABLES.en[b.tooltip], b.tooltip).toBeTruthy()
  })

  it('the toggle shows the on or off sprite', () => {
    expect(toggleButton(true).icon).not.toBe(toggleButton(false).icon)
    expect(toggleButton(true).el).toBe('ObsToggle')
  })
})
