// Tab 2, the OBS overlay window (ADR 016), against the Wails mock.
// The mock has no real listener: "the URL responds" is checked in Go
// (bindings/overlay_test.go TestOverlayToggle, real server on a free port).
import {expect, test} from './fixtures'
import type {Page} from '@playwright/test'

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls as unknown[][])
const input = (page: Page) => el(page, 'ObsPort').locator('input')

async function openObs(page: Page) {
  await page.goto('/')
  await el(page, 'Tab2').click()
  await expect(el(page, 'ObsWindow')).toBeVisible()
}

test.describe('OBS overlay window', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  test('tab 2 opens it with the Rulka icon; other windows hide', async ({page}) => {
    await openObs(page)
    await expect(page.locator('.tab.open')).toHaveAttribute('data-el', 'Tab2')
    await expect(el(page, 'Tab2/TabIcon')).toBeVisible()
    await expect(el(page, 'MainWindow')).toBeHidden()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'stopped')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4747/')
  })

  test('layout: buttons on the grid, port as a number field, room below for the preview', async ({page}) => {
    await openObs(page)
    const box = async (n: string) => (await el(page, n).boundingBox())!
    // Windows starts at 1435,85 (screen.spec.ts).
    for (const [n, x, y, w, h] of [
      ['ObsToggle', 1435, 85, 64, 64],
      ['CopyUrl', 1503, 85, 64, 64],
      ['ObsPort', 1435, 165, 100, 48],
    ] as const) {
      const b = await box(n)
      expect([b.x, b.y, b.width, b.height].map(Math.round), n).toEqual([x, y, w, h])
    }
    for (const n of ['ObsStatus', 'ObsUrl']) {
      const b = await box(n)
      expect(b.x + b.width, n).toBeLessThanOrEqual(1435 + 404 + 1)
      expect(b.y + b.height, n).toBeLessThanOrEqual(85 + 272)
    }
  })

  test('toggle on: running, URL shown, saved across a reload', async ({page}) => {
    await openObs(page)
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'false')
    await el(page, 'ObsToggle').click()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'true')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4747/')
    expect(await calls(page)).toContainEqual(['Overlay.SetEnabled', true])
    await page.reload()
    await el(page, 'Tab2').click()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'true')
    await el(page, 'ObsToggle').click()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'stopped')
  })

  test('port: invalid input is red and never sent; a valid one moves the URL', async ({page}) => {
    await openObs(page)
    await el(page, 'ObsToggle').click()
    await input(page).fill('80')
    await expect(el(page, 'ObsPort')).toHaveAttribute('data-invalid', '')
    await input(page).press('Enter')
    await expect(input(page)).toHaveValue('4747')
    await expect(el(page, 'ObsPort')).not.toHaveAttribute('data-invalid')
    await input(page).fill('70000')
    await expect(input(page)).toHaveValue('70000')
    await expect(el(page, 'ObsPort')).toHaveAttribute('data-invalid', '')
    await input(page).blur()
    await input(page).fill('')
    await input(page).pressSequentially('5a000')
    await expect(input(page)).toHaveValue('5000')
    expect((await calls(page)).filter((c) => c[0] === 'Overlay.SetPort')).toEqual([])
    await input(page).press('Enter')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:5000/')
    await expect(input(page)).toHaveValue('5000')
    expect((await calls(page)).filter((c) => c[0] === 'Overlay.SetPort')).toEqual([['Overlay.SetPort', 5000]])
  })

  test('copy URL: the clipboard gets it and "Copied" shows', async ({page}) => {
    await openObs(page)
    await el(page, 'ObsToggle').click()
    await el(page, 'CopyUrl').click()
    await expect(el(page, 'ObsCopied')).toBeVisible()
    expect(await page.evaluate(() => (window as any).__wailsClipboard)).toBe('http://127.0.0.1:4747/')
    await expect(el(page, 'ObsCopied')).toBeHidden({timeout: 3000})
  })
})

test.describe('OBS overlay on a busy port', () => {
  test.use({viewport: {width: 1920, height: 1080}, overlayBusy: [4747, 4800]})

  test('error status with the message; a free port starts it', async ({page}) => {
    await openObs(page)
    await el(page, 'ObsToggle').click()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'error')
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-tooltip-text', /address already in use/)
    await expect(el(page, 'ObsError')).toContainText('4747')
    // The setting stays on: the next app start tries again.
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'true')
    await input(page).fill('4900')
    await input(page).press('Enter')
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
    await expect(el(page, 'ObsError')).toHaveCount(0)
    // Running: a busy new port keeps the old one and says why.
    await input(page).fill('4800')
    await input(page).press('Enter')
    await expect(el(page, 'ObsError')).toContainText('4800')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4900/')
    await expect(input(page)).toHaveValue('4900')
  })
})

test.describe('OBS overlay window screenshot', () => {
  test.use({viewport: {width: 1920, height: 1080}, overlayBusy: [4747]})

  test('running and error (visual check, not asserted)', async ({page}, info) => {
    await openObs(page)
    await page.evaluate(() => document.fonts.ready)
    await el(page, 'ObsToggle').click()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'error')
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'true')
    const err = await page.screenshot({path: info.outputPath('obs-error.png')})
    await info.attach('error', {body: err, contentType: 'image/png'})
    await input(page).fill('4800')
    await input(page).press('Enter')
    await el(page, 'CopyUrl').click()
    const ok = await page.screenshot({path: info.outputPath('obs-running.png')})
    await info.attach('running', {body: ok, contentType: 'image/png'})
  })
})
