import {describe, expect, it} from 'vitest'
import {
  ARROW_FIELDS, ARROW_LEFT, ARROW_RIGHT, CELL_COUNT, FIELD_SIZE_FIELDS, LIMITS, MAIN_FIELDS, PADDING_FIELDS, SWITCHERS,
  colorInput, cycle, formatValue, hexToColor, option, parseInput, sanitize, sliderBoxes, sliderValue, soundVolume,
  spriteColor, switched, withArrow, withColor, withDefaultFile, withFiltration, withValue, withVolume,
} from './settings'
import {config} from '../../test/states'
import {saveBorder, SAVE_BORDER, SAVE_BORDER_HOT} from './theme'
import {text} from './text'

const byEl = (el: string) => [...MAIN_FIELDS, ...ARROW_FIELDS].find((f) => f.el === el)!

describe('number fields', () => {
  it('match the Rulka inputs: order, labels, char limits', () => {
    expect(MAIN_FIELDS.map((f) => [f.el, f.label, f.chars])).toEqual([
      ['RollSpeed', 'SPEED', 4],
      ['Acceleration', 'ACCELERATION', 4],
      ['Decceleration', 'DECCELERATION', 4],
      ['EvenTime', 'ROLL_TIME', 3],
      ['CellWidth', 'WIDTH', 4],
      ['CellHeight', 'HEIGHT', 4],
      ['CellGap', 'GAP', 4],
      ['CellCount', 'CELL_COUNT', 2],
    ])
    expect(ARROW_FIELDS.map((f) => [f.el, f.chars, f.percent])).toEqual([
      ['ArrowSize', 3, true],
      ['ArrowPivot', 3, true],
      ['ArrowAttach', 4, true],
    ])
    for (const f of [...FIELD_SIZE_FIELDS, ...PADDING_FIELDS]) expect(f.chars).toBe(4)
  })

  it('use the Config.md ranges', () => {
    const range = (el: string) => [byEl(el).min, byEl(el).max]
    expect(range('RollSpeed')).toEqual([1, 9999])
    expect(range('Acceleration')).toEqual([0, 9999])
    expect(range('Decceleration')).toEqual([1, 9999])
    expect(range('EvenTime')).toEqual([0, 999])
    expect(range('CellWidth')).toEqual([1, 1600])
    expect(range('CellHeight')).toEqual([1, 900])
    expect(range('CellGap')).toEqual([0, 1600])
    expect(range(CELL_COUNT)).toEqual([1, 99])
    expect(range('ArrowSize')).toEqual([1, 100])
    expect(range('ArrowPivot')).toEqual([0, 100])
    expect(range('ArrowAttach')).toEqual([0, 1000])
    expect(FIELD_SIZE_FIELDS.map((f) => f.max)).toEqual([800, 800, 500, 500])
    expect(PADDING_FIELDS.map((f) => f.max)).toEqual([500, 500, 250, 250])
    expect(LIMITS.fieldSide).toEqual([0, 800])
  })

  it('show the module defaults', () => {
    const c = config()
    expect(MAIN_FIELDS.slice(0, 7).map((f) => formatValue(f.get(c), f.percent))).toEqual(
      ['2000', '800', '300', '2', '1000', '196', '10'])
    expect(ARROW_FIELDS.map((f) => formatValue(f.get(c), f.percent))).toEqual(['50', '85', '60'])
    expect(FIELD_SIZE_FIELDS.map((f) => formatValue(f.get(c)))).toEqual(['10', '10', '10', '10'])
    expect(PADDING_FIELDS.map((f) => formatValue(f.get(c)))).toEqual(['15', '15', '15', '15'])
    expect(PADDING_FIELDS.map((f) => f.mark).join('')).toBe('→←↓↑')
  })

  it('have labels in the string table', () => {
    for (const f of [...MAIN_FIELDS, ...ARROW_FIELDS]) expect(text(f.label!)).not.toBe(f.label)
  })
})

describe('input', () => {
  const speed = byEl('RollSpeed')

  it('keeps digits and a leading minus, up to the char limit', () => {
    expect(sanitize('12a3', 4)).toBe('123')
    expect(sanitize('-5', 4)).toBe('-5')
    expect(sanitize('5-', 4)).toBe('5')
    expect(sanitize('123456', 4)).toBe('1234')
    expect(sanitize('1.5', 3)).toBe('15')
  })

  it('parses like UIDataReader.ConfigValueChanged', () => {
    expect(parseInput('', speed)).toEqual({text: '', value: null})
    expect(parseInput('1500', speed)).toEqual({text: '1500', value: 1500})
    expect(parseInput('0', speed)).toEqual({text: '1', value: 1})
    expect(parseInput('-', speed)).toEqual({text: '1', value: 1})
    expect(parseInput('-7', byEl('Acceleration'))).toEqual({text: '0', value: 0})
    expect(parseInput('99999', speed)).toEqual({text: '9999', value: 9999})
  })

  it('stores percent fields as fractions', () => {
    expect(parseInput('85', byEl('ArrowPivot'))).toEqual({text: '85', value: 0.85})
    expect(parseInput('0', byEl('ArrowSize'))).toEqual({text: '1', value: 0.01})
    expect(formatValue(0.85, true)).toBe('85')
    expect(formatValue(0.07, true)).toBe('7')
    expect(formatValue(187)).toBe('187')
  })

  it('sets a copy of the config', () => {
    const c = config()
    const out = withValue(c, speed, 1234)
    expect(out.moveSpeed).toBe(1234)
    expect(c.moveSpeed).toBe(2000)
    expect(withValue(c, ARROW_FIELDS[0], 0.3).arrowConfig.cellCoverage).toBe(0.3)
    expect(withValue(c, PADDING_FIELDS[2], 40).imageParameters.padding.top).toBe(40)
    expect(withValue(c, FIELD_SIZE_FIELDS[1], 50).fieldSize.right).toBe(50)
    for (const f of MAIN_FIELDS.slice(0, 7)) expect(f.get(withValue(c, f, 7))).toBe(7)
    // Cell count is not a config field.
    const n = MAIN_FIELDS.find((f) => f.el === CELL_COUNT)!
    expect(withValue(c, n, 3)).toEqual(c)
    expect(n.get(c)).toBe(0)
  })
})

describe('switchers', () => {
  it('cycle like EnumSwitcher.Switch', () => {
    expect([0, 1, 2].map((v) => cycle(v, 3))).toEqual([1, 2, 0])
    expect(cycle(3, 4)).toBe(0)
    expect(cycle(-1, 3)).toBe(0)
  })

  it('show the option of the config and step it', () => {
    const c = config()
    expect(option(SWITCHERS.randomMode, c)).toBe(1)
    expect(option(SWITCHERS.imageFill, c)).toBe(1)
    expect(option(SWITCHERS.cellMode, c)).toBe(0)

    let x = c
    const seen = []
    for (let i = 0; i < 4; i++) {
      x = switched(SWITCHERS.randomMode, x)
      seen.push(x.allowDuplicates)
    }
    expect(seen).toEqual([2, 3, 0, 1])
    expect(switched(SWITCHERS.cellMode, c).cellMode).toBe(1)
    expect(switched(SWITCHERS.imageFill, c).imageParameters.imageFill).toBe(2)
    expect(c.allowDuplicates).toBe(1)
  })

  it('show option 0 for an unknown value', () => {
    const c = config()
    c.cellMode = 3
    expect(option(SWITCHERS.cellMode, c)).toBe(0)
    expect(switched(SWITCHERS.cellMode, c).cellMode).toBe(1)
  })

  it('pair every icon with a tooltip key', () => {
    for (const sw of Object.values(SWITCHERS)) {
      expect(sw.icons).toHaveLength(sw.tooltips.length)
      for (const k of sw.tooltips) expect(text(k)).not.toBe(k)
    }
  })

  it('toggle filtration', () => {
    expect(withFiltration(config(), true).imageParameters.filtation).toBe(true)
  })
})

describe('customization', () => {
  it('toggles arrows', () => {
    const c = config()
    expect(withArrow(c, ARROW_LEFT, true).arrowsPresence).toEqual([true, true])
    expect(withArrow(c, ARROW_RIGHT, false).arrowsPresence).toEqual([false, false])
    const bare = {...config(), arrowsPresence: undefined} as unknown as ReturnType<typeof config>
    expect(withArrow(bare, ARROW_LEFT, true).arrowsPresence).toEqual([true, true])
  })

  it('converts colors', () => {
    expect(hexToColor('#ff8000', 0.5)).toEqual({r: 1, g: 128 / 255, b: 0, a: 0.5})
    expect(() => hexToColor('red')).toThrow()
    expect(colorInput({r: 1, g: 0, b: 0, a: 0.2})).toBe('#ff0000')
  })

  it('reads and sets sprite colors', () => {
    const c = config()
    expect(colorInput(spriteColor(c, 'SPRITE_BACKGROUND_IMG', 'outerColor'))).toBe('#26b633')
    expect(colorInput(spriteColor(c, 'SPRITE_CELL_EVEN_IMG', 'innerColor'))).toBe('#121212')
    expect(spriteColor(c, 'NOPE', 'innerColor')).toEqual({r: 1, g: 1, b: 1, a: 1})
    const out = withColor(c, 'SPRITE_CELL_ODD_IMG', 'outerColor', '#ff0000')
    expect(colorInput(spriteColor(out, 'SPRITE_CELL_ODD_IMG', 'outerColor'))).toBe('#ff0000')
    expect(colorInput(spriteColor(c, 'SPRITE_CELL_ODD_IMG', 'outerColor'))).toBe('#34873b')
    expect(withColor(c, 'NOPE', 'outerColor', '#ff0000')).toEqual(c)
  })

  it('sets volumes, adding missing sounds', () => {
    const c = config()
    expect(soundVolume(c, 'ARROW_SOUND_IMG')).toBe(1)
    expect(soundVolume(withVolume(c, 'ARROW_SOUND_IMG', 0.25), 'ARROW_SOUND_IMG')).toBe(0.25)
    const added = withVolume(c, 'SOUND_BUTTON_STOP_CLICK_IMG', 2)
    expect(added.customSounds).toHaveLength(c.customSounds.length + 1)
    expect(soundVolume(added, 'SOUND_BUTTON_STOP_CLICK_IMG')).toBe(1)
    expect(soundVolume(withVolume(c, 'X', -1), 'X')).toBe(0)
    const bare = {...config(), customSounds: undefined} as unknown as ReturnType<typeof config>
    expect(soundVolume(bare, 'X')).toBe(1)
    expect(withVolume(bare, 'X', 0.5).customSounds).toHaveLength(1)
  })

  it('resets a custom file', () => {
    const c = config()
    c.customSounds[0].filePath = '/a.mp3'
    c.customSprites[1].filePath = '/b.png'
    expect(withDefaultFile(c, 'customSounds', c.customSounds[0].elementID).customSounds[0].filePath).toBe('')
    expect(withDefaultFile(c, 'customSprites', c.customSprites[1].elementID).customSprites[1].filePath).toBe('')
    expect(withDefaultFile(c, 'customSprites', 'NOPE')).toEqual(c)
  })

  it('places the volume slider parts', () => {
    expect(sliderBoxes(1)).toEqual({fill: 54, handle: 45})
    expect(sliderBoxes(0)).toEqual({fill: 10, handle: 1})
    expect(sliderBoxes(2)).toEqual(sliderBoxes(1))
    expect(sliderValue(54)).toBe(1)
    expect(sliderValue(32)).toBe(0.5)
    expect(sliderValue(0)).toBe(0)
  })
})

describe('save button', () => {
  it('is red while unsaved', () => {
    expect(saveBorder(true)).toBe(SAVE_BORDER_HOT)
    expect(saveBorder(false)).toBe(SAVE_BORDER)
    expect(SAVE_BORDER_HOT).toBe('#c71f29')
    expect(SAVE_BORDER).toBe('#397ccd')
  })
})

describe('text', () => {
  it('falls back to the key', () => {
    expect(text('NO_SUCH_KEY')).toBe('NO_SUCH_KEY')
    expect(text('SPEED')).toBe('Скорость')
  })
})
