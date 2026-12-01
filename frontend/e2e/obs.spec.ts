// The OBS page (P6.2: hosts ADR 016's window), against the Wails mock.
// Since P6.5 the toggle and port edit the settings draft; Save applies them.
// The mock has no real listener: "the URL responds" is checked in Go
// (bindings/settings_test.go TestSettingsSave, real server on a free port).
import {expect, test} from './fixtures'
import type {Page} from '@playwright/test'

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls as unknown[][])
const input = (page: Page) => el(page, 'ObsPort').locator('input')

const overlaySaves = async (page: Page) =>
  (await calls(page)).filter((c) => c[0] === 'Settings.Save').map((c) => (c[1] as any).overlay)

// The Save bar of the OBS page.
async function saveObs(page: Page) {
  await el(page, 'SaveChanges').click()
  await expect(el(page, 'SaveChanges')).toBeDisabled()
}

// Toggle (a draft edit), then Save.
async function toggle(page: Page) {
  await el(page, 'ObsToggle').click()
  await saveObs(page)
}

// A port typed and committed with Enter, then Save.
async function setPort(page: Page, port: string) {
  await input(page).fill(port)
  await input(page).press('Enter')
  await saveObs(page)
}

async function openObs(page: Page) {
  await page.goto('/')
  await el(page, 'NavObs').click()
  await expect(el(page, 'ObsWindow')).toBeVisible()
}

test.describe('OBS overlay window', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  test('the OBS nav button opens it; other windows are not mounted', async ({page}) => {
    await openObs(page)
    await expect(el(page, 'NavObs')).toHaveAttribute('aria-current', 'page')
    await expect(el(page, 'NavObs')).toHaveText('OBS')
    await expect(el(page, 'HomePage')).toHaveCount(0)
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'stopped')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4747/')
  })

  test('layout: buttons on the grid, port as a number field, room below for the preview', async ({page}) => {
    await openObs(page)
    const box = async (n: string) => (await el(page, n).boundingBox())!
    // Windows starts at 1435,85 (LegacyWindow; screen.spec.ts).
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

  test('toggle on is a draft; Save runs it; saved across a reload', async ({page}) => {
    await openObs(page)
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'false')
    await el(page, 'ObsToggle').click()
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'true')
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'stopped')
    await expect(el(page, 'SaveNote')).toBeVisible()
    await saveObs(page)
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4747/')
    expect(await overlaySaves(page)).toEqual([{enabled: true, port: 4747}])
    await page.reload()
    await el(page, 'NavObs').click()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'true')
    await toggle(page)
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'stopped')
  })

  test('port: invalid input is red and never sent; a valid one moves the URL on Save', async ({page}) => {
    await openObs(page)
    await toggle(page)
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
    await expect(el(page, 'SaveChanges')).toBeDisabled()
    await input(page).press('Enter')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4747/')
    await saveObs(page)
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:5000/')
    await expect(input(page)).toHaveValue('5000')
    expect((await overlaySaves(page)).map((o) => o.port)).toEqual([4747, 5000])
  })

  test('copy URL: the clipboard gets it and "Copied" shows', async ({page}) => {
    await openObs(page)
    await toggle(page)
    await el(page, 'CopyUrl').click()
    await expect(el(page, 'ObsCopied')).toBeVisible()
    expect(await page.evaluate(() => (window as any).__wailsClipboard)).toBe('http://127.0.0.1:4747/')
    await expect(el(page, 'ObsCopied')).toBeHidden({timeout: 3000})
  })
})

// The preview (P4.6). No Go server here: the page URL answers a stub;
// overlay-server.spec.ts loads the real page into the same iframe.
test.describe('OBS overlay preview', () => {
  test.use({viewport: {width: 1920, height: 1080}, overlayBusy: [4800]})

  test.beforeEach(async ({page}) => {
    await page.route('http://127.0.0.1:*/**', (route) =>
      route.fulfill({contentType: 'text/html', body: '<body style="margin:0;background:#121212"><p id="stub">page</p>'}),
    )
  })

  const frame = (page: Page) => el(page, 'ObsPreviewFrame')

  test('placeholder while off; the muted page while running; nothing loads on other pages', async ({page}) => {
    await openObs(page)
    await expect(frame(page)).toHaveCount(0)
    await expect(el(page, 'ObsPreviewOff')).toHaveText(/./)
    const pane = (await el(page, 'ObsPreview').boundingBox())!
    expect([pane.x, pane.y, pane.width].map(Math.round)).toEqual([1435, 85 + 272, 404])
    expect(Math.abs(pane.height - (404 * 1040) / 1386)).toBeLessThanOrEqual(1)

    await toggle(page)
    await expect(frame(page)).toHaveAttribute('src', 'http://127.0.0.1:4747/?sound=0')
    await expect(el(page, 'ObsPreviewOff')).toHaveCount(0)
    await expect(page.frameLocator('[data-el="ObsPreviewFrame"]').locator('#stub')).toBeVisible()
    const b = (await frame(page).boundingBox())!
    expect([b.x, b.y, b.width, b.height]).toEqual([pane.x, pane.y, pane.width, pane.height])

    // Another page: the iframe is gone with its stream.
    await el(page, 'NavHome').click()
    await expect(frame(page)).toHaveCount(0)
    await el(page, 'NavObs').click()
    await expect(frame(page)).toHaveCount(1)

    // A new port moves the preview with the URL.
    await setPort(page, '5000')
    await expect(frame(page)).toHaveAttribute('src', 'http://127.0.0.1:5000/?sound=0')

    // A busy new port while running: the old page stays in the preview.
    await setPort(page, '4800')
    await expect(el(page, 'ObsError')).toContainText('4800')
    await expect(frame(page)).toHaveAttribute('src', 'http://127.0.0.1:5000/?sound=0')

    await toggle(page)
    await expect(frame(page)).toHaveCount(0)
    await expect(el(page, 'ObsPreviewOff')).toBeVisible()
  })
})

test.describe('OBS overlay on a busy port', () => {
  test.use({viewport: {width: 1920, height: 1080}, overlayBusy: [4747, 4800]})

  test('error status with the message, not a Save error; a free port starts it', async ({page}) => {
    await openObs(page)
    await toggle(page)
    await expect(el(page, 'SaveError')).toHaveCount(0)
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'error')
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-tooltip-text', /address already in use/)
    await expect(el(page, 'ObsError')).toContainText('4747')
    // The setting stays on: the next app start tries again.
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'true')
    // Error: the placeholder, no page.
    await expect(el(page, 'ObsPreviewOff')).toBeVisible()
    await expect(el(page, 'ObsPreviewFrame')).toHaveCount(0)
    await setPort(page, '4900')
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
    await expect(el(page, 'ObsError')).toHaveCount(0)
    // Running: a busy new port keeps the old one and says why.
    await setPort(page, '4800')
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
    await toggle(page)
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'error')
    await expect(el(page, 'ObsToggle')).toHaveAttribute('aria-pressed', 'true')
    const err = await page.screenshot({path: info.outputPath('obs-error.png')})
    await info.attach('error', {body: err, contentType: 'image/png'})
    await setPort(page, '4800')
    await el(page, 'CopyUrl').click()
    const ok = await page.screenshot({path: info.outputPath('obs-running.png')})
    await info.attach('running', {body: ok, contentType: 'image/png'})
  })
})
