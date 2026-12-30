import {expect, test} from './fixtures'
import {refState} from '../test/states'
import type {Page} from '@playwright/test'

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
// Home's Roll button: the new page follows the language too.
const homeRoll = (page: Page) => page.locator('[data-i18n="PORT_HOME_ROLL"]')

async function openSettings(page: Page) {
  await el(page, 'NavSettings').click()
  await expect(el(page, 'SetLanguage')).toBeVisible()
}

// The language is a Settings field: it shows at once and Save keeps it (ADR 024).
async function switchTo(page: Page, l: 'en' | 'ru') {
  await openSettings(page)
  await el(page, `Language/${l}`).locator('input').check()
  await el(page, 'SaveChanges').click()
  await expect(el(page, 'SaveChanges')).toBeDisabled()
}

test.describe('language switch', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  test('starts in Russian, switches to English and back', async ({page}) => {
    await page.goto('/')
    await expect(homeRoll(page)).toHaveText('Крутить')
    await switchTo(page, 'en')
    // The nav row is always mounted; it follows the language.
    const names = el(page, 'PanelNav').locator('button')
    await expect(names.nth(0)).toHaveAccessibleName('Home')
    expect(await names.evaluateAll((b) => b.map((x) => x.getAttribute('aria-label')))).toEqual(['Home', 'Images', 'Settings', 'Style', 'OBS'])
    await expect(el(page, 'SetLanguage').locator('h2')).toHaveText('Language')
    await el(page, 'NavHome').click()
    await expect(homeRoll(page)).toHaveText('Roll')
    await switchTo(page, 'ru')
    await expect(el(page, 'NavSettings')).toHaveAccessibleName('Настройки')
    await el(page, 'NavHome').click()
    await expect(homeRoll(page)).toHaveText('Крутить')
  })

  test('the language persists after reload', async ({page}) => {
    await page.goto('/')
    await switchTo(page, 'en')
    const calls = await page.evaluate(() => (window as any).__wailsCalls as unknown[][])
    expect(calls.filter((c) => c[0] === 'Settings.Save').map((c) => (c[1] as any).language)).toEqual(['en'])
    await page.reload()
    await expect(homeRoll(page)).toHaveText('Roll')
  })

  test('language names are not translated', async ({page}) => {
    await page.goto('/')
    await openSettings(page)
    await expect(el(page, 'Language').locator('label')).toHaveText(['Русский', 'English'])
    await switchTo(page, 'en')
    await expect(el(page, 'Language').locator('label')).toHaveText(['Русский', 'English'])
  })
})

test.describe('tooltips', () => {
  test.use({viewport: {width: 1920, height: 1080}, wailsState: refState()})

  // Since P6.6 only image cells have one: the panel has none (ADR 017 §2).
  test('ALT + hover shows it at the pointer; releasing ALT hides it', async ({page}) => {
    await page.goto('/')
    const body = el(page, 'TooltipBody')
    const cell = page.locator('[data-el="ImageCell"][data-tooltip-text]').first()
    await cell.hover()
    await expect(body).toHaveAttribute('data-shown', 'false')
    await page.keyboard.down('Alt')
    await expect(body).toHaveAttribute('data-shown', 'true')
    await expect(body).toHaveCSS('opacity', '1')
    // Bottom-right corner at the pointer (scale 1 at 1920 wide).
    const r = (await cell.boundingBox())!
    const b = (await body.boundingBox())!
    expect(Math.abs(b.x + b.width - (r.x + r.width / 2))).toBeLessThanOrEqual(1)
    expect(Math.abs(b.y + b.height - (r.y + r.height / 2))).toBeLessThanOrEqual(1)
    await page.keyboard.up('Alt')
    await expect(body).toHaveAttribute('data-shown', 'false')
  })

  test('image cells show the file name', async ({page}) => {
    await page.goto('/')
    const cell = page.locator('[data-el="ImageCell"][data-tooltip-text]').first()
    const name = await cell.getAttribute('data-tooltip-text')
    expect(name).toBeTruthy()
    await cell.hover()
    await page.keyboard.down('Alt')
    await expect(el(page, 'TooltipText')).toHaveText(name!)
    await page.keyboard.up('Alt')
  })

  test('the panel has no tooltips', async ({page}) => {
    await page.goto('/')
    for (const nav of ['NavHome', 'NavImages', 'NavSettings', 'NavStyle', 'NavObs']) {
      await el(page, nav).click()
      await expect(el(page, 'Panel').locator('[data-tooltip], [data-tooltip-text]'), nav).toHaveCount(0)
    }
  })
})
