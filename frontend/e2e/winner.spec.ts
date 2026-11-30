import {expect, test} from './fixtures'
import {spinState} from '../test/states'
import type {Plan} from '../src/lib/spin'
import type {Page} from '@playwright/test'

// Winner flow (DeleteWinnerRelatedContent, CellCover click) on a spin plan
// served by the Wails mock and driven by Playwright's fake clock.
// Rulka draws no winner highlight: the winner is the cell on the centre line.
const T0 = Date.UTC(2026, 10, 29, 12, 0, 0)

const cell = (page: Page, i: number) => page.locator(`[data-el="ImageCell"][data-cell="${i}"]`)
const rows = (page: Page) => page.locator('[data-el="ContentElementView"]')
const names = (page: Page) => page.locator('[data-el="ContentName"]').allTextContents()
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls as unknown[][])
const played = (page: Page) => page.evaluate(() => ((window as any).__played as string[]).length)

// Load the page with a spin started at T0 and run the clock past its end.
async function spinToEnd(page: Page, plan: Plan) {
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
  await page.clock.install({time: T0 - 1000})
  await page.goto('/')
  await expect(page.locator('[data-el="ImageCell"]').first()).toBeVisible()
  await page.clock.runFor(1000 + Math.ceil(plan.duration * 1000) + 600)
}

async function listNames(page: Page): Promise<string[]> {
  await page.locator('[data-el="NavImages"]').click()
  const got = await names(page)
  await page.locator('[data-el="NavHome"]').click()
  return got
}

test.describe('winner', () => {
  const st = spinState({startedAt: T0})
  const plan = st.spin!.plan as unknown as Plan
  const winnerItem = st.strip.cells[plan.winner].item
  const winnerName = `img${String(winnerItem).padStart(2, '0')}`
  test.use({viewport: {width: 1344, height: 756}, wailsState: st})

  test('spin, delete winner: list shrinks, winner cell empties, others keep images', async ({page}) => {
    await spinToEnd(page, plan)
    await expect(cell(page, plan.winner)).toHaveAttribute('data-item', String(winnerItem))
    await expect(cell(page, plan.winner).locator('[data-el="ImageContent"]')).toHaveCount(1)
    const before = await listNames(page)
    expect(before).toHaveLength(10)
    expect(before).toContain(winnerName)
    const others = await page.locator('[data-el="ImageCell"]').evaluateAll(
      (els, w) => els.filter((e) => (e as HTMLElement).dataset.cell !== String(w))
        .map((e) => [(e as HTMLElement).dataset.cell, (e as HTMLElement).dataset.item]),
      plan.winner,
    )
    const sounds = await played(page)

    await page.locator('[data-el="DeleteWinner"]').click()

    // The cell stays on the centre line, empty.
    await expect(cell(page, plan.winner)).toHaveAttribute('data-item', '0')
    await expect(cell(page, plan.winner).locator('[data-el="ImageContent"]')).toHaveCount(0)
    // Other cells keep their images, also ones showing the deleted image.
    for (const [i, item] of others) await expect(cell(page, Number(i))).toHaveAttribute('data-item', item!)
    // The content list lost the winner's image.
    await page.locator('[data-el="NavImages"]').click()
    await expect(rows(page)).toHaveCount(9)
    expect(await names(page)).toEqual(before.filter((n) => n !== winnerName))
    // Delete winner has no click sound (Rulka's DeleteCurrentElementButton has no ClickSound).
    expect(await played(page)).toBe(sounds)
    expect((await calls(page)).map((c) => c[0])).toContain('DeleteWinner')
  })

  test('no second delete: the button waits for the next winner (ADR 017 §5)', async ({page}) => {
    await spinToEnd(page, plan)
    const del = page.locator('[data-el="DeleteWinner"]')
    await del.click()
    await expect(cell(page, plan.winner)).toHaveAttribute('data-item', '0')
    await expect(del).toBeDisabled()
    expect((await calls(page)).filter((c) => c[0] === 'DeleteWinner')).toHaveLength(1)
    expect(await listNames(page)).toHaveLength(9)
  })
})

test.describe('winner in Closed mode', () => {
  const st = spinState({startedAt: T0, cellMode: 2})
  const plan = st.spin!.plan as unknown as Plan
  test.use({viewport: {width: 1344, height: 756}, wailsState: st})

  const covered = (page: Page, i: number) => cell(page, i).locator('[data-el="CellCover"]')

  test('the winner uncovers; a click toggles a cover; delete empties the winner', async ({page}) => {
    await spinToEnd(page, plan)
    // AnnounceWinner uncovers the winner; the cover slides away in 1 s.
    await page.clock.runFor(1000)
    await expect(covered(page, plan.winner)).toHaveCount(0)
    const other = plan.winner - 1
    await expect(covered(page, other)).toHaveCount(1)

    // A click on a covered cell slides its cover away, a second one back.
    await cell(page, other).locator('[data-el="CellHit"]').click()
    await page.clock.runFor(1100)
    await expect(covered(page, other)).toHaveCount(0)
    await cell(page, other).locator('[data-el="CellHit"]').click()
    await page.clock.runFor(1100)
    await expect(covered(page, other)).toHaveCount(1)
    const toggles = (await calls(page)).filter((c) => c[0] === 'ToggleCover')
    expect(toggles).toEqual([['ToggleCover', other], ['ToggleCover', other]])

    await page.locator('[data-el="DeleteWinner"]').click()
    await expect(cell(page, plan.winner)).toHaveAttribute('data-item', '0')
    expect(await listNames(page)).toHaveLength(9)
  })
})
