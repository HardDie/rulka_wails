import {MOCK_FOLDER, expect, test} from './fixtures'
import {spinState} from '../test/states'
import type {Plan} from '../src/lib/spin'
import type {Page} from '@playwright/test'

// Home page (ADR 017 §5, P6.3): Images, Roulette and Auto-roll timer cards
// on the Wails mock. The timer itself: timer.spec.ts; the winner flow: winner.spec.ts.
const SHOT = process.env.HOME_SHOT

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls as unknown[][])
const callNames = async (page: Page) => (await calls(page)).map((c) => c[0])
const played = (page: Page) => page.evaluate(() => (window as any).__played as string[])

async function spyAudio(page: Page) {
  await page.addInitScript(() => {
    const w = window as any
    w.__played = []
    // Fall back to <audio> elements so the spy sees every clip.
    delete (window as any).AudioContext
    HTMLMediaElement.prototype.play = function () {
      w.__played.push(this.src)
      return Promise.resolve()
    }
  })
}

test.describe('home page at 1920x1080', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  test('three cards, text buttons, no setting', async ({page}) => {
    await page.goto('/')
    const home = el(page, 'HomePage')
    await expect(home).toBeVisible()
    for (const card of ['HomeImages', 'HomeRoulette', 'HomeTimer']) await expect(el(page, card)).toBeVisible()
    await expect(home.locator('h2')).toHaveText(['Картинки', 'Рулетка', 'Таймер автозапуска'])
    await expect(home.locator('img')).toHaveCount(0)
    // Only the eight timer fields take input; no plain Save, no old window.
    await expect(home.locator('input')).toHaveCount(8)
    for (const gone of ['PlainSave', 'MainSettings', 'Windows', 'NumericalBlock']) await expect(el(page, gone)).toHaveCount(0)
    // Everything fits the page without scrolling, inside the panel.
    const fits = await el(page, 'PanelPage').evaluate((e) => e.scrollHeight <= e.clientHeight)
    expect(fits).toBe(true)
    const panel = (await el(page, 'Panel').boundingBox())!
    for (const card of ['HomeImages', 'HomeRoulette', 'HomeTimer']) {
      const b = (await el(page, card).boundingBox())!
      expect(b.x, card).toBeGreaterThanOrEqual(panel.x)
      expect(b.x + b.width, card).toBeLessThanOrEqual(panel.x + panel.width)
      expect(b.y + b.height, card).toBeLessThanOrEqual(panel.y + panel.height)
    }
  })

  test('load folder: count and last folder; load image', async ({page}) => {
    await page.goto('/')
    await expect(el(page, 'ImageCount')).toHaveText('0')
    await expect(el(page, 'LastFolder')).toHaveText('Пока нет')
    await el(page, 'LoadFolder').click()
    await expect(el(page, 'ImageCount')).toHaveText('10')
    await expect(el(page, 'LastFolder')).toHaveText(MOCK_FOLDER)
    await expect(el(page, 'LastFolder')).toHaveAttribute('title', MOCK_FOLDER)
    await el(page, 'LoadImage').click()
    await expect(el(page, 'ImageCount')).toHaveText('1')
    expect(await callNames(page)).toEqual(expect.arrayContaining(['OpenFolder', 'OpenFile']))
  })

  test('roll, stop with its click, shuffle', async ({page}) => {
    await spyAudio(page)
    await page.goto('/')
    await el(page, 'Roll').click()
    await expect.poll(() => callNames(page)).toContain('Spin')
    const before = (await played(page)).length
    await el(page, 'Stop').click()
    await expect.poll(() => callNames(page)).toContain('Stop')
    // Rulka's ClickSound on StopButton: SOUND_BUTTON_STOP_CLICK_IMG.
    await expect.poll(async () => (await played(page)).slice(before).some((s) => /wrongGuess/.test(s))).toBe(true)
    await el(page, 'Shuffle').click()
    await expect.poll(() => callNames(page)).toContain('Regenerate')
    // No settings changed: nothing to save.
    expect(await callNames(page)).not.toContain('UpdateConfig')
  })

  test('timer buttons call the bindings', async ({page}) => {
    await page.clock.install({time: Date.UTC(2026, 10, 30, 12, 0, 0)})
    await page.goto('/')
    await el(page, 'TimerPeriod').locator('[data-el="Minutes"]').fill('2')
    await expect.poll(async () => (await calls(page)).at(-1)).toEqual(['SetTimerPeriod', 0, 0, 2, 0])
    await el(page, 'TimerClock').locator('[data-el="Seconds"]').fill('5')
    await expect.poll(async () => (await calls(page)).at(-1)).toEqual(['SetTimerClock', 0, 0, 0, 5])
    await el(page, 'TimerDown').click()
    await expect(el(page, 'TimerDown')).toHaveAttribute('aria-pressed', 'true')
    await el(page, 'TimerToggle').click()
    await expect(el(page, 'TimerToggle')).toHaveText('Пауза')
    await el(page, 'TimerStop').click()
    await expect(el(page, 'TimerToggle')).toHaveText('Старт')
    expect(await callNames(page)).toEqual(
      expect.arrayContaining(['TimerSwitchDirection', 'TimerToggle', 'TimerStop']))
  })

  test('the language switch reaches Home', async ({page}) => {
    await page.goto('/')
    await expect(el(page, 'Roll')).toHaveText('Крутить')
    await el(page, 'NavSettings').click()
    await el(page, 'Language/en').locator('input').check()
    await el(page, 'SaveChanges').click()
    await el(page, 'NavHome').click()
    await expect(el(page, 'Roll')).toHaveText('Roll')
    await expect(el(page, 'TimerPeriodField/Hint')).toContainText('0: never rolls')
  })
})

test.describe('home delete winner', () => {
  const T0 = Date.UTC(2026, 10, 30, 12, 0, 0)
  const st = spinState({startedAt: T0})
  const plan = st.spin!.plan as unknown as Plan
  test.use({viewport: {width: 1920, height: 1080}, wailsState: st})

  test('disabled while spinning, enabled on a winner, disabled again after the delete', async ({page}) => {
    await page.clock.install({time: T0 - 1000})
    await page.goto('/')
    await expect(el(page, 'DeleteWinner')).toBeDisabled()
    await page.clock.runFor(1000 + Math.ceil(plan.duration * 1000) + 600)
    await expect(el(page, 'DeleteWinner')).toBeEnabled()
    await expect(el(page, 'ImageCount')).toHaveText('10')
    await el(page, 'DeleteWinner').click()
    await expect(el(page, 'ImageCount')).toHaveText('9')
    expect(await callNames(page)).toContain('DeleteWinner')
    await expect(el(page, 'DeleteWinner')).toBeDisabled()
  })
})

test.describe('home screenshot', () => {
  test.skip(!SHOT, 'set HOME_SHOT to a PNG path')
  test.use({viewport: {width: 1920, height: 1080}})

  test('Home at 1920x1080', async ({page}) => {
    await page.goto('/')
    await el(page, 'LoadFolder').click()
    await expect(el(page, 'ImageCount')).toHaveText('10')
    await el(page, 'TimerPeriod').locator('[data-el="Minutes"]').fill('5')
    await el(page, 'TimerPeriod').locator('[data-el="Minutes"]').blur()
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({path: SHOT!})
  })
})
