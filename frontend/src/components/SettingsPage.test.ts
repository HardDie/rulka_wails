import {fireEvent, render} from '@testing-library/svelte'
import {afterEach, describe, expect, it} from 'vitest'
import SettingsPage from './SettingsPage.svelte'
import {config} from '../../test/states'
import {draftOf, soundFile, validate, withSoundFile, type Draft} from '../lib/form'
import {setLanguage} from '../lib/i18n'

const one = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-el="${name}"]`)!
const input = (c: HTMLElement, name: string) => one(c, name).querySelector('input')!
const draft = (): Draft => draftOf({config: config(), language: 'ru', overlay: {enabled: false, port: 4747}})

// Renders the page over a draft it updates, like App.svelte.
function mount(d = draft()) {
  const changes: Draft[] = []
  const r = render(SettingsPage, {draft: d, errors: validate(d), onchange: (x: Draft) => changes.push(x)})
  const update = async (x: Draft) => r.rerender({draft: x, errors: validate(x), onchange: (y: Draft) => changes.push(y)})
  return {...r, changes, update}
}

describe('SettingsPage', () => {
  afterEach(() => setLanguage('ru'))

  it('nine groups in order, each with a title', () => {
    const {container} = mount()
    const cards = [...container.querySelectorAll<HTMLElement>('[data-el="SettingsPage"] > section')]
    expect(cards.map((c) => c.dataset.el)).toEqual([
      'SetSpin', 'SetCells', 'SetChoosing', 'SetImage', 'SetArrows', 'SetField', 'SetSounds', 'SetSoundFiles', 'SetLanguage',
    ])
    expect(cards.map((c) => c.querySelector('h2')!.textContent)).toEqual([
      'Вращение', 'Ячейки', 'Выбор картинок', 'Картинка в ячейке', 'Стрелки', 'Поле', 'Звуки', 'Файлы звуков', 'Язык',
    ])
  })

  it('shows the module defaults', () => {
    const {container} = mount()
    const values = [
      'moveSpeed', 'acceleration', 'decceleration', 'evenMoveTimer', 'cellWidth', 'cellHeight', 'cellGap', 'cellCount',
      'paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom', 'fieldLeft', 'fieldRight', 'fieldTop', 'fieldBottom',
    ].map((n) => input(container, n).value)
    expect(values).toEqual(['2000', '800', '300', '2', '1000', '196', '10', '5', '15', '15', '15', '15', '10', '10', '10', '10'])
    expect(input(container, 'volume:BACKGROUND_MUSIC_IMG').value).toBe('100')
    expect(input(container, 'volume:SOUND_BUTTON_STOP_CLICK_IMG').value).toBe('100')
    const checked = (el: string) => [...one(container, el).querySelectorAll('input')].filter((i) => i.checked).map((i) => i.value)
    expect(checked('Rotation')).toEqual(['0'])
    expect(checked('CellMode')).toEqual(['0'])
    expect(checked('Order')).toEqual(['1'])
    expect(checked('Size')).toEqual(['1'])
    expect(checked('Language')).toEqual(['ru'])
    expect(input(container, 'Smooth').checked).toBe(false)
    expect(input(container, 'ArrowLeftOn').checked).toBe(false)
    expect(input(container, 'ArrowRightOn').checked).toBe(true)
    expect(input(container, 'arrowSize').value).toBe('50')
  })

  it('every field has a label and a hint; radios show plain names, no icons', () => {
    const {container} = mount()
    expect(container.querySelectorAll('img')).toHaveLength(0)
    expect(one(container, 'moveSpeedField/Hint').textContent).toBe('Полная скорость ленты, пикселей в секунду.')
    expect([...one(container, 'CellMode').querySelectorAll('label')].map((l) => l.textContent!.trim())).toEqual(['Открытые', 'Закрытые'])
    expect([...one(container, 'Rotation').querySelectorAll('label')].map((l) => l.textContent!.trim())).toEqual(['0°', '90°', '180°', '270°'])
    expect([...one(container, 'Language').querySelectorAll('label')].map((l) => l.textContent!.trim())).toEqual(['Русский', 'English'])
    // Order and size: the hint of the chosen option.
    expect(one(container, 'OrderField/Hint').textContent).toBe('Картинка не видна дважды одновременно.')
    expect(one(container, 'SizeField/Hint').textContent).toBe('В ячейку, с сохранением пропорций.')
  })

  it('typing keeps digits only and sends the unclamped value', async () => {
    const {container, changes} = mount()
    const speed = input(container, 'moveSpeed')
    await fireEvent.input(speed, {target: {value: '12a345'}})
    expect(speed.value).toBe('12345')
    expect(changes.at(-1)!.config.moveSpeed).toBe(12345)
    await fireEvent.input(speed, {target: {value: ''}})
    expect(Number.isNaN(changes.at(-1)!.config.moveSpeed)).toBe(true)
  })

  it('an invalid field is red with "Allowed: min–max"', async () => {
    const {container, update} = mount()
    const d = draft()
    d.config.moveSpeed = 0
    d.config.fieldSize.top = 600
    await update(d)
    expect(one(container, 'moveSpeed').dataset.invalid).toBe('')
    expect(one(container, 'moveSpeed/Error').textContent).toBe('Допустимо: 1–9999')
    expect(one(container, 'cellGap').dataset.invalid).toBeUndefined()
    expect(one(container, 'FieldPaddingY/Error').textContent!.trim()).toBe('Допустимо: 0–500')
    expect(one(container, 'fieldTop').dataset.invalid).toBe('')
    expect(one(container, 'fieldBottom').dataset.invalid).toBeUndefined()
  })

  it('cell count rewrites the height; rotation recounts', async () => {
    const {container, changes} = mount()
    await fireEvent.input(input(container, 'cellCount'), {target: {value: '3'}})
    expect(changes.at(-1)!.config.cellHeight).toBe(333)
    one(container, 'Rotation/90').querySelector('input')!.click()
    expect(changes.at(-1)!.config.startRotation).toBe(90)
    expect(changes.at(-1)!.config.cellHeight).toBe(187)
  })

  it('radios, checkboxes, volumes and language edit the draft', async () => {
    const {container, changes} = mount()
    const radio = (el: string, v: string) => one(container, `${el}/${v}`).querySelector('input')!.click()
    radio('CellMode', '2')
    expect(changes.at(-1)!.config.cellMode).toBe(2)
    radio('Order', '3')
    expect(changes.at(-1)!.config.allowDuplicates).toBe(3)
    radio('Size', '2')
    expect(changes.at(-1)!.config.imageParameters.imageFill).toBe(2)
    radio('Language', 'en')
    expect(changes.at(-1)!.language).toBe('en')
    input(container, 'Smooth').click()
    expect(changes.at(-1)!.config.imageParameters.filtation).toBe(true)
    input(container, 'ArrowLeftOn').click()
    expect(changes.at(-1)!.config.arrowsPresence).toEqual([true, true])
    input(container, 'ArrowRightOn').click()
    expect(changes.at(-1)!.config.arrowsPresence).toEqual([false, false])
    await fireEvent.input(input(container, 'volume:ROLL_WINNER_IMG'), {target: {value: '50'}})
    expect(changes.at(-1)!.config.customSounds.find((s) => s.elementID === 'ROLL_WINNER_IMG')!.volume).toBe(0.5)
    await fireEvent.input(input(container, 'paddingLeft'), {target: {value: '7'}})
    expect(changes.at(-1)!.config.imageParameters.padding.left).toBe(7)
  })

  it('arrow size: a percent field in Arrows with a label, a hint and a range', async () => {
    const {container, changes, update} = mount()
    const field = one(one(container, 'SetArrows'), 'arrowSizeField')
    expect(field.querySelector('[data-el="arrowSizeField/Hint"]')!.textContent).toBe('Высота стрелки в процентах от высоты ячейки.')
    expect(field.textContent).toContain('Размер стрелок')
    expect(one(container, 'arrowSize').textContent).toContain('%')
    await fireEvent.input(input(container, 'arrowSize'), {target: {value: '75'}})
    expect(changes.at(-1)!.config.arrowConfig.cellCoverage).toBe(0.75)
    const d = draft()
    d.config.arrowConfig.cellCoverage = 0
    await update(d)
    expect(one(container, 'arrowSize').dataset.invalid).toBe('')
    expect(one(container, 'arrowSize/Error').textContent).toBe('Допустимо: 1–100')
  })

  it('English names after a language switch', () => {
    setLanguage('en')
    const {container} = mount()
    expect(one(container, 'SetSpin').querySelector('h2')!.textContent).toBe('Spin')
    expect(one(container, 'moveSpeedField').querySelector('[data-i18n="PORT_SET_SPEED"]')!.textContent).toBe('Speed')
    expect(one(container, 'VolumeSTOP').textContent).toContain('Stop button')
  })

  it('renders nothing until the form arrives', () => {
    const {container} = render(SettingsPage, {draft: null})
    expect(one(container, 'SettingsPage').children).toHaveLength(0)
  })

  it('works without onchange', async () => {
    const {container} = render(SettingsPage, {draft: draft()})
    await fireEvent.input(input(container, 'moveSpeed'), {target: {value: '5x'}})
    expect(input(container, 'moveSpeed').value).toBe('5')
  })

  describe('sound files (ADR 022)', () => {
    const name = (c: HTMLElement, key: string) => one(c, `SoundFile${key}/Name`).textContent!.trim()
    const button = (c: HTMLElement, el: string) => one(c, el) as HTMLButtonElement

    it('one row per sound: name, Choose and Reset; Default with Reset off', () => {
      const {container} = mount()
      const rows = [...one(container, 'SetSoundFiles').querySelectorAll<HTMLElement>('[role="group"]')]
      expect(rows.map((r) => r.dataset.el)).toEqual(['SoundFileMUSIC', 'SoundFileARROW', 'SoundFileWINNER', 'SoundFileSTOP'])
      expect(rows.map((r) => r.querySelector('.label')!.textContent)).toEqual(['Фоновая музыка', 'Щелчок стрелки', 'Победитель', 'Кнопка «Стоп»'])
      expect(name(container, 'MUSIC')).toBe('Стандартный')
      expect(button(container, 'SoundFileMUSIC/Choose').textContent).toBe('Выбрать')
      expect(button(container, 'SoundFileMUSIC/Reset').textContent).toBe('Сбросить')
      expect(button(container, 'SoundFileMUSIC/Reset').disabled).toBe(true)
      expect(one(container, 'SoundFileSTOP/Hint').textContent).toContain('MP3, WAV или OGG')
    })

    it('Choose puts the picked path in the draft; a cancel changes nothing', async () => {
      const picks = ['/home/u/Music/my tick.ogg', '']
      const d = draft()
      const changes: Draft[] = []
      const {container} = render(SettingsPage, {
        draft: d, errors: {}, onchange: (x: Draft) => changes.push(x),
        onpicksound: () => Promise.resolve(picks.shift()!),
      })
      await fireEvent.click(one(container, 'SoundFileARROW/Choose'))
      await Promise.resolve()
      expect(changes).toHaveLength(1)
      expect(soundFile(changes[0].config, 'ARROW_SOUND_IMG')).toBe('/home/u/Music/my tick.ogg')
      expect(soundFile(changes[0].config, 'BACKGROUND_MUSIC_IMG')).toBe('')
      await fireEvent.click(one(container, 'SoundFileARROW/Choose'))
      await Promise.resolve()
      expect(changes).toHaveLength(1)
    })

    it('shows the file name with the path as title; Reset clears it', async () => {
      const d = withSoundFile(draft(), 'ROLL_WINNER_IMG', 'C:\\Sounds\\win.wav')
      const {container, changes} = mount(d)
      expect(name(container, 'WINNER')).toBe('win.wav')
      expect(one(container, 'SoundFileWINNER/Name').title).toBe('C:\\Sounds\\win.wav')
      expect(button(container, 'SoundFileWINNER/Reset').disabled).toBe(false)
      await fireEvent.click(one(container, 'SoundFileWINNER/Reset'))
      expect(soundFile(changes.at(-1)!.config, 'ROLL_WINNER_IMG')).toBe('')
    })

    it('Choose without a picker does nothing', async () => {
      const {container, changes} = mount()
      await fireEvent.click(one(container, 'SoundFileMUSIC/Choose'))
      await Promise.resolve()
      expect(changes).toHaveLength(0)
    })
  })
})
