// The Save bar of Settings and OBS at any window aspect (ADR 017 §7.5, P7.1).
// The canvas is 1920 reference px wide; its height follows the window (ADR 008),
// so the panel is taller at 16:10 and 4:3 and shorter at 21:9.
// Bug: position: sticky inside the scaled canvas put the bar over the form's
// middle in WebKit (the macOS and Linux webviews). The webkit project runs this file.
import {expect, test} from './fixtures'
import {makeState} from '../test/states'
import type {Page} from '@playwright/test'

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
const box = async (page: Page, name: string) => (await el(page, name).boundingBox())!

const VIEWPORTS = [
  [1920, 1080, '16:9'],
  [1920, 1200, '16:10'],
  [1440, 900, '16:10 scaled'],
  [1600, 1200, '4:3'],
  [2560, 1080, '21:9'],
] as const

// The page, the element ready to measure, and its last card.
const PAGES = [
  {nav: 'NavSettings', ready: '[data-el="moveSpeed"] input', last: 'SetLanguage'},
  {nav: 'NavObs', ready: '[data-el="ObsPage"]', last: 'ObsPreviewCard'},
] as const

test.use({wailsState: makeState({images: 10})})

for (const [width, height, name] of VIEWPORTS) {
  for (const p of PAGES) {
    test(`${p.nav} at ${width}x${height} (${name}): the bar is pinned to the panel bottom`, async ({page}) => {
      await page.setViewportSize({width, height})
      await page.goto('/')
      await el(page, p.nav).click()
      await page.locator(p.ready).waitFor()

      const panel = await box(page, 'PanelPage')
      const check = async (when: string) => {
        const bar = await box(page, 'SaveBar')
        const scroll = await box(page, 'FormScroll')
        // The bar ends at the panel page's bottom and spans its width.
        expect(Math.abs(bar.y + bar.height - (panel.y + panel.height)), when).toBeLessThanOrEqual(1)
        expect(Math.abs(bar.x - panel.x), when).toBeLessThanOrEqual(1)
        expect(Math.abs(bar.width - panel.width), when).toBeLessThanOrEqual(1)
        // The form scrolls only above it: nothing of the form is below the bar.
        expect(Math.abs(scroll.y - panel.y), when).toBeLessThanOrEqual(1)
        expect(Math.abs(scroll.y + scroll.height - bar.y), when).toBeLessThanOrEqual(1)
        // Nothing paints over the bar.
        const hit = await page.evaluate(([x, y]) => {
          const e = document.elementFromPoint(x, y)
          return !!e?.closest('[data-el="SaveBar"]')
        }, [bar.x + 4, bar.y + bar.height / 2])
        expect(hit, when).toBe(true)
        return bar
      }

      const before = await check('top')
      await el(page, 'FormScroll').evaluate((e) => (e.scrollTop = e.scrollHeight))
      const after = await check('scrolled')
      expect(after.y).toBeCloseTo(before.y, 0)
      // The last card scrolls fully into view above the bar.
      const last = await box(page, p.last)
      expect(last.y + last.height).toBeLessThanOrEqual(after.y + 1)
      expect(last.y).toBeGreaterThanOrEqual(panel.y - 1)
      // Only the form scrolls; the panel page does not.
      expect(await el(page, 'PanelPage').evaluate((e) => e.scrollTop)).toBe(0)
    })
  }
}
