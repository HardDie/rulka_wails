import {describe, expect, it} from 'vitest'
import {
  ALL_FIELDS, canSave, CELL_COUNT, cellsCount, draftOf, FIELDS, fieldSize, formOf, isDirty, LIMITS,
  parseDigits, PORT, recount, roundHalfEven, same, shown, SOUNDS, validate, volume, volumeField, withArrow,
  withCellsCount, withConfig, withLanguage, withOverlay, withRotation, type Draft, type Form,
  fileName, soundFile, SOUND_EXTENSIONS, withSoundFile, resetsOnLeave,
} from './form'
import {config} from '../../test/states'

const form = (): Form => ({config: config(), language: 'ru', overlay: {enabled: false, port: 4747}})

describe('cell count math (Go: FieldSize, CellsCount, WithCellsCount)', () => {
  it('rounds halves to even, like Mathf.RoundToInt', () => {
    expect([0.5, 1.5, 2.5, -0.5, 2.4, 2.6].map(roundHalfEven)).toEqual([0, 2, 2, -0, 2, 3])
  })

  it('5 cells of 196 at the defaults', () => {
    const c = config()
    expect(fieldSize(c)).toEqual({w: 1366, h: 1020})
    expect(cellsCount(c)).toBe(5)
    expect(recount(c).cellHeight).toBe(196)
  })

  it('7 cells of 187 at 90°, back to 5 × 196 at 0°', () => {
    const d = withRotation(draftOf(form()), 90)
    expect(fieldSize(d.config).h).toBe(1366)
    expect(d.config.cellHeight).toBe(187)
    expect(CELL_COUNT.get(d)).toBe(7)
    const back = withRotation(d, 0)
    expect(back.config.cellHeight).toBe(196)
    expect(CELL_COUNT.get(back)).toBe(5)
    expect(withRotation(draftOf(form()), 270).config.cellHeight).toBe(187)
  })

  it('a count rewrites the height; it is clamped to 1–99', () => {
    expect(withCellsCount(config(), 3).cellHeight).toBe(333)
    expect(withCellsCount(config(), 0).cellHeight).toBe(1020)
    expect(withCellsCount(config(), 500).cellHeight).toBe(roundHalfEven((1020 - 98 * 10) / 99))
  })

  it('cell heights below 30 count as 30', () => {
    const c = config()
    c.cellHeight = 1
    expect(cellsCount(c)).toBe(26) // 1020 / 40 = 25.5 → 26
  })

  it('an empty field never goes negative', () => {
    const c = config()
    c.fieldSize = {left: 800, right: 800, top: 500, bottom: 600}
    expect(fieldSize(c)).toEqual({w: 0, h: 0})
  })
})

describe('fields', () => {
  it('a number edit keeps the typed value: no clamping', () => {
    const d = FIELDS.moveSpeed.set(draftOf(form()), 99999)
    expect(d.config.moveSpeed).toBe(99999)
    expect(validate(d)).toEqual({moveSpeed: LIMITS.moveSpeed})
    const empty = FIELDS.moveSpeed.set(d, NaN)
    expect(Number.isNaN(empty.config.moveSpeed)).toBe(true)
    expect(validate(empty).moveSpeed).toEqual([1, 9999])
  })

  it('does not change the draft it got', () => {
    const d = draftOf(form())
    FIELDS.cellGap.set(d, 50)
    FIELDS.paddingTop.set(d, 5)
    withRotation(d, 90)
    withArrow(d, 0, true)
    expect(d).toEqual(draftOf(form()))
  })

  it('height and gap change the shown count, not the height', () => {
    let d = FIELDS.cellHeight.set(draftOf(form()), 100)
    expect(d.config.cellHeight).toBe(100)
    expect(CELL_COUNT.get(d)).toBe(9) // 1020 / 110 = 9.27
    d = FIELDS.cellGap.set(d, 0)
    expect(CELL_COUNT.get(d)).toBe(10)
  })

  it('a valid count rewrites the height; an invalid one is kept and blocks Save', () => {
    const d = CELL_COUNT.set(draftOf(form()), 3)
    expect(d.config.cellHeight).toBe(333)
    expect(d.cellCount).toBeUndefined()
    expect(CELL_COUNT.get(d)).toBe(3)
    const bad = CELL_COUNT.set(d, 0)
    expect(bad.cellCount).toBe(0)
    expect(bad.config.cellHeight).toBe(333)
    expect(CELL_COUNT.get(bad)).toBe(0)
    expect(validate(bad)).toEqual({cellCount: [1, 99]})
    expect(isDirty(formOf(bad), bad)).toBe(true)
    const fixed = CELL_COUNT.set(bad, 4)
    expect(fixed.cellCount).toBeUndefined()
    expect(fixed.config.cellHeight).toBe(248) // (1020 - 30) / 4 = 247.5 → 248
  })

  it('the count is blank while the height or the field is invalid', () => {
    expect(shown(CELL_COUNT.get(FIELDS.cellHeight.set(draftOf(form()), NaN)))).toBe('')
    expect(shown(CELL_COUNT.get(FIELDS.fieldTop.set(draftOf(form()), 9999)))).toBe('')
    // A count typed then is kept, not applied.
    const d = CELL_COUNT.set(FIELDS.cellGap.set(draftOf(form()), 5000), 3)
    expect(d.cellCount).toBe(3)
  })

  it('field padding recounts once valid; image padding does not', () => {
    let d = FIELDS.fieldTop.set(draftOf(form()), 110)
    // round(920 / 206) = 4 cells: height round((920 − 30) / 4) = 222.
    expect(fieldSize(d.config).h).toBe(920)
    expect(d.config.cellHeight).toBe(222)
    d = FIELDS.fieldBottom.set(d, 9999)
    expect(d.config.cellHeight).toBe(222)
    expect(validate(d)).toEqual({fieldBottom: LIMITS.fieldTop})
    expect(FIELDS.fieldLeft.get(d)).toBe(10)
    const p = FIELDS.paddingLeft.set(draftOf(form()), 40)
    expect(p.config.imageParameters.padding.left).toBe(40)
    expect(p.config.cellHeight).toBe(196)
    expect(validate(FIELDS.paddingTop.set(p, 251))).toEqual({paddingTop: [0, 250]})
    expect(validate(FIELDS.paddingRight.set(p, 501))).toEqual({paddingRight: [0, 500]})
    expect(validate(FIELDS.fieldRight.set(p, 801))).toEqual({fieldRight: [0, 800]})
  })

  it('rotation with an invalid height keeps the height', () => {
    const d = withRotation(FIELDS.cellHeight.set(draftOf(form()), 0), 90)
    expect(d.config.startRotation).toBe(90)
    expect(d.config.cellHeight).toBe(0)
  })

  it('volumes show percent and store 0–1; a missing entry is added', () => {
    const music = volumeField('BACKGROUND_MUSIC_IMG')
    const d = music.set(draftOf(form()), 40)
    expect(volume(d.config, 'BACKGROUND_MUSIC_IMG')).toBe(0.4)
    expect(music.get(d)).toBe(40)
    const stop = volumeField('SOUND_BUTTON_STOP_CLICK_IMG')
    expect(stop.get(d)).toBe(100)
    const added = stop.set(d, 25)
    expect(added.config.customSounds.find((s) => s.elementID === 'SOUND_BUTTON_STOP_CLICK_IMG'))
      .toEqual({elementID: 'SOUND_BUTTON_STOP_CLICK_IMG', filePath: '', showElement: false, volume: 0.25})
    expect(validate(music.set(d, 101))).toEqual({'volume:BACKGROUND_MUSIC_IMG': [0, 100]})
    const none = withConfig(draftOf(form()), (c) => (c.customSounds = undefined as any))
    expect(stop.set(none, 10).config.customSounds).toHaveLength(1)
    expect(SOUNDS.map((s) => s.id)).toEqual(['BACKGROUND_MUSIC_IMG', 'ARROW_SOUND_IMG', 'ROLL_WINNER_IMG', 'SOUND_BUTTON_STOP_CLICK_IMG'])
  })

  it('arrow size shows percent of the cell height and stores 0.01–1', () => {
    const f = FIELDS.arrowSize
    expect(f.get(draftOf(form()))).toBe(50)
    const d = f.set(draftOf(form()), 37)
    expect(d.config.arrowConfig).toEqual({...form().config.arrowConfig, cellCoverage: 0.37})
    expect(f.get(d)).toBe(37)
    expect(validate(d)).toEqual({})
    expect(validate(f.set(d, 1))).toEqual({})
    expect(validate(f.set(d, 100))).toEqual({})
    expect(validate(f.set(d, 0))).toEqual({arrowSize: [1, 100]})
    expect(validate(f.set(d, 101))).toEqual({arrowSize: [1, 100]})
    expect(validate(f.set(d, NaN))).toEqual({arrowSize: [1, 100]})
    expect(LIMITS.arrowSize).toEqual([1, 100])
  })

  it('the port is never clamped; out of range blocks Save', () => {
    const d = PORT.set(draftOf(form()), 80)
    expect(PORT.get(d)).toBe(80)
    expect(validate(d)).toEqual({port: [1024, 65535]})
    expect(validate(PORT.set(d, 65535))).toEqual({})
  })

  it('choices and checkboxes', () => {
    let d = withConfig(draftOf(form()), (c) => (c.cellMode = 2))
    expect(d.config.cellMode).toBe(2)
    d = withArrow(d, 0, true)
    expect(d.config.arrowsPresence).toEqual([true, true])
    d = withArrow(withConfig(d, (c) => (c.arrowsPresence = undefined as any)), 1, false)
    expect(d.config.arrowsPresence).toEqual([false, false])
    expect(withLanguage(d, 'en').language).toBe('en')
    expect(withLanguage(d, 'xx' as any)).toBe(d)
    expect(withOverlay(d, {enabled: true}).overlay).toEqual({enabled: true, port: 4747})
  })

  it('every field has a unique id and a known limit', () => {
    const ids = ALL_FIELDS.map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const f of ALL_FIELDS) expect(LIMITS[f.limit], f.id).toBeDefined()
    expect(validate(draftOf(form()))).toEqual({})
    expect(validate(null)).toEqual({})
  })
})

describe('sound files (ADR 022)', () => {
  it('soundFile reads the entry; missing is the default', () => {
    const c = config()
    expect(soundFile(c, 'ARROW_SOUND_IMG')).toBe('')
    expect(soundFile({...c, customSounds: undefined} as any, 'ARROW_SOUND_IMG')).toBe('')
  })

  it('withSoundFile sets and resets a file, keeps the volume, adds a missing entry', () => {
    const d = draftOf({config: config(), language: 'ru', overlay: {enabled: false, port: 4747}})
    const set = withSoundFile(volumeField('ARROW_SOUND_IMG').set(d, 40), 'ARROW_SOUND_IMG', '/s/t.mp3')
    expect(soundFile(set.config, 'ARROW_SOUND_IMG')).toBe('/s/t.mp3')
    expect(volume(set.config, 'ARROW_SOUND_IMG')).toBe(0.4)
    expect(soundFile(d.config, 'ARROW_SOUND_IMG')).toBe('')
    expect(soundFile(withSoundFile(set, 'ARROW_SOUND_IMG', '').config, 'ARROW_SOUND_IMG')).toBe('')
    const stop = withSoundFile(d, 'SOUND_BUTTON_STOP_CLICK_IMG', '/s/stop.wav')
    expect(stop.config.customSounds.find((s) => s.elementID === 'SOUND_BUTTON_STOP_CLICK_IMG'))
      .toEqual({elementID: 'SOUND_BUTTON_STOP_CLICK_IMG', filePath: '/s/stop.wav', showElement: false, volume: 1})
    const none = {...d, config: {...d.config, customSounds: undefined}} as any
    expect(soundFile(withSoundFile(none, 'ARROW_SOUND_IMG', '/a.mp3').config, 'ARROW_SOUND_IMG')).toBe('/a.mp3')
  })

  it('a file change makes the draft dirty', () => {
    const f = {config: config(), language: 'ru' as const, overlay: {enabled: false, port: 4747}}
    expect(isDirty(f, withSoundFile(draftOf(f), 'BACKGROUND_MUSIC_IMG', '/m.mp3'))).toBe(true)
  })

  it('fileName takes the last part of a Windows or POSIX path', () => {
    expect(fileName('/home/u/a b.mp3')).toBe('a b.mp3')
    expect(fileName('C:\\Music\\x.wav')).toBe('x.wav')
    expect(fileName('plain.ogg')).toBe('plain.ogg')
    expect(SOUND_EXTENSIONS).toEqual(['.mp3', '.wav', '.ogg'])
  })
})

describe('draft state', () => {
  it('dirty: the draft differs from base, deep; a revert is clean again', () => {
    const base = form()
    const d = draftOf(base)
    expect(isDirty(base, d)).toBe(false)
    const e = FIELDS.cellGap.set(d, 11)
    expect(isDirty(base, e)).toBe(true)
    expect(isDirty(base, FIELDS.cellGap.set(e, 10))).toBe(false)
    expect(isDirty(base, withOverlay(d, {port: 5000}))).toBe(true)
    expect(isDirty(null, d)).toBe(false)
    expect(isDirty(base, null)).toBe(false)
  })

  it('formOf drops the typed count and copies', () => {
    const d: Draft = {...draftOf(form()), cellCount: 0}
    const f = formOf(d)
    expect('cellCount' in f).toBe(false)
    f.config.cellGap = 99
    expect(d.config.cellGap).toBe(10)
  })

  it('same: deep, NaN equals NaN, arrays are not objects', () => {
    expect(same({a: [1, {b: NaN}]}, {a: [1, {b: NaN}]})).toBe(true)
    expect(same({a: 1}, {a: 1, b: 2})).toBe(false)
    expect(same([1], {0: 1})).toBe(false)
    expect(same(null, {})).toBe(false)
    expect(same(1, '1')).toBe(false)
  })

  it('canSave: dirty, valid and not saving', () => {
    const base = form()
    const d = FIELDS.cellGap.set(draftOf(base), 11)
    expect(canSave(base, d, false)).toBe(true)
    expect(canSave(base, d, true)).toBe(false)
    expect(canSave(base, draftOf(base), false)).toBe(false)
    expect(canSave(base, FIELDS.cellGap.set(d, NaN), false)).toBe(false)
  })

  it('digits only; empty is NaN', () => {
    expect(parseDigits('12a3-')).toEqual({text: '123', value: 123})
    expect(Number.isNaN(parseDigits('abc').value)).toBe(true)
    expect(shown(NaN)).toBe('')
    expect(shown(15)).toBe('15')
  })
})

describe('leaving a page', () => {
  it('resets when dirty and leaving Settings or OBS for any other page', () => {
    expect(resetsOnLeave('settings', 'home', true)).toBe(true)
    expect(resetsOnLeave('obs', 'images', true)).toBe(true)
    expect(resetsOnLeave('settings', 'obs', true)).toBe(true)
    expect(resetsOnLeave('obs', 'settings', true)).toBe(true)
    expect(resetsOnLeave('style', 'home', true)).toBe(true)
    expect(resetsOnLeave('settings', 'settings', true)).toBe(false)
    expect(resetsOnLeave('settings', 'home', false)).toBe(false)
    expect(resetsOnLeave('home', 'images', true)).toBe(false)
  })
})
