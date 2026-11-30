import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {expect, test} from './fixtures'
import {makeState, refState} from '../test/states'
import type {Locator, Page, TestInfo} from '@playwright/test'

type Box = [number, number, number, number]

const ref = (name: string) => readFileSync(fileURLToPath(new URL(`../../docs/wiki/images/${name}`, import.meta.url)))

async function box(l: Locator): Promise<Box> {
  const b = await l.boundingBox()
  if (!b) throw new Error('no box')
  return [b.x, b.y, b.width, b.height]
}

// Bounding box of the yellow frame (or white text) pixels of each region in a PNG,
// decoded in the page. Regions are layout boxes in reference px, scaled by 0.7.
type Kind = 'yellow' | 'white'
async function drawnBoxes(page: Page, png: Buffer, regions: [Kind, Box][]): Promise<(Box | null)[]> {
  return page.evaluate(
    async ({src, regions}) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const g = c.getContext('2d')!
      g.drawImage(img, 0, 0)
      const d = g.getImageData(0, 0, c.width, c.height).data
      const hit = {
        yellow: (r: number, gr: number, b: number) => r > 150 && gr > 150 && b < 110,
        white: (r: number, gr: number, b: number) => r > 150 && gr > 150 && b > 150,
      }
      return regions.map(([kind, [x, y, w, h]]) => {
        const k = 0.7
        let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
        for (let py = Math.floor(y * k); py < Math.ceil((y + h) * k); py++) {
          for (let px = Math.floor(x * k); px < Math.ceil((x + w) * k); px++) {
            const i = (py * c.width + px) * 4
            if (hit[kind](d[i], d[i + 1], d[i + 2])) {
              x0 = Math.min(x0, px)
              y0 = Math.min(y0, py)
              x1 = Math.max(x1, px)
              y1 = Math.max(y1, py)
            }
          }
        }
        return x1 < 0 ? null : ([x0, y0, x1 - x0 + 1, y1 - y0 + 1] as [number, number, number, number])
      })
    },
    {src: 'data:image/png;base64,' + png.toString('base64'), regions},
  )
}

// Port screenshot vs reference: the drawn frames and texts of each region
// have their centres within 3 px and sizes within 4 px.
async function compareShots(page: Page, info: TestInfo, refName: string, regions: Record<string, [Kind, Box]>) {
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
  await page.evaluate(() => document.fonts.ready)
  const shot = await page.screenshot({path: info.outputPath(refName.replace('ref-', 'port-'))})
  await info.attach('port', {body: shot, contentType: 'image/png'})
  const want = ref(refName)
  await info.attach('reference', {body: want, contentType: 'image/png'})
  const names = Object.keys(regions)
  const got = await drawnBoxes(page, shot, Object.values(regions))
  const exp = await drawnBoxes(page, want, Object.values(regions))
  names.forEach((n, i) => {
    const [a, b] = [got[i], exp[i]]
    expect(a, `${n}: port draws nothing`).not.toBeNull()
    expect(b, `${n}: reference draws nothing`).not.toBeNull()
    const centre = (q: Box) => [q[0] + q[2] / 2, q[1] + q[3] / 2]
    const [ca, cb] = [centre(a!), centre(b!)]
    const msg = `${n}: port ${a} ref ${b}`
    expect(Math.abs(ca[0] - cb[0]), msg).toBeLessThanOrEqual(3)
    expect(Math.abs(ca[1] - cb[1]), msg).toBeLessThanOrEqual(3)
    expect(Math.abs(a![2] - b![2]), msg).toBeLessThanOrEqual(4)
    expect(Math.abs(a![3] - b![3]), msg).toBeLessThanOrEqual(4)
  })
}

const mockState = (page: Page) => page.evaluate(() => (window as any).__wailsState)
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls as unknown[][])
const callNames = async (page: Page) => (await calls(page)).map((c) => c[0])
const main = (page: Page) => page.locator('[data-el="MainWindow"]')
const custom = (page: Page) => page.locator('[data-el="CustomizationWindowPrefab"]')
const input = (scope: Locator, el: string) => scope.locator(`[data-el="${el}"] input`).first()

test.describe('main tab vs ref-idle-10-images.png', () => {
  test.use({viewport: {width: 1344, height: 756}, wailsState: refState()})

  test('frames, labels and screenshot', async ({page}, info) => {
    await page.goto('/')
    await compareShots(page, info, 'ref-idle-10-images.png', {
      roll: ['yellow', [1775, 85, 64, 64]],
      regenerate: ['yellow', [1639, 85, 64, 64]],
      remove: ['yellow', [1571, 85, 64, 64]],
      rotate: ['yellow', [1435, 153, 64, 64]],
      cellMode: ['yellow', [1503, 153, 64, 64]],
      randomMode: ['yellow', [1571, 153, 64, 64]],
      imageFill: ['yellow', [1639, 153, 64, 64]],
      filtration: ['yellow', [1707, 153, 64, 64]],
      stop: ['yellow', [1775, 153, 64, 64]],
      trigger: ['yellow', [1437, 221, 200, 64]],
      period: ['yellow', [1641, 221, 200, 64]],
      timerPlay: ['yellow', [1437, 289, 64, 64]],
      timerBack: ['yellow', [1573, 289, 64, 64]],
      speed: ['yellow', [1437, 357, 100, 48]],
      count: ['yellow', [1437, 721, 100, 48]],
      speedLabel: ['white', [1545, 356, 294, 50]],
      timeLabel: ['white', [1545, 512, 294, 50]],
      countLabel: ['white', [1545, 720, 294, 50]],
      periodLabel: ['white', [1639, 289, 200, 64]],
    })
  })
})

test.describe('customization tab vs ref-settings-customization.png', () => {
  test.use({viewport: {width: 1344, height: 756}, wailsState: refState()})

  test('frames, samples and screenshot', async ({page}, info) => {
    await page.goto('/')
    await page.locator('[data-el="CustomizationTab"]').click()
    await compareShots(page, info, 'ref-settings-customization.png', {
      saveTheme: ['yellow', [1435, 85, 64, 64]],
      defaultTheme: ['yellow', [1571, 85, 64, 64]],
      bgLoad: ['yellow', [1603, 217, 32, 32]],
      bgInner: ['yellow', [1671, 217, 32, 32]],
      bgOuter: ['yellow', [1705, 217, 32, 32]],
      rightToggle: ['yellow', [1705, 497, 32, 32]],
      arrowSize: ['yellow', [1455, 553, 64, 48]],
      arrowPivot: ['yellow', [1622, 553, 64, 48]],
      musicLoad: ['yellow', [1636, 701, 32, 32]],
      musicPlay: ['yellow', [1671, 701, 32, 32]],
      winClear: ['yellow', [1706, 911, 32, 32]],
      imagesHeader: ['white', [1435, 153, 404, 45]],
      audioHeader: ['white', [1435, 637, 404, 45]],
      bgSample: ['white', [1553, 209, 48, 48]],
      musicHandle: ['white', [1786, 710, 18, 14]],
    })
  })
})

test.describe('settings at 1920x1080', () => {
  test.use({viewport: {width: 1920, height: 1080}, wailsState: makeState({images: 10, cells: [4, 2, 1, 5, 8]})})

  const MAIN: [string, ...Box][] = [
    ['DeleteCurrentElementButton', 1571, 85, 64, 64],
    ['RegenerateButton', 1639, 85, 64, 64],
    ['RollButton', 1775, 85, 64, 64],
    ['SwitchDireciton', 1435, 153, 64, 64],
    ['CellsModeSwitcher', 1503, 153, 64, 64],
    ['RandomMode', 1571, 153, 64, 64],
    ['ImageFillSwitcher', 1639, 153, 64, 64],
    ['ToggleFiltration', 1707, 153, 64, 64],
    ['StopButton', 1775, 153, 64, 64],
    ['TriggerTimer', 1435, 221, 200, 132],
    ['Period', 1639, 221, 200, 137],
    ['StartTimerForward', 1435, 289, 64, 64],
    ['StopTimer', 1503, 289, 64, 64],
    ['StartTimerBackward', 1571, 289, 64, 64],
    ['TimerName', 1639, 289, 200, 64],
    ['RollSpeed', 1435, 357, 100, 48],
    ['Acceleration', 1435, 409, 100, 48],
    ['Decceleration', 1435, 461, 100, 48],
    ['EvenTime', 1435, 513, 100, 48],
    ['CellWidth', 1435, 565, 100, 48],
    ['CellHeight', 1435, 617, 100, 48],
    ['CellGap', 1435, 669, 100, 48],
    ['CellCount', 1435, 721, 100, 48],
    ['RollSpeed/FieldName', 1545, 356, 294.5, 50],
    ['CellCount/FieldName', 1545, 720, 294.5, 50],
  ]

  const CUSTOM: [string, ...Box][] = [
    ['SaveTheme', 1435, 85, 64, 64],
    ['LoadTheme', 1503, 85, 64, 64],
    ['DefaultTheme', 1571, 85, 64, 64],
    ['ImageCustomizationPart', 1435, 153, 404, 476],
    ['ImageHeader', 1435, 153, 404, 45],
    ['ImageCustomizationPart/Viewport', 1435, 203, 374, 426],
    ['SpritesScrollbar', 1814, 203, 20, 426],
    ['SpritesScrollbar/Handle', 1814, 203, 20, 293],
    ['AudioCustomizationPart', 1435, 637, 404, 340],
    ['AudioHeader', 1435, 637, 404, 45],
    ['AudioCustomizationPart/Viewport', 1435, 687, 374, 290],
    ['AudioScrollbar', 1814, 687, 20, 290],
    ['AudioScrollbar/Handle', 1814, 687, 20, 211],
    ['SpriteElementEditor', 1435, 203, 374, 60],
    ['SpriteElementEditor (6)', 1435, 483, 374, 60],
    ['ArrowsConfiguration (1)', 1435, 553, 374, 100],
    ['ArrowSize', 1455, 553, 64, 48],
    ['ArrowPivot', 1622, 553, 64, 48],
    ['ArrowAttach', 1500, 605, 64, 48],
    ['FieldParameters', 1435, 663, 374, 82.2],
    ['BACKGROUND_MUSIC', 1435, 687, 374, 60],
  ]

  const ROW: [string, ...Box][] = [
    ['SpriteName', 1435, 203, 118, 30],
    ['SpriteSample', 1553, 209, 48, 48],
    ['LoadButton', 1603, 217, 32, 32],
    ['ClearButton', 1637, 217, 32, 32],
    ['InnerColor', 1671, 217, 32, 32],
    ['OuterColor', 1705, 217, 32, 32],
    ['PreferedSize', 1738, 203, 71, 60],
  ]

  const SOUND_ROW: [string, ...Box][] = [
    ['LoadButton', 1636, 701, 32, 32],
    ['PlayButton', 1671, 701, 32, 32],
    ['ClearButton', 1706, 701, 32, 32],
    ['VolumeSlider', 1741, 710, 64, 14],
    ['Fill', 1741, 713.5, 54, 7],
    ['Handle', 1786, 710, 18, 14],
  ]

  const check = async (scope: Locator, boxes: [string, ...Box][]) => {
    for (const [name, ...want] of boxes) {
      const got = await box(scope.locator(`[data-el="${name}"]`).first())
      want.forEach((v, i) => expect(Math.abs(got[i] - v), `${name} [${i}] got ${got}`).toBeLessThanOrEqual(1))
    }
  }

  test('main tab spec boxes', async ({page}) => {
    await page.goto('/')
    await check(main(page), MAIN)
  })

  test('customization tab spec boxes', async ({page}) => {
    await page.goto('/')
    await page.locator('[data-el="CustomizationTab"]').click()
    await check(custom(page), CUSTOM)
    await check(custom(page).locator('[data-el="SpriteElementEditor"]'), ROW)
    await check(custom(page).locator('[data-el="BACKGROUND_MUSIC"]'), SOUND_ROW)
  })

  test('fields show the module defaults and the timer reads zero', async ({page}) => {
    await page.goto('/')
    const values = await main(page).locator('[data-el="NumericalBlock"] input').evaluateAll(
      (els) => els.map((e) => (e as HTMLInputElement).value))
    expect(values).toEqual(['2000', '800', '300', '2', '1000', '196', '10', '5'])
    const maxlen = await main(page).locator('[data-el="NumericalBlock"] input').evaluateAll(
      (els) => els.map((e) => (e as HTMLInputElement).maxLength))
    expect(maxlen).toEqual([4, 4, 4, 3, 4, 4, 4, 2])
    await expect(main(page).locator('[data-el="RollSpeed/FieldName"]')).toHaveText('Скорость')
    for (const t of ['TriggerTimer', 'Period']) {
      const timer = main(page).locator(`[data-el="${t}"]`)
      await expect(timer).not.toHaveAttribute('data-inert')
      const digits = await timer.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))
      expect(digits.join(':')).toBe('00:00:00:00')
    }
    await expect(main(page).locator('[data-el="DeleteCurrentElementButton"]')).not.toHaveAttribute('data-inert')
  })

  test('change a value: state updates, save, value persists after reload', async ({page}) => {
    await page.goto('/')
    const save = page.locator('[data-el="SaveButton"]')
    await expect(save).not.toHaveAttribute('data-unsaved')
    const speed = input(main(page), 'RollSpeed')

    await speed.fill('1500')
    await expect.poll(async () => (await mockState(page)).config.moveSpeed).toBe(1500)
    await expect(save).toHaveAttribute('data-unsaved', '')
    // HighlightedButton red frame.
    await expect(page.locator('[data-el="SaveBorder"]')).toHaveAttribute('data-tint', /^#c71f29/i)

    await save.click()
    await expect(save).not.toHaveAttribute('data-unsaved')
    expect(await callNames(page)).toContain('SaveConfig')

    await page.reload()
    await expect(input(main(page), 'RollSpeed')).toHaveValue('1500')
    await expect(page.locator('[data-el="SaveButton"]')).not.toHaveAttribute('data-unsaved')
  })

  test('inputs clamp like Rulka and keep empty text while typing', async ({page}) => {
    await page.goto('/')
    const speed = input(main(page), 'RollSpeed')
    await speed.fill('0')
    await expect(speed).toHaveValue('1')
    await expect.poll(async () => (await mockState(page)).config.moveSpeed).toBe(1)

    await speed.fill('')
    await expect(speed).toHaveValue('')
    expect((await mockState(page)).config.moveSpeed).toBe(1)
    await speed.blur()
    await expect(speed).toHaveValue('1')

    const time = input(main(page), 'EvenTime')
    await time.fill('')
    await time.pressSequentially('12a34')
    await expect(time).toHaveValue('123')
    await expect.poll(async () => (await mockState(page)).config.evenMoveTimer).toBe(123)

    const width = input(main(page), 'CellWidth')
    await width.fill('5000')
    await expect(width).toHaveValue('1600')
  })

  test('cell count rewrites the cell height', async ({page}) => {
    await page.goto('/')
    await input(main(page), 'CellCount').fill('3')
    await expect.poll(async () => (await calls(page)).filter((c) => c[0] === 'SetCellCount')).toEqual([['SetCellCount', 3]])
    await input(main(page), 'CellCount').blur()
    // (1020 − 2·10) / 3 = 333.
    await expect(input(main(page), 'CellHeight')).toHaveValue('333')
    await expect(input(main(page), 'CellCount')).toHaveValue('3')
  })

  test('switchers cycle and the filtration toggles', async ({page}) => {
    await page.goto('/')
    const mode = main(page).locator('[data-el="RandomMode"]')
    await expect(mode).toHaveAttribute('data-tooltip', 'TOOLTIP_MODE_RANDOM_SCREEN')
    const seen: number[] = []
    for (let i = 0; i < 4; i++) {
      await mode.click()
      seen.push((await mockState(page)).config.allowDuplicates)
    }
    expect(seen).toEqual([2, 3, 0, 1])
    await expect(mode.locator('img')).toHaveAttribute('src', /modeUniqueScreen/)

    const cells = main(page).locator('[data-el="CellsModeSwitcher"]')
    await cells.click()
    await expect(cells).toHaveAttribute('data-tooltip', 'TOOLTIP_CELL_MODE_ALTERNATE')
    await cells.click()
    await cells.click()
    expect((await mockState(page)).config.cellMode).toBe(0)

    const fill = main(page).locator('[data-el="ImageFillSwitcher"]')
    await fill.click()
    await expect(fill.locator('img')).toHaveAttribute('src', /imageFillFull/)
    expect((await mockState(page)).config.imageParameters.imageFill).toBe(2)

    const filt = main(page).locator('[data-el="ToggleFiltration"]')
    await expect(filt).toHaveAttribute('aria-pressed', 'false')
    await filt.click()
    await expect(filt).toHaveAttribute('aria-pressed', 'true')
    await expect(filt.locator('img')).toHaveAttribute('src', /filtrationOn/)
    expect((await mockState(page)).config.imageParameters.filtation).toBe(true)
  })

  test('roll, stop, rotate, regenerate and delete winner call the bindings; stop clicks', async ({page}) => {
    await page.addInitScript(() => {
      const w = window as any
      w.__played = []
      // Fall back to <audio> elements so the spy sees every clip.
    delete (window as any).AudioContext
    HTMLMediaElement.prototype.play = function () {
        w.__played.push(this.src)
        return Promise.resolve()
      }
    })
    await page.goto('/')
    await main(page).locator('[data-el="RollButton"]').click()
    await main(page).locator('[data-el="StopButton"]').click()
    await main(page).locator('[data-el="RegenerateButton"]').click()
    await main(page).locator('[data-el="SwitchDireciton"]').click()
    await main(page).locator('[data-el="DeleteCurrentElementButton"]').click()
    await expect.poll(() => callNames(page)).toEqual(
      expect.arrayContaining(['Spin', 'Stop', 'Regenerate', 'Rotate', 'DeleteWinner']))
    expect((await mockState(page)).config.startRotation).toBe(90)
    await expect(page.locator('[data-el="SaveButton"]')).toHaveAttribute('data-unsaved', '')
    const played = await page.evaluate(() => (window as any).__played as string[])
    expect(played.some((s) => /wrongGuess/.test(s))).toBe(true)
  })

  test('customization edits arrows, geometry, padding, colors and volumes', async ({page}) => {
    await page.addInitScript(() => {
      // Fall back to <audio> elements so the spy sees every clip.
    delete (window as any).AudioContext
    HTMLMediaElement.prototype.play = () => Promise.resolve()
    })
    await page.goto('/')
    await page.locator('[data-el="CustomizationTab"]').click()
    const c = custom(page)

    await expect(page.locator('[data-el="ArrowLeft"]')).toHaveCount(0)
    const left = c.locator('[data-el="LeftArrowToggle"]')
    await left.click()
    await expect(left).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-el="ArrowLeft"]')).toHaveCount(1)
    expect((await mockState(page)).config.arrowsPresence).toEqual([true, true])

    const size = input(c, 'ArrowSize')
    await expect(size).toHaveValue('50')
    await size.fill('30')
    await expect.poll(async () => (await mockState(page)).config.arrowConfig.cellCoverage).toBeCloseTo(0.3)
    await input(c, 'ArrowAttach').fill('2000')
    await expect(input(c, 'ArrowAttach')).toHaveValue('1000')
    expect((await mockState(page)).config.arrowConfig.cellAttachPoint).toBe(10)

    const pad = c.locator('[data-el="FieldParameters (1)"] [data-el="Top"] input')
    await expect(pad).toHaveValue('15')
    await pad.fill('300')
    await expect(pad).toHaveValue('250')
    await expect.poll(async () => (await mockState(page)).config.imageParameters.padding.top).toBe(250)
    await c.locator('[data-el="FieldParameters"] [data-el="Left"] input').fill('20')
    await expect.poll(async () => (await mockState(page)).config.fieldSize.left).toBe(20)

    await c.locator('[data-el="SpriteElementEditor"] [data-el="OuterColor"] input').fill('#ff0000')
    await expect.poll(async () => {
      const s = (await mockState(page)).config.customSprites.find((x: any) => x.elementID === 'SPRITE_BACKGROUND_IMG')
      return [s.outerColor.r, s.outerColor.g, s.outerColor.b]
    }).toEqual([1, 0, 0])
    // The work window frame follows the theme color.
    await expect(page.locator('[data-el="View"] > [data-el="Border"]')).toHaveAttribute('data-tint', /^#ff0000/i)
    // The tint is baked into the sprite once; no filter is left to re-run.
    const border = page.locator('[data-el="View"] > [data-el="Border"]')
    await expect.poll(() => border.evaluate((e) => getComputedStyle(e).borderImageSource)).toMatch(/^url\("data:image\/png/)
    await expect(border).not.toHaveCSS('filter', /url/)

    const slider = c.locator('[data-el="ROLL_WINNER"] [data-el="VolumeSlider"]')
    const [x, y, w, h] = await box(slider)
    // Middle of the handle slide area: 10 + 22 of 64 reference px.
    await page.mouse.click(x + (32 / 64) * w, y + h / 2)
    await expect.poll(async () => {
      const s = (await mockState(page)).config.customSounds.find((x: any) => x.elementID === 'ROLL_WINNER_IMG')
      return s.volume
    }).toBeCloseTo(0.5, 1)

    const play = c.locator('[data-el="ROLL_WINNER"] [data-el="PlayButton"]')
    await play.click()
    await expect(play).toHaveAttribute('aria-pressed', 'true')
    await expect(play.locator('img')).toHaveAttribute('src', /stop/)
    await play.click()
    await expect(play).toHaveAttribute('aria-pressed', 'false')

    await expect(c.locator('[data-el="SaveTheme"]')).toHaveAttribute('data-inert', '')
    await expect(c.locator('[data-el="SpriteElementEditor"] [data-el="LoadButton"]')).toHaveAttribute('data-inert', '')
    await expect(page.locator('[data-el="SaveButton"]')).toHaveAttribute('data-unsaved', '')
  })

  test('the lists scroll with the wheel', async ({page}) => {
    await page.goto('/')
    await page.locator('[data-el="CustomizationTab"]').click()
    const handle = custom(page).locator('[data-el="SpritesScrollbar/Handle"]')
    const [, top] = await box(handle)
    await custom(page).locator('[data-el="ImageCustomizationPart/Viewport"]').hover()
    await page.mouse.wheel(0, 1000)
    await expect.poll(async () => (await box(handle))[1]).toBeGreaterThan(top + 100)
    // Scrolled to the end: the cell padding block ends at the view bottom (629).
    const [, py, , ph] = await box(custom(page).locator('[data-el="FieldParameters (1)"]'))
    expect(Math.abs(py + ph - 629)).toBeLessThanOrEqual(1)
  })
})
