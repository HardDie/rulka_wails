// P8.5: the version and the update panel of Home, on the mocked
// bindings.Update (wails-mock.ts, `wailsUpdate`). The chromium and webkit
// projects run it. Set UPDATE_SHOTS to a folder to save screenshots.
import {mkdirSync} from 'node:fs'
import {expect, test} from './fixtures'
import {makeState} from '../test/states'
import type {Page, TestInfo} from '@playwright/test'

const SHOTS = process.env.UPDATE_SHOTS

type Box = {x: number; y: number; width: number; height: number}

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)

async function box(page: Page, name: string): Promise<Box> {
  const b = await el(page, name).first().boundingBox()
  if (!b) throw new Error(`no box: ${name}`)
  return b
}

const inside = (a: Box, b: Box, pad = 0) =>
  a.x >= b.x + pad - 1 && a.y >= b.y + pad - 1 &&
  a.x + a.width <= b.x + b.width - pad + 1 && a.y + a.height <= b.y + b.height - pad + 1

const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1

const sheet = (page: Page) => el(page, 'UpdatePanel')
const calls = (page: Page) =>
  page.evaluate(() => ((window as any).__wailsCalls as unknown[][]).map((c) => c[0]).filter((n) => String(n).startsWith('Update.')))

// Opens the panel and waits for the slide to end.
async function openPanel(page: Page) {
  await el(page, 'UpdateOpen').click()
  await expect(sheet(page)).toHaveClass(/\bopen\b/)
  await expect(sheet(page)).toBeVisible()
  await expect.poll(() => sheet(page).evaluate((e) => getComputedStyle(e).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/)
}

async function shot(page: Page, info: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('html')).toHaveAttribute('data-look', 'ready')
  const file = `${info.project.name}-update-${name}.png`
  const body = await page.screenshot({path: info.outputPath(file)})
  await info.attach(name, {body, contentType: 'image/png'})
  if (SHOTS) {
    mkdirSync(SHOTS, {recursive: true})
    await page.screenshot({path: `${SHOTS}/${file}`})
  }
}

test.use({viewport: {width: 1920, height: 1080}, wailsState: makeState({images: 10, cells: [4, 2, 1, 5, 8]})})

test.describe('closed', () => {
  test('version bottom right inside the frame, Update left of it', async ({page}, info) => {
    await page.goto('/')
    await expect(el(page, 'AppVersion')).toHaveText('v0.2.0')
    await expect(el(page, 'UpdateOpen')).toHaveText('Обновить')
    await expect(sheet(page)).toBeHidden()
    const frame = await box(page, 'PanelFrame')
    const ver = await box(page, 'AppVersion')
    const btn = await box(page, 'UpdateOpen')
    const card = await box(page, 'HomeRoulette')
    // Inside the frame's 10 px ring, near the bottom right corner.
    expect(inside(ver, frame, 10)).toBe(true)
    expect(inside(btn, frame, 10)).toBe(true)
    expect(frame.x + frame.width - (ver.x + ver.width)).toBeLessThan(40)
    expect(frame.y + frame.height - (btn.y + btn.height)).toBeLessThan(40)
    // One row: the button left of the version, centres aligned.
    expect(btn.x + btn.width).toBeLessThanOrEqual(ver.x)
    expect(Math.abs(btn.y + btn.height / 2 - (ver.y + ver.height / 2))).toBeLessThanOrEqual(2)
    // Below the Roulette card, clear of every Home control.
    expect(btn.y).toBeGreaterThan(card.y + card.height)
    for (const name of ['Roll', 'Stop', 'DeleteWinner', 'Shuffle']) {
      const b = await box(page, name)
      expect(overlap(b, btn), name).toBe(false)
      expect(overlap(b, ver), name).toBe(false)
    }
    expect(await el(page, 'UpdateOpen').evaluate((e) => getComputedStyle(e).borderImageSource)).toContain('contorlWindow')
    // Nothing asked before the panel opens.
    expect(await calls(page)).not.toContain('Update.Check')
    await shot(page, info, 'closed')
  })

  test('English labels', async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('wails-mock:language', 'en'))
    await page.goto('/')
    await expect(el(page, 'UpdateOpen')).toHaveText('Update')
    await el(page, 'UpdateOpen').click()
    await expect(el(page, 'UpdateClose')).toHaveText('Close')
    await expect(el(page, 'UpdateMessage')).toContainText('You have the latest version: v0.2.0')
  })
})

test.describe('available update', () => {
  test.use({wailsUpdate: {version: '0.2.0', latest: 'v0.3.0', stepMs: 1500}})

  test('slides up inside the frame, downloads with progress, restarts', async ({page}, info) => {
    await page.goto('/')
    // Closed: pushed below the page bottom.
    const closed = await sheet(page).evaluate((e) => getComputedStyle(e).transform)
    expect(closed).toMatch(/^matrix\(1, 0, 0, 1, 0, [1-9]/)
    expect(await sheet(page).evaluate((e) => getComputedStyle(e).transitionProperty)).toContain('transform')
    await openPanel(page)
    await expect(sheet(page)).toHaveAttribute('data-state', 'available')
    await expect(el(page, 'UpdateValue')).toHaveText('v0.3.0')
    await expect(el(page, 'UpdateNotes')).toHaveText('https://github.com/HardDie/rulka_wails/releases/latest')
    expect(await calls(page)).toContain('Update.Check')

    // Inside the frame ring, over the page bottom, clear of the Roulette card.
    const frame = await box(page, 'PanelFrame')
    const panel = await box(page, 'UpdatePanel')
    expect(inside(panel, frame, 10)).toBe(true)
    expect(frame.y + frame.height - (panel.y + panel.height)).toBeLessThanOrEqual(12)
    expect(overlap(panel, await box(page, 'HomeRoulette'))).toBe(false)
    for (const name of ['UpdateDownload', 'UpdateClose', 'UpdateMessage', 'UpdateNotes']) {
      const b = await box(page, name)
      expect(inside(b, panel), name).toBe(true)
    }
    expect(overlap(await box(page, 'UpdateDownload'), await box(page, 'UpdateClose'))).toBe(false)
    expect(await sheet(page).evaluate((e) => getComputedStyle(e).borderImageSource)).toMatch(/^url\("data:image\/png/)
    await shot(page, info, 'available')

    await el(page, 'UpdateDownload').click()
    await expect(sheet(page)).toHaveAttribute('data-state', 'downloading')
    const bar = el(page, 'UpdateProgress')
    await expect(bar).toHaveAttribute('aria-valuenow', '25')
    await expect(el(page, 'UpdateProgressText')).toContainText('25%')
    await expect(el(page, 'UpdateProgressText')).toContainText('1.0 / 3.8 МБ')
    const w25 = (await box(page, 'UpdateProgressFill')).width
    expect(inside(await box(page, 'UpdateProgress'), panel)).toBe(true)
    await shot(page, info, 'downloading')
    await expect(bar).toHaveAttribute('aria-valuenow', '50')
    expect((await box(page, 'UpdateProgressFill')).width).toBeGreaterThan(w25)

    await expect(sheet(page)).toHaveAttribute('data-state', 'ready', {timeout: 10_000})
    await expect(bar).toHaveAttribute('aria-valuenow', '100')
    await expect(el(page, 'UpdateMessage')).toContainText('v0.3.0')
    await shot(page, info, 'ready')
    await el(page, 'UpdateRestart').click()
    await expect.poll(() => page.evaluate(() => (window as any).__wailsRestarted)).toBe(true)
  })

  test('Cancel stops the download', async ({page}) => {
    await page.goto('/')
    await openPanel(page)
    await el(page, 'UpdateDownload').click()
    await expect(sheet(page)).toHaveAttribute('data-state', 'downloading')
    await el(page, 'UpdateCancel').click()
    await expect(sheet(page)).toHaveAttribute('data-state', 'available')
    await expect(el(page, 'UpdateProgress')).toHaveCount(0)
    expect(await calls(page)).toContain('Update.Cancel')
  })

  test('Close and Escape hide the panel; the download keeps running', async ({page}) => {
    await page.goto('/')
    await openPanel(page)
    await el(page, 'UpdateClose').click()
    await expect(sheet(page)).toBeHidden()
    await expect(el(page, 'UpdateOpen')).toBeFocused()
    await openPanel(page)
    await el(page, 'UpdateDownload').click()
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toBeHidden()
    await expect(el(page, 'UpdateOpen')).toBeVisible()
    // Reopened: the current state, no new check, no cancel.
    await expect.poll(() => page.evaluate(() => (window as any).go.bindings.Update.Status().then((s: any) => s.state)), {timeout: 10_000})
      .toBe('ready')
    await openPanel(page)
    await expect(sheet(page)).toHaveAttribute('data-state', 'ready')
    await expect(el(page, 'UpdateRestart')).toBeVisible()
    const c = await calls(page)
    expect(c.filter((n) => n === 'Update.Check')).toHaveLength(1)
    expect(c).not.toContain('Update.Cancel')
  })

  test('no slide with reduced motion', async ({page}) => {
    await page.emulateMedia({reducedMotion: 'reduce'})
    await page.goto('/')
    expect(await sheet(page).evaluate((e) => getComputedStyle(e).transitionDuration)).toMatch(/^0s/)
    await el(page, 'UpdateOpen').click()
    expect(await sheet(page).evaluate((e) => getComputedStyle(e).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/)
  })
})

test.describe('download error', () => {
  test.use({wailsUpdate: {latest: '0.3.0', downloadError: 'checksum mismatch', stepMs: 20}})

  test('shows the error; Retry downloads again', async ({page}) => {
    await page.goto('/')
    await openPanel(page)
    await el(page, 'UpdateDownload').click()
    await expect(sheet(page)).toHaveAttribute('data-state', 'error')
    await expect(el(page, 'UpdateMessage')).toContainText('Не удалось обновить: checksum mismatch')
    await el(page, 'UpdateRetry').click()
    await expect.poll(async () => (await calls(page)).filter((n) => n === 'Update.Download').length).toBe(2)
  })
})

test.describe('check error', () => {
  test.use({wailsUpdate: {checkError: 'offline'}})

  test('Retry checks again', async ({page}) => {
    await page.goto('/')
    await openPanel(page)
    await expect(sheet(page)).toHaveAttribute('data-state', 'error')
    await expect(el(page, 'UpdateValue')).toHaveText('offline')
    await el(page, 'UpdateRetry').click()
    await expect.poll(async () => (await calls(page)).filter((n) => n === 'Update.Check').length).toBe(2)
  })
})

test.describe('restart error', () => {
  test.use({wailsUpdate: {latest: '0.3.0', restartError: 'cannot write to the app\'s folder', stepMs: 10}})

  test('shows why the swap failed', async ({page}) => {
    await page.goto('/')
    await openPanel(page)
    await el(page, 'UpdateDownload').click()
    await el(page, 'UpdateRestart').click()
    await expect(sheet(page)).toHaveAttribute('data-state', 'error')
    await expect(el(page, 'UpdateValue')).toHaveText('cannot write to the app\'s folder')
    expect(await page.evaluate(() => (window as any).__wailsRestarted)).toBeFalsy()
  })
})

test('up to date: the version and Check again', async ({page}) => {
  await page.goto('/')
  await openPanel(page)
  await expect(sheet(page)).toHaveAttribute('data-state', 'upToDate')
  await expect(el(page, 'UpdateMessage')).toContainText('У вас последняя версия: v0.2.0')
  await el(page, 'UpdateCheck').click()
  await expect.poll(async () => (await calls(page)).filter((n) => n === 'Update.Check').length).toBe(2)
})

test.describe('dev build', () => {
  test.use({wailsUpdate: {version: 'dev'}})

  test('shows dev; the panel says updates are off', async ({page}) => {
    await page.goto('/')
    await expect(el(page, 'AppVersion')).toHaveText('dev')
    await openPanel(page)
    await expect(sheet(page)).toHaveAttribute('data-state', 'dev')
    await expect(el(page, 'UpdateMessage')).toContainText('Сборка для разработки')
    await expect(sheet(page).locator('button')).toHaveCount(1)
    expect(await calls(page)).not.toContain('Update.Check')
  })
})
