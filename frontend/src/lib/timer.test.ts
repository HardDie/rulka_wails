import {describe, expect, it} from 'vitest'
import {
  TIMER_IDLE, TimerSounds, directionIcon, formatField, formatFields, parseField, playIcon, withField, type TimerState,
} from './timer'

const st = (o: Partial<TimerState> = {}): TimerState => ({...TIMER_IDLE, ...o})

describe('timer fields', () => {
  it('formats like ToString("D2")', () => {
    expect(formatField(0)).toBe('00')
    expect(formatField(7)).toBe('07')
    expect(formatField(42)).toBe('42')
    expect(formatField(150)).toBe('150')
    expect(formatField(-1)).toBe('-01')
    expect(formatFields([1, 2, 3, 4])).toEqual(['01', '02', '03', '04'])
    expect(formatFields(null)).toEqual(['00', '00', '00', '00'])
    expect(formatFields([5])).toEqual(['05', '00', '00', '00'])
  })

  it('parses typed text: two digits, empty is zero', () => {
    expect(parseField('5')).toEqual({text: '5', value: 5})
    expect(parseField('90')).toEqual({text: '90', value: 90})
    expect(parseField('1a2')).toEqual({text: '12', value: 12})
    expect(parseField('123')).toEqual({text: '12', value: 12})
    expect(parseField('-3')).toEqual({text: '3', value: 3})
    expect(parseField('')).toEqual({text: '', value: 0})
  })

  it('replaces one field', () => {
    expect(withField([1, 2, 3, 4], 3, 90)).toEqual([1, 2, 3, 90])
    expect(withField(undefined, 0, 1)).toEqual([1, 0, 0, 0])
  })
})

describe('timer icons', () => {
  it('play shows pause while running; direction shows the way it would switch to', () => {
    expect(playIcon(st())).toMatch(/rollButton/)
    expect(playIcon(st({running: true}))).toMatch(/pauseButton/)
    expect(directionIcon(st())).toMatch(/revertedDirection/)
    expect(directionIcon(st({forward: false}))).toMatch(/forwardDirection/)
  })
})

describe('TimerSounds', () => {
  it('plays each new event once; the first state is the baseline', () => {
    const s = new TimerSounds()
    expect(s.next(null)).toBeNull()
    expect(s.next(st({seq: 4, event: 'start'}))).toBeNull()
    expect(s.next(st({seq: 4, event: 'start'}))).toBeNull()
    expect(s.next(st({seq: 5, event: 'pause'}))).toBe('ButtonClick')
    expect(s.next(st({seq: 6, event: 'start'}))).toBe('TimerStart')
    expect(s.next(st({seq: 7, event: 'end'}))).toBe('TimerStop')
    expect(s.next(st({seq: 8, event: 'stop'}))).toBeNull()
    expect(s.next(st({seq: 8, event: 'stop'}))).toBeNull()
  })
})
