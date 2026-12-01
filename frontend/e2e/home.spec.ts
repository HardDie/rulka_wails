import {expect, test} from './fixtures'
import {refState, spinState} from '../test/states'
import type {Plan} from '../src/lib/spin'
import type {Page} from '@playwright/test'

// Home page (ADR 017 §5, ADR 018): only the Roulette card, on the Wails mock.
// Loading lives on Images (images.spec.ts); the winner flow: winner.spec.ts.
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

  test('only the Roulette card, text buttons, no setting', async ({page}) => {
    await page.goto('/')
    const home = el(page, 'HomePage')
    await expect(home).toBeVisible()
    await expect(el(page, 'HomeRoulette')).toBeVisible()
    // The update panel (P8.5) stays hidden until Update is pressed.
    await expect(home.locator('h2:visible')).toHaveText(['Рулетка'])
    await expect(home.locator('button:visible')).toHaveText(['Крутить', 'Стоп', 'Удалить победителя', 'Перемешать', 'Обновить'])
    await expect(home.locator('img')).toHaveCount(0)
    await expect(home.locator('input')).toHaveCount(0)
    // No loading, no timer (ADR 018); no plain Save, no old window.
    const gone = ['HomeImages', 'HomeTimer', 'LoadFolder', 'LoadImage', 'ImageCount', 'LastFolder',
      'PlainSave', 'MainSettings', 'Windows', 'NumericalBlock']
    for (const name of gone) await expect(el(page, name), name).toHaveCount(0)
    // The card fits the page without scrolling, inside the panel.
    const fits = await el(page, 'PanelPage').evaluate((e) => e.scrollHeight <= e.clientHeight)
    expect(fits).toBe(true)
    const panel = (await el(page, 'Panel').boundingBox())!
    const b = (await el(page, 'HomeRoulette').boundingBox())!
    expect(b.x).toBeGreaterThanOrEqual(panel.x)
    expect(b.x + b.width).toBeLessThanOrEqual(panel.x + panel.width)
    expect(b.y + b.height).toBeLessThanOrEqual(panel.y + panel.height)
  })

  test('images load on the Images page, then roll from Home', async ({page}) => {
    await page.goto('/')
    await el(page, 'NavImages').click()
    await el(page, 'ImagesLoadFolder').click()
    await expect(el(page, 'ImagesCount')).toHaveText('10')
    await el(page, 'NavHome').click()
    await el(page, 'Roll').click()
    await expect.poll(() => callNames(page)).toEqual(expect.arrayContaining(['OpenFolder', 'Spin']))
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

  test('the language switch reaches Home', async ({page}) => {
    await page.goto('/')
    await expect(el(page, 'Roll')).toHaveText('Крутить')
    await el(page, 'NavSettings').click()
    await el(page, 'Language/en').locator('input').check()
    await el(page, 'SaveChanges').click()
    await el(page, 'NavHome').click()
    await expect(el(page, 'Roll')).toHaveText('Roll')
    await expect(el(page, 'HomeRoulette').locator('h2')).toHaveText('Roulette')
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
    await el(page, 'DeleteWinner').click()
    expect(await callNames(page)).toContain('DeleteWinner')
    await expect(el(page, 'DeleteWinner')).toBeDisabled()
    await el(page, 'NavImages').click()
    await expect(el(page, 'ImagesCount')).toHaveText('9')
  })
})

test.describe('home screenshot', () => {
  test.skip(!SHOT, 'set HOME_SHOT to a PNG path')
  // The ten reference images in the cells: the README screenshot.
  test.use({viewport: {width: 1920, height: 1080}, wailsState: refState(0)})

  test('Home at 1920x1080', async ({page}) => {
    await page.goto('/')
    await el(page, 'NavImages').click()
    await el(page, 'ImagesLoadFolder').click()
    await expect(el(page, 'ImagesCount')).toHaveText('10')
    await el(page, 'NavHome').click()
    await expect(el(page, 'HomeRoulette')).toBeVisible()
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
    await page.evaluate(() => document.fonts.ready)
    // Rulka's tinted frames (ADR 020) are baked after start.
    await expect(page.locator('html')).toHaveAttribute('data-look', 'ready')
    await page.screenshot({path: SHOT!})
  })
})
