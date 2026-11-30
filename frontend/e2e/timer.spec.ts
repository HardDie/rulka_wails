import {expect, test} from './fixtures'
import {refState} from '../test/states'
import type {Page} from '@playwright/test'

// Auto-roll timer (TriggerTimer, Period) on the Wails mock, which ticks
// like the Go service; Playwright's fake clock drives it.
const main = (page: Page) => page.locator('[data-el="MainWindow"]')
const trigger = (page: Page) => main(page).locator('[data-el="TriggerTimer"]')
const period = (page: Page) => main(page).locator('[data-el="Period"]')
const texts = (scope: ReturnType<typeof trigger>) => scope.locator('input').evaluateAll(
  (els) => els.map((e) => (e as HTMLInputElement).value).join(':'))
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls as unknown[][])
const autoSpins = async (page: Page) => (await calls(page)).filter((c) => c[0] === 'Spin' && c[1] === 'timer').length
const played = (page: Page) => page.evaluate(() => (window as any).__played as string[])

async function open(page: Page) {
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
  await page.clock.install({time: Date.UTC(2026, 10, 29, 12, 0, 0)})
  await page.goto('/')
  await expect(trigger(page)).toBeVisible()
}

test.describe('auto-roll timer', () => {
  test.use({viewport: {width: 1344, height: 756}, wailsState: refState()})

  test('set a period, start: the clock counts and Spin runs at each period', async ({page}) => {
    await open(page)
    await expect(trigger(page)).not.toHaveAttribute('data-inert')
    const secs = period(page).locator('[data-el="Seconds"]')
    await secs.fill('3')
    await secs.blur()
    expect((await calls(page)).at(-1)).toEqual(['SetTimerPeriod', 0, 0, 0, 3])
    await expect.poll(() => texts(period(page))).toBe('00:00:00:03')

    const play = trigger(page).locator('[data-el="StartTimerForward"]')
    await play.click()
    await expect(play).toHaveAttribute('data-running', '')
    await expect(play.locator('img')).toHaveAttribute('src', /pauseButton/)
    await expect.poll(async () => (await played(page)).some((s) => /timerStart/.test(s))).toBe(true)

    await page.clock.runFor(2000)
    await expect.poll(() => texts(trigger(page))).toBe('00:00:00:02')
    expect(await autoSpins(page)).toBe(0)
    await page.clock.runFor(1000)
    await expect.poll(() => autoSpins(page)).toBe(1)
    await page.clock.runFor(6000)
    await expect.poll(() => texts(trigger(page))).toBe('00:00:00:09')
    expect(await autoSpins(page)).toBe(3)

    // Pause: ButtonClick, the clock holds; stop: zero.
    await play.click()
    await expect(play.locator('img')).toHaveAttribute('src', /rollButton/)
    await expect.poll(async () => (await played(page)).some((s) => /buttonClick/.test(s))).toBe(true)
    await page.clock.runFor(3000)
    expect(await texts(trigger(page))).toBe('00:00:00:09')
    await trigger(page).locator('[data-el="StopTimer"]').click()
    await expect.poll(() => texts(trigger(page))).toBe('00:00:00:00')
  })

  test('count-down: rolls at zero, stops with TimerStop', async ({page}) => {
    await open(page)
    const back = trigger(page).locator('[data-el="StartTimerBackward"]')
    await expect(back.locator('img')).toHaveAttribute('src', /revertedDirection/)
    await back.click()
    await expect(back.locator('img')).toHaveAttribute('src', /forwardDirection/)
    await trigger(page).locator('[data-el="Seconds"]').fill('2')
    await period(page).locator('[data-el="Seconds"]').fill('5')
    await trigger(page).locator('[data-el="Seconds"]').blur()
    await trigger(page).locator('[data-el="StartTimerForward"]').click()
    await page.clock.runFor(2000)
    await expect.poll(() => texts(trigger(page))).toBe('00:00:00:00')
    await expect(trigger(page).locator('[data-el="StartTimerForward"]')).not.toHaveAttribute('data-running')
    expect(await autoSpins(page)).toBe(1)
    await expect.poll(async () => (await played(page)).some((s) => /timerStop/.test(s))).toBe(true)
    await page.clock.runFor(3000)
    expect(await autoSpins(page)).toBe(1)
  })
})
