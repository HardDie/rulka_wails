import {expect, test} from './fixtures'
import {refState} from '../test/states'
import type {Page} from '@playwright/test'

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
// Home's Roll button: the new page follows the language too.
const homeRoll = (page: Page) => page.locator('[data-i18n="PORT_HOME_ROLL"]')

async function openCustomization(page: Page) {
  await el(page, 'NavSettings').click()
  await expect(el(page, 'ENToggle')).toBeVisible()
}

async function openSettingsPage(page: Page) {
  await page.goto('/')
  await openCustomization(page)
}

test.describe('language switch', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  test('starts in Russian, switches to English and back', async ({page}) => {
    await page.goto('/')
    await expect(homeRoll(page)).toHaveText('Крутить')
    await openCustomization(page)
    await expect(page.locator('[data-i18n="HEADER_CUSTOMIZATION_CUSTOM_AUDIO"]')).toHaveText('Музыка и звуки')
    await el(page, 'ENToggle').click()
    await expect(page.locator('[data-i18n="HEADER_CUSTOMIZATION_CUSTOM_AUDIO"]')).toHaveText('Music and sounds')
    // The nav row is always mounted; it follows the language.
    await expect(el(page, 'PanelNav').locator('button')).toHaveText(['Home', 'Images', 'Settings', 'OBS'])
    await expect(el(page, 'ENToggle')).toHaveAttribute('aria-pressed', 'true')
    await el(page, 'NavHome').click()
    await expect(homeRoll(page)).toHaveText('Roll')
    await openCustomization(page)
    await el(page, 'RUToggle').click()
    await expect(el(page, 'NavSettings')).toHaveText('Настройки')
    await el(page, 'NavHome').click()
    await expect(homeRoll(page)).toHaveText('Крутить')
  })

  test('the language persists after reload', async ({page}) => {
    await page.goto('/')
    await openCustomization(page)
    await el(page, 'ENToggle').click()
    const calls = await page.evaluate(() => (window as any).__wailsCalls as unknown[][])
    expect(calls).toContainEqual(['Global.SetLanguage', 'en'])
    await page.reload()
    await expect(homeRoll(page)).toHaveText('Roll')
  })

  test('buttons sit right of the theme buttons, 64 px on the grid', async ({page}) => {
    await page.goto('/')
    await openCustomization(page)
    for (const [name, x] of [['ENToggle', 1707], ['RUToggle', 1775]] as const) {
      const b = (await el(page, name).boundingBox())!
      expect(Math.abs(b.x - x)).toBeLessThanOrEqual(1)
      expect(Math.abs(b.y - 85)).toBeLessThanOrEqual(1)
      expect(Math.round(b.width)).toBe(64)
    }
  })
})

test.describe('tooltips', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  test('ALT + hover shows the tooltip in the current language', async ({page}) => {
    // Home has no tooltips (ADR 017 §2); the Settings stop-gap still has them.
    await openSettingsPage(page)
    const body = el(page, 'TooltipBody')
    const roll = el(page, 'SwitchDireciton')
    await roll.hover()
    await expect(body).toHaveAttribute('data-shown', 'false')
    await page.keyboard.down('Alt')
    await expect(body).toHaveAttribute('data-shown', 'true')
    await expect(el(page, 'TooltipText')).toHaveText('Повернуть рулетку')
    await expect(body).toHaveCSS('opacity', '1')
    // Bottom-right corner at the pointer (scale 1 at 1920 wide).
    const r = (await roll.boundingBox())!
    const b = (await body.boundingBox())!
    expect(Math.abs(b.x + b.width - (r.x + r.width / 2))).toBeLessThanOrEqual(1)
    expect(Math.abs(b.y + b.height - (r.y + r.height / 2))).toBeLessThanOrEqual(1)
    await page.keyboard.up('Alt')
    await expect(body).toHaveAttribute('data-shown', 'false')

    await el(page, 'ENToggle').click()
    await roll.hover()
    await page.keyboard.down('Alt')
    await expect(el(page, 'TooltipText')).toHaveText('Rotate Roulette')
    await page.keyboard.up('Alt')
  })

  test.describe('image cells', () => {
    test.use({wailsState: refState()})

    test('show the file name', async ({page}) => {
      await page.goto('/')
      const cell = page.locator('[data-el="ImageCell"][data-tooltip-text]').first()
      const name = await cell.getAttribute('data-tooltip-text')
      expect(name).toBeTruthy()
      await cell.hover()
      await page.keyboard.down('Alt')
      await expect(el(page, 'TooltipText')).toHaveText(name!)
      await page.keyboard.up('Alt')
    })
  })
})
