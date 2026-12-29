// The OBS page (ADR 017 §11, P6.6), against the Wails mock.
// Enabled and Port edit the settings draft; Save applies them.
// Status, URL and preview show the applied server, not the draft.
// The mock has no real listener: "the URL responds" is checked in Go
// (bindings/settings_test.go TestSettingsSave, real server on a free port);
// overlay-server.spec.ts loads the real page into the preview.
import {expect, test} from './fixtures'
import type {Page} from '@playwright/test'

const SHOT = process.env.OBS_SHOT

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls as unknown[][])
const enabled = (page: Page) => el(page, 'ObsEnabled').locator('input')
const port = (page: Page) => el(page, 'port').locator('input')
const save = (page: Page) => el(page, 'SaveChanges')
const frame = (page: Page) => el(page, 'ObsPreviewFrame')

const overlaySaves = async (page: Page) =>
  (await calls(page)).filter((c) => c[0] === 'Settings.Save').map((c) => (c[1] as any).overlay)

async function saveObs(page: Page) {
  await save(page).click()
  await expect(save(page)).toBeDisabled()
}

// Enabled flipped (a draft edit), then Save.
async function toggle(page: Page) {
  await enabled(page).click()
  await saveObs(page)
}

// A port typed, then Save.
async function setPort(page: Page, p: string) {
  await port(page).fill(p)
  await saveObs(page)
}

async function openObs(page: Page) {
  await page.goto('/')
  await el(page, 'NavObs').click()
  await expect(el(page, 'ObsPage')).toBeVisible()
  await expect(port(page)).toHaveValue('4747')
}

async function box(page: Page, name: string) {
  const b = await el(page, name).boundingBox()
  if (!b) throw new Error(`no box: ${name}`)
  return b
}

// Answers the page URL with a stub; the mock starts no server.
test.beforeEach(async ({page}) => {
  await page.route('http://127.0.0.1:*/**', (route) =>
    route.fulfill({contentType: 'text/html', body: '<body style="margin:0;background:#121212"><p id="stub">page</p>'}),
  )
})

test.describe('OBS page', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  test('the OBS nav button opens it: four cards, plain text, no old window', async ({page}) => {
    await openObs(page)
    await expect(el(page, 'NavObs')).toHaveAttribute('aria-current', 'page')
    await expect(el(page, 'HomePage')).toHaveCount(0)
    await expect(el(page, 'ObsPage').locator('h2')).toHaveText(['Страница OBS', 'Состояние', 'Размер', 'Превью'])
    for (const gone of ['ObsWindow', 'Windows', 'ObsToggle', 'CopyUrl']) await expect(el(page, gone)).toHaveCount(0)
    await expect(el(page, 'ObsPage').locator('img')).toHaveCount(0)
    await expect(enabled(page)).not.toBeChecked()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'stopped')
    await expect(el(page, 'ObsStatus')).toHaveText('Выключено')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4747/')
    await expect(el(page, 'sourceWidth')).toHaveText('1920')
    await expect(el(page, 'sourceHeight')).toHaveText('1080')
    await expect(el(page, 'ObsSoundHint')).toContainText('?sound=0')
    // Inside the panel page; the work window is not covered.
    const pg = await box(page, 'PanelPage')
    for (const n of ['ObsSettings', 'ObsStatusCard', 'ObsSizeCard', 'ObsPreviewCard']) {
      const b = await box(page, n)
      expect(b.x, n).toBeGreaterThanOrEqual(pg.x)
      expect(b.x + b.width, n).toBeLessThanOrEqual(pg.x + pg.width + 1)
    }
  })

  test('enable + Save: status Running, URL shown, preview with sound=0; saved across a reload', async ({page}) => {
    await openObs(page)
    await expect(frame(page)).toHaveCount(0)
    await expect(el(page, 'ObsPreviewOff')).toBeVisible()
    await enabled(page).click()
    // A draft: nothing applied yet.
    await expect(el(page, 'SaveNote')).toBeVisible()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'stopped')
    await saveObs(page)
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
    await expect(el(page, 'ObsStatus')).toHaveText('Работает')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4747/')
    await expect(frame(page)).toHaveAttribute('src', 'http://127.0.0.1:4747/?sound=0')
    await expect(page.frameLocator('[data-el="ObsPreviewFrame"]').locator('#stub')).toBeVisible()
    await expect(el(page, 'ObsPreviewOff')).toHaveCount(0)
    expect(await overlaySaves(page)).toEqual([{enabled: true, port: 4747}])

    // The pane: full card width, 16:9 by default (ADR 025).
    const card = await box(page, 'ObsPreviewCard')
    const pane = await box(page, 'ObsPreview')
    // Card: a 14 px Rulka ring and 4 px padding on each side (ADR 020).
    expect(Math.abs(card.width - 2 * 18 - pane.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(pane.height - (pane.width * 9) / 16)).toBeLessThanOrEqual(1)
    const f = await box(page, 'ObsPreviewFrame')
    expect([f.x, f.y, f.width, f.height]).toEqual([pane.x, pane.y, pane.width, pane.height])

    // Another page: the iframe is gone with its stream.
    await el(page, 'NavHome').click()
    await expect(frame(page)).toHaveCount(0)
    await el(page, 'NavObs').click()
    await expect(frame(page)).toHaveCount(1)

    await page.reload()
    await el(page, 'NavObs').click()
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
    await expect(enabled(page)).toBeChecked()
    await toggle(page)
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'stopped')
    await expect(frame(page)).toHaveCount(0)
    await expect(el(page, 'ObsPreviewOff')).toBeVisible()
  })

  test('the settings, status and size cards fit above the Save bar; the preview scrolls into view', async ({page}) => {
    await openObs(page)
    await toggle(page)
    for (const l of ['ru', 'en']) {
      if (l === 'en') {
        await el(page, 'NavSettings').click()
        await el(page, 'Language/en').locator('input').check()
        await saveObs(page)
        await el(page, 'NavObs').click()
      }
      const bar = await box(page, 'SaveBar')
      const size = await box(page, 'ObsSizeCard')
      expect(size.y + size.height, l).toBeLessThanOrEqual(bar.y)
      expect(await el(page, 'PanelPage').evaluate((p) => p.scrollTop), l).toBe(0)
      // Each OBS hint is one line: the URL parameter is not split.
      for (const h of ['ObsSizeHint', 'ObsSoundHint']) expect((await box(page, h)).height, `${l} ${h}`).toBeLessThan(30)
    }
  })

  test('Size: 4:3, 9:16 and a bad custom size; no Save needed', async ({page}) => {
    await openObs(page)
    await el(page, 'ObsShape/4:3').locator('input').check()
    await expect(el(page, 'sourceWidth')).toHaveText('1440')
    const four = await box(page, 'ObsPreview')
    expect(Math.abs(four.height - (four.width * 3) / 4)).toBeLessThanOrEqual(1)
    await el(page, 'ObsShape/custom').locator('input').check()
    await el(page, 'sourceWidth').locator('input').fill('1080')
    await el(page, 'sourceHeight').locator('input').fill('1920')
    // A tall source is capped at 600 px and centred in the card.
    const tall = await box(page, 'ObsPreview')
    const card = await box(page, 'ObsPreviewCard')
    expect(Math.abs(tall.height - 600)).toBeLessThanOrEqual(1)
    expect(Math.abs(tall.width - (600 * 9) / 16)).toBeLessThanOrEqual(1)
    expect(Math.abs(tall.x + tall.width / 2 - card.x - card.width / 2)).toBeLessThanOrEqual(1)
    // Both fields share one row.
    expect((await box(page, 'sourceWidth')).y).toBe((await box(page, 'sourceHeight')).y)
    await el(page, 'sourceHeight').locator('input').fill('0')
    await expect(el(page, 'ObsSize/Error')).toHaveText('Допустимо: 1–8192')
    expect((await box(page, 'ObsPreview')).height).toBe(tall.height)
    await expect(save(page)).toBeDisabled()
    await expect(el(page, 'SaveNote')).toHaveCount(0)
  })

  test('port out of range: red with the allowed range, Save blocked', async ({page}) => {
    await openObs(page)
    for (const p of ['80', '70000', '']) {
      await port(page).fill(p)
      await expect(el(page, 'port'), p).toHaveAttribute('data-invalid', '')
      await expect(el(page, 'port/Error')).toHaveText('Допустимо: 1024–65535')
      await expect(save(page)).toBeDisabled()
      await expect(el(page, 'SaveNote')).toHaveAttribute('data-i18n', 'PORT_SAVE_INVALID')
    }
    await port(page).pressSequentially('5a000')
    await expect(port(page)).toHaveValue('5000')
    await expect(el(page, 'port')).not.toHaveAttribute('data-invalid')
    await expect(save(page)).toBeEnabled()
    expect(await overlaySaves(page)).toEqual([])
  })

  test('port change + Save: the URL and the preview follow', async ({page}) => {
    await openObs(page)
    await toggle(page)
    await port(page).fill('5000')
    // The URL shows the applied port until Save.
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4747/')
    await saveObs(page)
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:5000/')
    await expect(frame(page)).toHaveAttribute('src', 'http://127.0.0.1:5000/?sound=0')
    await expect(port(page)).toHaveValue('5000')
    expect((await overlaySaves(page)).map((o) => o.port)).toEqual([4747, 5000])
  })

  test('Copy URL: the clipboard binding gets it and "Copied" shows', async ({page}) => {
    await openObs(page)
    await toggle(page)
    await el(page, 'ObsCopy').click()
    await expect(el(page, 'ObsCopied')).toHaveText('Скопировано')
    expect((await calls(page)).filter((c) => c[0] === 'Overlay.CopyURL')).toHaveLength(1)
    expect(await page.evaluate(() => (window as any).__wailsClipboard)).toBe('http://127.0.0.1:4747/')
    await expect(el(page, 'ObsCopied')).toBeHidden({timeout: 3000})
  })

  test('leaving with unsaved edits drops them; Save keeps them', async ({page}) => {
    await openObs(page)
    await port(page).fill('5000')
    await el(page, 'NavSettings').click()
    await expect(el(page, 'LeaveDialog')).toHaveCount(0)
    await expect(el(page, 'SaveNote')).toHaveCount(0)
    await el(page, 'NavObs').click()
    await expect(port(page)).toHaveValue('4747')
    await port(page).fill('5000')
    await el(page, 'NavHome').click()
    await expect(el(page, 'HomePage')).toBeVisible()
    expect(await overlaySaves(page)).toEqual([])
    await el(page, 'NavObs').click()
    await port(page).fill('5000')
    await el(page, 'SaveChanges').click()
    await expect(el(page, 'SaveChanges')).toBeDisabled()
    await el(page, 'NavImages').click()
    await expect(el(page, 'ImagesPage')).toBeVisible()
    expect(await overlaySaves(page)).toEqual([{enabled: false, port: 5000}])
    await el(page, 'NavObs').click()
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:5000/')
  })

})

test.describe('OBS page on a busy port', () => {
  test.use({viewport: {width: 1920, height: 1080}, overlayBusy: [4747, 4800]})

  test('error status with the message and the placeholder, not a Save error; a free port starts it', async ({page}) => {
    await openObs(page)
    await toggle(page)
    await expect(el(page, 'SaveError')).toHaveCount(0)
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'error')
    await expect(el(page, 'ObsStatus')).toHaveText('Ошибка')
    await expect(el(page, 'ObsError')).toContainText('address already in use')
    await expect(el(page, 'ObsError')).toContainText('4747')
    // The setting stays on: the next app start tries again.
    await expect(enabled(page)).toBeChecked()
    await expect(el(page, 'ObsPreviewOff')).toBeVisible()
    await expect(frame(page)).toHaveCount(0)
    await setPort(page, '4900')
    await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
    await expect(el(page, 'ObsError')).toHaveCount(0)
    await expect(frame(page)).toHaveAttribute('src', 'http://127.0.0.1:4900/?sound=0')
    // Running: a busy new port keeps the old one and says why.
    await setPort(page, '4800')
    await expect(el(page, 'ObsError')).toContainText('4800')
    await expect(el(page, 'ObsUrl')).toHaveText('http://127.0.0.1:4900/')
    await expect(port(page)).toHaveValue('4900')
    await expect(frame(page)).toHaveAttribute('src', 'http://127.0.0.1:4900/?sound=0')
  })
})

test.describe('OBS page screenshot', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  test('running, after a copy (visual check, not asserted)', async ({page}) => {
    test.skip(!SHOT, 'set OBS_SHOT to a PNG path')
    await openObs(page)
    await page.evaluate(() => document.fonts.ready)
    await toggle(page)
    await expect(page.frameLocator('[data-el="ObsPreviewFrame"]').locator('#stub')).toBeVisible()
    await el(page, 'ObsCopy').click()
    await expect(el(page, 'ObsCopied')).toBeVisible()
    await page.screenshot({path: SHOT!})
  })
})
