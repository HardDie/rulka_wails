import {mkdirSync, readFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {expect, test} from './fixtures'
import type {Page} from '@playwright/test'

// Expected boxes (x, y, w, h) at the reference resolution 1920x1080.
// Work window: Rulka's module boxes; CellsContainer uses the runtime field (10 each side).
// Panel: ADR 017 §2 (right 20, width 480, top 20, bottom 20; 1 px border; nav 64 px).
const BOXES: [string, number, number, number, number][] = [
  ['Canvas', 0, 0, 1920, 1080],
  ['WorkWindow', 20, 20, 1386, 1040],
  ['View', 20, 20, 1386, 1040],
  ['RouletterBackground', 30, 30, 1366, 1020],
  ['Border', 20, 20, 1386, 1040],
  ['CellsContainer', 30, 30, 1366, 1020],
  ['Panel', 1420, 20, 480, 1040],
  ['PanelNav', 1421, 21, 478, 64],
  ['PanelPage', 1421, 85, 478, 974],
  // P6.3: Home is the new page; it fills the page box.
  ['HomePage', 1421, 85, 478, 974],
]

// P7.4: set NAV_SHOT to a PNG path for a shot of the nav row.
const NAV_SHOT = process.env.NAV_SHOT

const NAV: [string, string, string][] = [
  ['NavHome', 'Главная', 'HomePage'],
  ['NavImages', 'Картинки', 'ImagesPage'],
  ['NavSettings', 'Настройки', 'SettingsPage'],
  ['NavStyle', 'Стиль', 'StylePage'],
  ['NavObs', 'OBS', 'ObsPage'],
]

async function box(page: Page, name: string) {
  const b = await page.locator(`[data-el="${name}"]`).boundingBox()
  if (!b) throw new Error(`no box: ${name}`)
  return b
}

test.describe('screen frame at 1920x1080', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  for (const [name, x, y, w, h] of BOXES) {
    test(`${name} box`, async ({page}) => {
      await page.goto('/')
      const b = await box(page, name)
      expect(Math.abs(b.x - x), 'x').toBeLessThanOrEqual(1)
      expect(Math.abs(b.y - y), 'y').toBeLessThanOrEqual(1)
      expect(Math.abs(b.width - w), 'width').toBeLessThanOrEqual(1)
      expect(Math.abs(b.height - h), 'height').toBeLessThanOrEqual(1)
    })
  }

  test('nav: five icon buttons in one row, Home open', async ({page}) => {
    await page.goto('/')
    const buttons = page.locator('[data-el="PanelNav"] button')
    await expect(buttons).toHaveCount(5)
    // Icon only: no visible text; the name is aria-label and the hover title.
    await expect(buttons).toHaveText(['', '', '', '', ''])
    for (const [name, label] of NAV) {
      await expect(page.getByRole('button', {name: label, exact: true}), name).toHaveAttribute('data-el', name)
      await expect(page.locator(`[data-el="${name}"]`), name).toHaveAttribute('title', label)
      const img = page.locator(`[data-el="${name}"] img`)
      await expect(img, name).toBeVisible()
      // Loaded, not a broken image.
      expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), name).toBe(true)
    }
    // 64 x 64, sharp pixels.
    const icons = page.locator('[data-el="PanelNav"] img')
    const looks = await icons.evaluateAll((list) =>
      list.map((i) => [i.getBoundingClientRect().width, getComputedStyle(i).imageRendering]),
    )
    expect(looks).toEqual(Array(5).fill([64, 'pixelated']))
    const files = await icons.evaluateAll((list) => list.map((i) => (i as HTMLImageElement).src.split('/').pop()))
    expect(files.map((f) => f!.replace(/\?.*$/, ''))).toEqual([
      'iconRandomizer.png',
      'iconImageViewer.png',
      'iconSettings.png',
      'iconStyle.png',
      'iconYoutubeSettings.png',
    ])
    await expect(page.locator('[aria-current="page"]')).toHaveAttribute('data-el', 'NavHome')
    const nav = await box(page, 'PanelNav')
    for (const [name] of NAV) {
      const b = await box(page, name)
      expect(Math.abs(b.y - nav.y), name).toBeLessThanOrEqual(1)
      expect(b.x + b.width, name).toBeLessThanOrEqual(nav.x + nav.width + 1)
    }
    // No Rulka panel parts are left.
    for (const name of ['ControlPanel', 'SaveButton', 'TabController', 'PanelBorder']) {
      await expect(page.locator(`[data-el="${name}"]`)).toHaveCount(0)
    }
  })

  test('nav icons fit the row; the open tab is above the frame (P8.3)', async ({page}) => {
    await page.goto('/')
    const nav = await box(page, 'PanelNav')
    for (const [name] of NAV) {
      const b = await box(page, name)
      expect(b.height, name).toBeLessThanOrEqual(nav.height)
      const img = await page.locator(`[data-el="${name}"] img`).boundingBox()
      expect(img!.x, name).toBeGreaterThanOrEqual(b.x)
      expect(img!.x + img!.width, name).toBeLessThanOrEqual(b.x + b.width)
    }
    // Rulka's bookmark tabs (ADR 020): the open one covers the frame's top line.
    const z = (name: string) => page.locator(`[data-el="${name}"]`).evaluate((e) => Number(getComputedStyle(e).zIndex))
    const frame = await z('PanelFrame')
    expect(await z('NavHome')).toBeGreaterThan(frame)
    expect(await z('NavImages')).toBeLessThan(frame)
    await page.locator('[data-el="NavImages"]').click()
    expect(await z('NavImages')).toBeGreaterThan(frame)
    expect(await z('NavHome')).toBeLessThan(frame)
  })

  test('nav screenshot (set NAV_SHOT)', async ({page}) => {
    test.skip(!NAV_SHOT, 'set NAV_SHOT to a PNG path')
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('[data-el="PanelNav"] img')).toHaveCount(5)
    mkdirSync(dirname(NAV_SHOT!), {recursive: true})
    await page.locator('[data-el="PanelNav"]').screenshot({path: NAV_SHOT!})
  })

  test('each page opens; only it is mounted; the work window stays put', async ({page}) => {
    await page.goto('/')
    const work = await box(page, 'WorkWindow')
    for (const [name, , win] of NAV) {
      await page.locator(`[data-el="${name}"]`).click()
      await expect(page.locator('[aria-current="page"]')).toHaveAttribute('data-el', name)
      await expect(page.locator(`[data-el="${win}"]`)).toBeVisible()
      for (const [, , other] of NAV) {
        if (other !== win) await expect(page.locator(`[data-el="${other}"]`)).toHaveCount(0)
      }
      expect(await box(page, 'WorkWindow')).toEqual(work)
      const panel = await box(page, 'Panel')
      expect([panel.x, panel.y, panel.width, panel.height]).toEqual([1420, 20, 480, 1040])
    }
  })

  test('the new panel at 1920x1080 (screenshot, not asserted)', async ({page}, info) => {
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    for (const [name] of NAV) {
      await page.locator(`[data-el="${name}"]`).click()
      const shot = await page.screenshot({path: info.outputPath(`panel-1920-${name}.png`)})
      await info.attach(name, {body: shot, contentType: 'image/png'})
    }
  })
})

test.describe('screen frame at the capture size 1344x756', () => {
  test.use({viewport: {width: 1344, height: 756}})

  test('scales every box by 0.7', async ({page}) => {
    await page.goto('/')
    for (const [name, x, y, w, h] of BOXES) {
      const b = await box(page, name)
      const got = [b.x, b.y, b.width, b.height]
      const want = [x, y, w, h].map((v) => v * 0.7)
      got.forEach((v, i) => expect(Math.abs(v - want[i]), name).toBeLessThanOrEqual(1))
    }
  })

  test('screenshot next to the reference (visual check, not asserted)', async ({page}, info) => {
    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    const shot = await page.screenshot({path: info.outputPath('screen-idle-empty.png')})
    await info.attach('port', {body: shot, contentType: 'image/png'})
    const ref = readFileSync(fileURLToPath(new URL('../test/ref-captures/ref-idle-empty.png', import.meta.url)))
    await info.attach('reference', {body: ref, contentType: 'image/png'})
  })
})
