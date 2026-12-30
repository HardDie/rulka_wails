// The Settings page and the save model (ADR 017 §7–§10), against the Wails mock.
// Go's side (one call applies and writes, clamps, rejects) is bindings/settings_test.go.
import {expect, test} from './fixtures'
import {makeState} from '../test/states'
import type {Page} from '@playwright/test'

// Folder for the two screenshots; the test is skipped without it.
const SHOTS = process.env.SETTINGS_SHOTS

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
const field = (page: Page, name: string) => el(page, name).locator('input')
const radio = (page: Page, group: string, value: string | number) => el(page, `${group}/${value}`).locator('input')
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls as unknown[][])
const saves = async (page: Page) => (await calls(page)).filter((c) => c[0] === 'Settings.Save').map((c) => c[1] as any)
const mockState = (page: Page) => page.evaluate(() => (window as any).__wailsState)
const save = (page: Page) => el(page, 'SaveChanges')

async function openSettings(page: Page) {
  await page.goto('/')
  await el(page, 'NavSettings').click()
  await expect(field(page, 'moveSpeed')).toHaveValue('2000')
}

test.describe('settings page', () => {
  test.use({viewport: {width: 1920, height: 1080}, wailsState: makeState({images: 10, cells: [4, 2, 1, 5, 8]})})

  test('nine groups with the module defaults; no Rulka windows', async ({page}) => {
    await openSettings(page)
    await expect(el(page, 'SettingsPage').locator(':scope > section > h2')).toHaveText([
      'Вращение', 'Ячейки', 'Выбор картинок', 'Картинка в ячейке', 'Стрелки', 'Поле', 'Звуки', 'Файлы звуков', 'Язык',
    ])
    const values = await el(page, 'SettingsPage').locator('input[inputmode="numeric"]').evaluateAll(
      (els) => els.map((e) => (e as HTMLInputElement).value))
    expect(values).toEqual([
      '2000', '800', '300', '2', '1000', '196', '10', '5', '15', '15', '15', '15', '50', '10', '10', '10', '10',
      '100', '100', '100', '100',
    ])
    for (const gone of ['CustomizationWindowPrefab', 'MainSettings', 'PlainSave', 'Windows']) {
      await expect(el(page, gone), gone).toHaveCount(0)
    }
    await expect(save(page)).toBeDisabled()
    await expect(el(page, 'SettingsPage').locator('img')).toHaveCount(0)
  })

  test('edit, Save, reload: the value persists', async ({page}) => {
    await openSettings(page)
    await field(page, 'moveSpeed').fill('1500')
    await expect(el(page, 'SaveNote')).toHaveText('Есть несохранённые изменения')
    // A live preview (ADR 024): Go applies it, nothing is saved.
    await expect.poll(async () => (await mockState(page)).config.moveSpeed).toBe(1500)
    expect(await saves(page)).toEqual([])
    await expect(save(page)).toBeEnabled()
    await save(page).click()
    await expect(save(page)).toBeDisabled()
    await expect(el(page, 'SaveNote')).toHaveCount(0)
    expect((await saves(page)).map((f) => f.config.moveSpeed)).toEqual([1500])
    expect((await mockState(page)).config.moveSpeed).toBe(1500)

    await page.reload()
    await el(page, 'NavSettings').click()
    await expect(field(page, 'moveSpeed')).toHaveValue('1500')
    await expect(save(page)).toBeDisabled()
  })

  test('the Save bar sticks to the bottom while the page scrolls', async ({page}) => {
    await openSettings(page)
    const bottom = async () => {
      const b = (await el(page, 'SaveBar').boundingBox())!
      return b.y + b.height
    }
    const before = await bottom()
    expect(before).toBeGreaterThan(1000)
    expect(before).toBeLessThanOrEqual(1060)
    await el(page, 'SetLanguage').scrollIntoViewIfNeeded()
    expect(await bottom()).toBeCloseTo(before, 0)
  })

  test('an invalid value blocks Save and shows the range; digits only', async ({page}) => {
    await openSettings(page)
    await field(page, 'moveSpeed').fill('0')
    await expect(el(page, 'moveSpeed')).toHaveAttribute('data-invalid', '')
    await expect(el(page, 'moveSpeed/Error')).toHaveText('Допустимо: 1–9999')
    await expect(el(page, 'SaveNote')).toHaveText('Исправьте поля, выделенные красным')
    await expect(save(page)).toBeDisabled()
    // No clamping in the frontend: the typed number stays.
    await expect(field(page, 'moveSpeed')).toHaveValue('0')

    await field(page, 'moveSpeed').fill('')
    await expect(el(page, 'moveSpeed/Error')).toHaveText('Допустимо: 1–9999')
    await field(page, 'moveSpeed').pressSequentially('12a3')
    await expect(field(page, 'moveSpeed')).toHaveValue('123')
    await expect(el(page, 'moveSpeed/Error')).toHaveCount(0)
    await expect(save(page)).toBeEnabled()

    await field(page, 'fieldTop').fill('600')
    await expect(el(page, 'FieldPaddingY/Error')).toHaveText('Допустимо: 0–500')
    await expect(save(page)).toBeDisabled()
    await field(page, 'fieldTop').fill('10')
    await field(page, 'volume:ROLL_WINNER_IMG').fill('101')
    await expect(el(page, 'volume:ROLL_WINNER_IMG/Error')).toHaveText('Допустимо: 0–100')
    await field(page, 'volume:ROLL_WINNER_IMG').fill('50')
    await save(page).click()
    const [sent] = await saves(page)
    expect(sent.config.moveSpeed).toBe(123)
    expect(sent.config.customSounds.find((s: any) => s.elementID === 'ROLL_WINNER_IMG').volume).toBe(0.5)
  })

  test('sound files: Choose, Save, reload, Reset (ADR 022)', async ({page}) => {
    await openSettings(page)
    const sentFile = (f: any) => f.config.customSounds.find((s: any) => s.elementID === 'ARROW_SOUND_IMG')?.filePath
    await expect(el(page, 'SoundFileARROW/Name')).toHaveText('Стандартный')
    await expect(el(page, 'SoundFileARROW/Reset')).toBeDisabled()
    // A cancelled picker changes nothing.
    await el(page, 'SoundFileARROW/Choose').click()
    await expect(save(page)).toBeDisabled()
    await page.evaluate(() => ((window as any).__wailsSoundPick = '/home/streamer/Music/tick.ogg'))
    await el(page, 'SoundFileARROW/Choose').click()
    await expect(el(page, 'SoundFileARROW/Name')).toHaveText('tick.ogg')
    await expect(el(page, 'SoundFileARROW/Reset')).toBeEnabled()
    expect(await saves(page)).toEqual([])
    await save(page).click()
    await expect(save(page)).toBeDisabled()
    expect((await saves(page)).map(sentFile)).toEqual(['/home/streamer/Music/tick.ogg'])

    await page.reload()
    await el(page, 'NavSettings').click()
    await expect(el(page, 'SoundFileARROW/Name')).toHaveText('tick.ogg')
    await el(page, 'SoundFileARROW/Reset').click()
    await expect(el(page, 'SoundFileARROW/Name')).toHaveText('Стандартный')
    await save(page).click()
    await expect(save(page)).toBeDisabled()
    expect((await saves(page)).map(sentFile)).toEqual([''])
  })

  test('arrow size: percent of the cell height; Save redraws the arrow', async ({page}) => {
    await openSettings(page)
    const arrow = async () => (await el(page, 'ArrowRight').boundingBox())!
    // Default 50 % of the 196 px cell (ADR 009, SetupArrow).
    const before = await arrow()
    expect(before.height).toBeCloseTo(98, 1)
    await expect(field(page, 'arrowSize')).toHaveValue('50')
    await expect(el(page, 'arrowSize')).toContainText('%')

    await field(page, 'arrowSize').fill('101')
    await expect(el(page, 'arrowSize/Error')).toHaveText('Допустимо: 1–100')
    await expect(save(page)).toBeDisabled()
    await field(page, 'arrowSize').fill('0')
    await expect(el(page, 'arrowSize/Error')).toHaveText('Допустимо: 1–100')

    // Invalid values are not previewed: the arrow keeps its size.
    expect((await arrow()).height).toBeCloseTo(98, 1)
    await field(page, 'arrowSize').fill('100')
    // A live preview: the arrow grows before Save (ADR 024).
    await expect.poll(async () => (await arrow()).height).toBeCloseTo(196, 1)
    await save(page).click()
    await expect(save(page)).toBeDisabled()
    expect((await saves(page)).map((f) => f.config.arrowConfig.cellCoverage)).toEqual([1])
    const after = await arrow()
    expect(after.width).toBeCloseTo((133 * 196) / 99, 1)
    // Centred on the same line: the box grows up and down by half each.
    expect(after.y + after.height / 2).toBeCloseTo(before.y + before.height / 2, 1)

    await page.reload()
    await el(page, 'NavSettings').click()
    await expect(field(page, 'arrowSize')).toHaveValue('100')
    expect((await arrow()).height).toBeCloseTo(196, 1)
  })

  test('cell count rewrites the height; height changes the count', async ({page}) => {
    await openSettings(page)
    await field(page, 'cellCount').fill('3')
    // (1020 − 2·10) / 3 = 333.
    await expect(field(page, 'cellHeight')).toHaveValue('333')
    await field(page, 'cellHeight').fill('100')
    await expect(field(page, 'cellCount')).toHaveValue('9')
    await field(page, 'cellCount').fill('100')
    await expect(el(page, 'cellCount/Error')).toHaveText('Допустимо: 1–99')
    await expect(save(page)).toBeDisabled()
  })

  test('radio groups: rotation, cell mode, order, size; checkboxes', async ({page}) => {
    await openSettings(page)
    await expect(radio(page, 'Rotation', 0)).toBeChecked()
    await radio(page, 'Rotation', 90).check()
    // Recounted as Go does: 7 cells of 187.
    await expect(field(page, 'cellHeight')).toHaveValue('187')
    await expect(field(page, 'cellCount')).toHaveValue('7')
    await radio(page, 'CellMode', 2).check()
    await expect(el(page, 'CellMode').locator('label')).toHaveText(['Открытые', 'Закрытые'])
    await radio(page, 'Order', 3).check()
    await expect(el(page, 'OrderField/Hint')).toHaveText('Один перемешанный порядок по кругу.')
    await radio(page, 'Size', 2).check()
    await expect(el(page, 'SizeField/Hint')).toHaveText('Заполняет ячейку, пропорции меняются.')
    await field(page, 'Smooth').check()
    await field(page, 'ArrowLeftOn').check()
    // Shown at once (ADR 024): the left arrow is in the work window.
    await expect(el(page, 'ArrowLeft')).toHaveCount(1)
    await save(page).click()
    await expect(save(page)).toBeDisabled()
    const st = await mockState(page)
    expect([st.config.startRotation, st.config.cellHeight, st.config.cellMode, st.config.allowDuplicates]).toEqual([90, 187, 2, 3])
    expect([st.config.imageParameters.imageFill, st.config.imageParameters.filtation, st.config.arrowsPresence]).toEqual([2, true, [true, true]])
    await expect(el(page, 'ArrowLeft')).toHaveCount(1)
    await page.reload()
    await el(page, 'NavSettings').click()
    await expect(radio(page, 'Rotation', 90)).toBeChecked()
    await expect(radio(page, 'CellMode', 2)).toBeChecked()
    await expect(radio(page, 'Order', 3)).toBeChecked()
    await expect(radio(page, 'Size', 2)).toBeChecked()
  })

  test('language: shows at once, Save keeps it after reload', async ({page}) => {
    await openSettings(page)
    await radio(page, 'Language', 'en').check()
    await expect(el(page, 'NavHome')).toHaveAccessibleName('Home')
    await save(page).click()
    await expect(save(page)).toBeDisabled()
    await expect(el(page, 'NavHome')).toHaveAccessibleName('Home')
    expect(await el(page, 'PanelNav').locator('button').evaluateAll((b) => b.map((x) => x.title))).toEqual(['Home', 'Images', 'Settings', 'Style', 'OBS'])
    await expect(el(page, 'SetSpin').locator('h2')).toHaveText('Spin')
    expect((await saves(page)).map((f) => f.language)).toEqual(['en'])
    await page.reload()
    await expect(page.locator('[data-i18n="PORT_HOME_ROLL"]')).toHaveText('Roll')
    await el(page, 'NavSettings').click()
    await expect(radio(page, 'Language', 'en')).toBeChecked()
  })

  test('a failed save shows the error; the draft stays and Save retries', async ({page}) => {
    await openSettings(page)
    await page.evaluate(() => ((window as any).__wailsSaveError = 'save config: disk full'))
    await field(page, 'cellGap').fill('20')
    await save(page).click()
    await expect(el(page, 'SaveError')).toContainText('disk full')
    await expect(field(page, 'cellGap')).toHaveValue('20')
    await page.evaluate(() => ((window as any).__wailsSaveError = ''))
    await save(page).click()
    await expect(el(page, 'SaveError')).toHaveCount(0)
    await expect(save(page)).toBeDisabled()
    expect((await mockState(page)).config.cellGap).toBe(20)
  })
})

test.describe('settings screenshot', () => {
  test.skip(!SHOTS, 'set SETTINGS_SHOTS to a folder')
  test.use({viewport: {width: 1920, height: 1080}, wailsState: makeState({images: 10, cells: [4, 2, 1, 5, 8]})})

  test('Settings at 1920x1080: top and scrolled bottom', async ({page}) => {
    await openSettings(page)
    await page.evaluate(() => document.fonts.ready)
    await field(page, 'moveSpeed').fill('0')
    await page.locator('body').click({position: {x: 5, y: 5}})
    await page.screenshot({path: `${SHOTS}/settings-p65-top.png`})
    await el(page, 'SetLanguage').scrollIntoViewIfNeeded()
    await page.screenshot({path: `${SHOTS}/settings-p65-bottom.png`})
  })
})

test.describe('leaving with unsaved edits', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  const edit = async (page: Page) => {
    await field(page, 'cellGap').fill('30')
    await expect(save(page)).toBeEnabled()
    // Shown at once (ADR 024).
    await expect.poll(async () => (await mockState(page)).config.cellGap).toBe(30)
  }
  const reset = async (page: Page) => {
    await expect.poll(async () => (await mockState(page)).config.cellGap).toBe(10)
    expect(await saves(page)).toEqual([])
    await expect(el(page, 'LeaveDialog')).toHaveCount(0)
  }

  test('leaving for Home or Images drops the edits; no dialog', async ({page}) => {
    await openSettings(page)
    await edit(page)
    await el(page, 'NavImages').click()
    await expect(el(page, 'ImagesPage')).toBeVisible()
    await reset(page)
    await el(page, 'NavSettings').click()
    await expect(field(page, 'cellGap')).toHaveValue('10')
    await expect(save(page)).toBeDisabled()
    await edit(page)
    await el(page, 'NavHome').click()
    await expect(el(page, 'HomePage')).toBeVisible()
    await reset(page)
  })

  test('Settings to OBS and back drops them too', async ({page}) => {
    await openSettings(page)
    await edit(page)
    await el(page, 'NavObs').click()
    await expect(el(page, 'ObsPage')).toBeVisible()
    await reset(page)
    await expect(el(page, 'SaveNote')).toHaveCount(0)
    await el(page, 'NavSettings').click()
    await expect(field(page, 'cellGap')).toHaveValue('10')
  })

  test('saved edits stay after leaving; a reload loads them', async ({page}) => {
    await openSettings(page)
    await edit(page)
    await save(page).click()
    await expect(save(page)).toBeDisabled()
    await field(page, 'moveSpeed').fill('1500')
    await expect.poll(async () => (await mockState(page)).config.moveSpeed).toBe(1500)
    await el(page, 'NavHome').click()
    await expect.poll(async () => (await mockState(page)).config.moveSpeed).toBe(2000)
    expect((await mockState(page)).config.cellGap).toBe(30)
    await page.reload()
    await el(page, 'NavSettings').click()
    await expect(field(page, 'cellGap')).toHaveValue('30')
    await expect(field(page, 'moveSpeed')).toHaveValue('2000')
  })

  test('a failed save keeps the edits on the page', async ({page}) => {
    await openSettings(page)
    await edit(page)
    await page.evaluate(() => ((window as any).__wailsSaveError = 'save config: disk full'))
    await save(page).click()
    await expect(el(page, 'SaveError')).toContainText('disk full')
    await expect(field(page, 'cellGap')).toHaveValue('30')
    await page.evaluate(() => ((window as any).__wailsSaveError = ''))
    await save(page).click()
    await expect(save(page)).toBeDisabled()
    expect((await mockState(page)).config.cellGap).toBe(30)
  })
})
