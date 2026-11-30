import {expect, test, type Page} from '@playwright/test'
import {CONTROL_PORT} from './ports'

// The OBS page (P4.4) against the real Go server: internal/overlay/e2eserver
// serves the built overlay.html, /img and /events from a roulette service
// with ten generated images. The test drives the service through the
// harness's control API on its own port; the overlay itself stays read-only.
const control = `http://127.0.0.1:${CONTROL_PORT}`

interface GoState {
  version: number
  spinning: boolean
  spin: {plan: {duration: number; winner: number}; startedAt: number} | null
  winner: {cell: number; item: number} | null
}

async function goState(page: Page): Promise<GoState> {
  return (await page.request.get(`${control}/state`)).json()
}

async function spin(page: Page): Promise<GoState> {
  return (await page.request.post(`${control}/spin`)).json()
}

// The cell on the centre line of CellsContainer (the arrow line; Rulka draws
// no winner highlight): its strip index and entry ID.
function centreCell(page: Page): Promise<{cell: number; item: number} | null> {
  return page.evaluate(() => {
    const field = document.querySelector('[data-el="CellsContainer"]')!.getBoundingClientRect()
    const y = field.top + field.height / 2
    for (const el of document.querySelectorAll<HTMLElement>('[data-el="ImageCell"]')) {
      const r = el.getBoundingClientRect()
      if (r.top <= y && y < r.bottom) return {cell: Number(el.dataset.cell), item: Number(el.dataset.item)}
    }
    return null
  })
}

async function box(page: Page, name: string) {
  const b = await page.locator(`[data-el="${name}"]`).first().boundingBox()
  if (!b) throw new Error(`no box: ${name}`)
  return b
}

// The work window boxes of the app at 1920x1080 (screen.spec.ts, Layout-Spec.md).
const APP_BOXES: [string, number, number, number, number][] = [
  ['WorkWindow', 20, 20, 1386, 1040],
  ['View', 20, 20, 1386, 1040],
  ['RouletterBackground', 30, 30, 1366, 1020],
  ['Border', 20, 20, 1386, 1040],
  ['CellsContainer', 30, 30, 1366, 1020],
]
const APP_WORK = {x: 20, y: 20}

// Each app box moved to the overlay window's corner (x0, y0) and scaled by s.
async function expectBoxes(page: Page, x0: number, y0: number, s: number) {
  for (const [name, x, y, w, h] of APP_BOXES) {
    const b = await box(page, name)
    const want = [x0 + (x - APP_WORK.x) * s, y0 + (y - APP_WORK.y) * s, w * s, h * s]
    ;[b.x, b.y, b.width, b.height].forEach((v, i) => expect(Math.abs(v - want[i]), `${name}[${i}]`).toBeLessThanOrEqual(1))
  }
}

async function ready(page: Page, path = '/') {
  await page.goto(path)
  await expect(page.locator('[data-el="ImageCell"] [data-el="ImageContent"]').first()).toBeVisible()
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
}

test.describe('overlay page on the Go server', () => {
  test.use({viewport: {width: 1386, height: 1040}})

  test('serves the page, not the app, with the strip from the stream', async ({page}) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await ready(page)
    await expect(page).toHaveTitle(/OBS/)
    // No panel, tabs or Save button; view only.
    for (const name of ['ControlPanel', 'SaveButton', 'TabController', 'CellHit']) {
      await expect(page.locator(`[data-el="${name}"]`)).toHaveCount(0)
    }
    // Images come from /img/{id} of the same server.
    const src = await page.locator('[data-el="ImageContent"]').first().getAttribute('src')
    expect(src).toMatch(/^\/img\/\d+$/)
    // Names come through; file paths do not (ADR 015 §8.5).
    await expect(page.locator('[data-el="ImageContent"]').first()).toHaveAttribute('alt', /^img\d\d$/)
    expect(await page.content()).not.toContain('rulka-e2e-')
    expect(errors).toEqual([])
  })

  test('1386x1040 source: the work window fills it, boxes as in the app', async ({page}, info) => {
    await ready(page)
    await expectBoxes(page, 0, 0, 1)
    const shot = await page.screenshot({path: info.outputPath('overlay-1386x1040.png')})
    await info.attach('overlay 1386x1040', {body: shot, contentType: 'image/png'})
  })

  test('?scale=0.5: half size, centred', async ({page}, info) => {
    await ready(page, '/?scale=0.5&sound=0')
    await expectBoxes(page, (1386 - 693) / 2, (1040 - 520) / 2, 0.5)
    const shot = await page.screenshot({path: info.outputPath('overlay-scale-0.5.png')})
    await info.attach('overlay ?scale=0.5', {body: shot, contentType: 'image/png'})
  })

  test('another source aspect: fitted and centred', async ({page}) => {
    await page.setViewportSize({width: 1920, height: 1080})
    await ready(page, '/?scale=abc')
    const s = Math.min(1920 / 1386, 1080 / 1040)
    await expectBoxes(page, (1920 - 1386 * s) / 2, 0, s)
  })

  test('a spin from the API: the page stops on the Go winner, a late page too', async ({page, browser}) => {
    await ready(page)
    // Clicks do nothing: the state does not change.
    const before = await goState(page)
    const rest = await centreCell(page)
    await page.locator('[data-el="ImageCell"]').first().click({force: true})
    expect((await goState(page)).version).toBe(before.version)

    const started = await spin(page)
    expect(started.spinning).toBe(true)
    const ms = started.spin!.plan.duration * 1000

    // A page opened mid-spin catches up from the snapshot.
    const late = await browser.newPage({viewport: {width: 693, height: 520}})
    await late.goto('/?sound=0')
    await expect(late.locator('[data-el="ImageCell"]').first()).toBeVisible()

    // The page moves while Go spins.
    await expect.poll(() => centreCell(page), {timeout: ms}).not.toEqual(rest)

    await expect.poll(async () => (await goState(page)).winner !== null && !(await goState(page)).spinning, {
      timeout: ms + 5000,
    }).toBe(true)
    const done = await goState(page)
    expect(done.winner!.item).toBeGreaterThan(0)
    for (const p of [page, late]) {
      await expect.poll(() => centreCell(p), {timeout: 3000}).toEqual(done.winner)
    }
    // At rest: still the same cell a moment later.
    await page.waitForTimeout(300)
    expect(await centreCell(page)).toEqual(done.winner)
    expect(await centreCell(late)).toEqual(done.winner)
    await late.close()
  })
})
