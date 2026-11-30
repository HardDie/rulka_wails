import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {expect, test} from './fixtures'
import type {Page} from '@playwright/test'

// Expected boxes from docs/wiki/Layout-Spec.md, column "Rect" (x, y, w, h),
// at the reference resolution 1920x1080. CellsContainer uses the runtime field (10 each side).
const tabs = ['MainTab', 'Tab1', 'Tab2', 'Tab3', 'Tab4', 'CustomizationTab']
const BOXES: [string, number, number, number, number][] = [
  ['Canvas', 0, 0, 1920, 1080],
  ['WorkWindow', 20, 20, 1386, 1040],
  ['View', 20, 20, 1386, 1040],
  ['RouletterBackground', 30, 30, 1366, 1020],
  ['Border', 20, 20, 1386, 1040],
  ['CellsContainer', 30, 30, 1366, 1020],
  ['SaveButton', 1854, 12, 54, 54],
  ['SaveBorder', 1848, 6, 66, 66],
  ['ControlPanel', 1420, 70, 435, 990],
  ['PanelBorder', 1420, 70, 435, 990],
  ['Windows', 1435, 85, 404, 960],
  ['TabController', 1432, 12, 411, 68],
  ['TabMask', 1433, 12, 410, 58],
  ...tabs.map((t, i): [string, number, number, number, number] => [t, 1433 + 66 * i, 12, 64, 68]),
  ...[0, 1, 2, 5].map((i): [string, number, number, number, number] => [`${tabs[i]}/TabIcon`, 1433 + 66 * i, 14, 64, 64]),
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

  test('tab 0 is open; clicks switch tabs', async ({page}) => {
    await page.goto('/')
    const open = page.locator('.tab.open')
    await expect(open).toHaveAttribute('data-el', 'MainTab')
    await page.locator('[data-el="Tab1"]').click()
    await expect(open).toHaveAttribute('data-el', 'Tab1')
    await page.locator('[data-el="Tab3"]').click()
    await expect(open).toHaveAttribute('data-el', 'Tab1')
    await page.locator('[data-el="Tab2"]').click()
    await expect(open).toHaveAttribute('data-el', 'Tab2')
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
    const ref = readFileSync(fileURLToPath(new URL('../../docs/wiki/images/ref-idle-empty.png', import.meta.url)))
    await info.attach('reference', {body: ref, contentType: 'image/png'})
  })
})
