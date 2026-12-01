// P8.3: the panel in Rulka's look (ADR 020).
// Boxes and styles are asserted; screenshots are attached, not compared,
// so the test runs the same on Linux, macOS and Windows. The chromium and
// webkit projects run it. Set LOOK_SHOTS to a folder to also save the shots.
import {mkdirSync} from 'node:fs'
import {expect, test} from './fixtures'
import {makeState} from '../test/states'
import type {Page, TestInfo} from '@playwright/test'

const SHOTS = process.env.LOOK_SHOTS

type Box = {x: number; y: number; width: number; height: number}

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)

async function box(page: Page, sel: string): Promise<Box> {
  const b = await page.locator(sel).first().boundingBox()
  if (!b) throw new Error(`no box: ${sel}`)
  return b
}

const inside = (a: Box, b: Box) =>
  a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.width <= b.x + b.width + 1 && a.y + a.height <= b.y + b.height + 1

const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1

async function shot(page: Page, info: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready)
  // The tinted frames are baked once after start (lib/look.ts).
  await expect(page.locator('html')).toHaveAttribute('data-look', 'ready')
  const file = `${info.project.name}-${name}.png`
  const body = await page.screenshot({path: info.outputPath(file)})
  await info.attach(name, {body, contentType: 'image/png'})
  if (SHOTS) {
    mkdirSync(SHOTS, {recursive: true})
    await page.screenshot({path: `${SHOTS}/${file}`})
  }
}

// Each visible control inside `area`, none on top of another.
async function checkControls(page: Page, area: Box, selectors: string[]) {
  const boxes: [string, Box][] = []
  for (const sel of selectors) {
    const all = page.locator(sel)
    const n = await all.count()
    expect(n, sel).toBeGreaterThan(0)
    for (let i = 0; i < n; i++) {
      const b = await all.nth(i).boundingBox()
      if (!b || b.width === 0) continue
      expect(inside(b, area), `${sel}#${i} inside the panel`).toBe(true)
      boxes.push([`${sel}#${i}`, b])
    }
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      expect(overlap(boxes[i][1], boxes[j][1]), `${boxes[i][0]} / ${boxes[j][0]}`).toBe(false)
    }
  }
}

// The computed border-image source of the first match.
const sprite = (page: Page, sel: string) =>
  page.locator(sel).first().evaluate((e) => getComputedStyle(e).borderImageSource)

test.describe('Rulka look at 1920x1080', () => {
  test.use({viewport: {width: 1920, height: 1080}, wailsState: makeState({images: 10, cells: [4, 2, 1, 5, 8]})})

  test('frame and tabs: Rulka sprites, the open tab joins the frame', async ({page}) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-look', 'ready')
    const panel = await box(page, '[data-el="Panel"]')
    const frame = await box(page, '[data-el="PanelFrame"]')
    // The blue frame: under the tabs, to the panel bottom, full width.
    expect(inside(frame, panel)).toBe(true)
    expect(Math.abs(frame.y + frame.height - (panel.y + panel.height - 1))).toBeLessThanOrEqual(1)
    expect(await sprite(page, '[data-el="PanelFrame"]')).toMatch(/^url\("data:image\/png/)
    for (const name of ['NavHome', 'NavImages', 'NavSettings', 'NavObs']) {
      expect(await sprite(page, `[data-el="${name}"]`), name).toContain('commonBorderBookmark')
    }
    // The open tab is above the frame line; the others are under it.
    const z = (name: string) => el(page, name).evaluate((e) => Number(getComputedStyle(e).zIndex))
    const frameZ = Number(await el(page, 'PanelFrame').evaluate((e) => getComputedStyle(e).zIndex))
    expect(await z('NavHome')).toBeGreaterThan(frameZ)
    expect(await z('NavImages')).toBeLessThan(frameZ)
    await el(page, 'NavImages').click()
    expect(await z('NavImages')).toBeGreaterThan(frameZ)
    expect(await z('NavHome')).toBeLessThan(frameZ)
  })

  test('Home: Rulka buttons inside the frame, not overlapping', async ({page}, info) => {
    await page.goto('/')
    const area = await box(page, '[data-el="PanelPage"]')
    // The closed update panel (P8.5) is hidden: only visible buttons count.
    await checkControls(page, area, ['[data-el="HomeRoulette"] > h2', '.ui-button:visible', '[data-el="AppVersion"]'])
    expect(await sprite(page, '[data-el="Stop"]')).toContain('contorlWindow')
    expect(await sprite(page, '[data-el="Roll"]')).toMatch(/^url\("data:image\/png/)
    // Pixel Tahoma: the port's font and sharp sprites.
    const font = await el(page, 'Stop').evaluate((e) => getComputedStyle(e).fontFamily)
    expect(font).toContain('Tahoma')
    await shot(page, info, 'home')
  })

  test('Images: buttons and rows inside the panel', async ({page}, info) => {
    await page.goto('/')
    await el(page, 'NavImages').click()
    await el(page, 'ImagesLoadFolder').click()
    await expect(el(page, 'ImageRow')).toHaveCount(10)
    const area = await box(page, '[data-el="PanelPage"]')
    await checkControls(page, area, ['[data-el="ImagesLoad"] .ui-button', '[data-el="ImageList"]'])
    const list = await box(page, '[data-el="ImageList"]')
    // Rows in view: number, thumbnail, name and Remove do not overlap.
    const row = el(page, 'ImageRow').first()
    const parts = ['ImageNumber', 'ImageThumb', 'ImageName', 'ImageRemove']
    const boxes = await Promise.all(parts.map(async (p) => (await row.locator(`[data-el="${p}"]`).boundingBox())!))
    boxes.forEach((b, i) => expect(inside(b, list), parts[i]).toBe(true))
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j]), `${parts[i]}/${parts[j]}`).toBe(false)
    }
    expect(await sprite(page, '[data-el="ImageRow"]')).toMatch(/^url\("data:image\/png/)
    expect(await sprite(page, '[data-el="ImageRemove"]')).toContain('contorlWindow')
    await shot(page, info, 'images')
  })

  test('Settings: number fields, checkboxes and radios in Rulka frames', async ({page, browserName}, info) => {
    await page.goto('/')
    await el(page, 'NavSettings').click()
    await expect(el(page, 'moveSpeed').locator('input')).toHaveValue('2000')
    const scroll = await box(page, '[data-el="FormScroll"]')
    const panel = await box(page, '[data-el="Panel"]')
    // The scrolling form keeps its scrollbar inside the frame ring.
    expect(scroll.x).toBeGreaterThanOrEqual(panel.x + 10)
    expect(scroll.x + scroll.width).toBeLessThanOrEqual(panel.x + panel.width - 10)
    expect(await sprite(page, '[data-el="moveSpeed"] input')).toContain('contorlWindow')
    // Real inputs stay; the drawn box is a sibling span.
    await expect(page.locator('[data-el="Smooth"] input[type="checkbox"]')).toHaveCount(1)
    await expect(page.locator('[data-el="Rotation/0"] input[type="radio"]')).toHaveCount(1)
    expect(await sprite(page, '[data-el="Smooth"] .box')).toContain('contorlWindow')
    expect(await sprite(page, '[data-el="Rotation/0"] .box')).toContain('contorlWindow')
    // Checked marks: the radio dot is olive, the check is Rulka's mark as a mask.
    const dot = await page.locator('[data-el="Rotation/0"] .box').evaluate((e) => getComputedStyle(e, '::after').backgroundColor)
    expect(dot).toBe('rgb(169, 175, 71)')
    await expect(page.locator('[data-el="ArrowRightOn"] input')).toBeChecked()
    const mark = await page.locator('[data-el="ArrowRightOn"] .box').evaluate((e) => {
      const s = getComputedStyle(e, '::after')
      return s.maskImage || s.webkitMaskImage
    })
    expect(mark).toContain('UICheckMark')
    // The first card's controls inside the visible form, none on top of another.
    await checkControls(page, scroll, ['[data-el="SetSpin"] > h2', '[data-el="SetSpin"] input'])
    // Radios and their labels, scrolled into view.
    await el(page, 'RotationField').scrollIntoViewIfNeeded()
    await checkControls(page, scroll, ['[data-el="RotationField"] .option', '[data-el="CellModeField"] .option'])
    // Focus stays visible on the drawn controls.
    // Keyboard focus: from the Size radios, Tab goes to the checkbox.
    await page.locator('[data-el="Size"] input:checked').focus()
    // Safari moves focus to every control only with Alt+Tab.
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(page.locator('[data-el="Smooth"] input')).toBeFocused()
    const ring = await page.locator('[data-el="Smooth"] .box').evaluate((e) => getComputedStyle(e).outlineStyle)
    expect(ring).toBe('solid')
    // Invalid: the red frame.
    await el(page, 'moveSpeed').locator('input').fill('0')
    expect(await sprite(page, '[data-el="moveSpeed"] input')).toMatch(/^url\("data:image\/png/)
    await el(page, 'moveSpeed').locator('input').fill('2000')
    await el(page, 'FormScroll').evaluate((e) => (e.scrollTop = 0))
    await shot(page, info, 'settings-top')
    await el(page, 'SetArrows').scrollIntoViewIfNeeded()
    await shot(page, info, 'settings-arrows')
    await el(page, 'SetLanguage').scrollIntoViewIfNeeded()
    await shot(page, info, 'settings-bottom')
  })

  test('OBS: cards and controls inside the panel; dialog in a Rulka frame', async ({page}, info) => {
    await page.goto('/')
    await el(page, 'NavObs').click()
    const scroll = await box(page, '[data-el="FormScroll"]')
    await checkControls(page, scroll, [
      '[data-el="ObsEnabled"] .box',
      '[data-el="port"] input',
      '[data-el="ObsCopy"]',
      '[data-el="ObsPreview"]',
    ])
    await checkControls(page, await box(page, '[data-el="SaveBar"]'), ['[data-el="SaveChanges"]'])
    expect(await sprite(page, '[data-el="ObsPreviewOff"]')).toContain('contorlWindow')
    await shot(page, info, 'obs')

    // Leave dialog over the panel, framed like Rulka's windows.
    await el(page, 'port').locator('input').fill('4748')
    await el(page, 'NavHome').click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    const dialog = await box(page, '[role="alertdialog"]')
    expect(inside(dialog, await box(page, '[data-el="Panel"]'))).toBe(true)
    await checkControls(page, dialog, ['[data-el="LeaveSave"]', '[data-el="LeaveDiscard"]', '[data-el="LeaveStay"]'])
    expect(await sprite(page, '[role="alertdialog"]')).toMatch(/^url\("data:image\/png/)
    await shot(page, info, 'leave')
  })
})
