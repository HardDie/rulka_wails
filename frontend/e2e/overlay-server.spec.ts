import {expect, test, type Frame, type FrameLocator, type Page} from '@playwright/test'
import {APP_PORT, CONTROL_PORT, OVERLAY_PORT} from './ports'
import {installWailsMock} from './wails-mock'
import {makeState} from '../test/states'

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
function centreCell(page: Page | Frame): Promise<{cell: number; item: number} | null> {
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

async function box(page: Page | FrameLocator, name: string) {
  const b = await page.locator(`[data-el="${name}"]`).first().boundingBox()
  if (!b) throw new Error(`no box: ${name}`)
  return b
}

// The work window boxes of the app at 1920x1080 (screen.spec.ts).
const APP_BOXES: [string, number, number, number, number][] = [
  ['WorkWindow', 20, 20, 1386, 1040],
  ['View', 20, 20, 1386, 1040],
  ['RouletterBackground', 30, 30, 1366, 1020],
  ['Border', 20, 20, 1386, 1040],
  ['CellsContainer', 30, 30, 1366, 1020],
]
const APP_WORK = {x: 20, y: 20}

// Each app box moved to the overlay window's corner (x0, y0) and scaled by s.
async function expectBoxes(page: Page | FrameLocator, x0: number, y0: number, s: number) {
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
    await expect(page).toHaveTitle('Rulka (OBS)')
    // No panel, nav or Save button; view only.
    for (const name of ['Panel', 'PanelNav', 'SaveBar', 'CellHit']) {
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

  test('a narrower source: fitted and centred, with bars', async ({page}) => {
    await page.setViewportSize({width: 1080, height: 1920})
    await ready(page, '/?scale=abc')
    const s = 1080 / 1386
    await expectBoxes(page, 0, (1920 - 1040 * s) / 2, s)
  })

  test('16:9 and 4:3 sources: the frame fills them, the cells keep size and centre', async ({page}, info) => {
    for (const [w, h] of [[1920, 1080], [1440, 1080]]) {
      await page.setViewportSize({width: w, height: h})
      await ready(page)
      const s = h / 1040
      for (const name of ['WorkWindow', 'View', 'Border']) {
        const b = await box(page, name)
        ;[b.x, b.y, b.width - w, b.height - h].forEach((v) => expect(Math.abs(v), `${w}x${h} ${name}`).toBeLessThanOrEqual(1))
      }
      const cell = await box(page, 'ImageCell')
      expect(Math.abs(cell.width - 1000 * s)).toBeLessThanOrEqual(1)
      expect(Math.abs(cell.x + cell.width / 2 - w / 2)).toBeLessThanOrEqual(1)
      const shot = await page.screenshot({path: info.outputPath(`overlay-${w}x${h}.png`)})
      await info.attach(`overlay ${w}x${h}`, {body: shot, contentType: 'image/png'})
    }
  })

  test('sideways at 16:9: cells reach both ends, the centre is the 4:3 one, a spin stops on the Go winner', async ({page, browser}, info) => {
    // Cells left to right: index, entry and box.
    const row = (p: Page) => p.locator('[data-el="ImageCell"]').evaluateAll((els) => els.map((e) => {
      const r = e.getBoundingClientRect()
      return {cell: Number((e as HTMLElement).dataset.cell), item: Number((e as HTMLElement).dataset.item), l: r.left, r: r.right}
    }).sort((a, b) => a.l - b.l))
    const centre = async (p: Page, w: number) => {
      const c = (await row(p)).find((x) => x.l <= w / 2 && w / 2 < x.r)
      return c && {cell: c.cell, item: c.item}
    }
    // Default gap 10 and field inset 10, at this scale.
    const reaches = async () => {
      const cells = await row(page)
      expect(cells[0].l).toBeLessThanOrEqual(25)
      expect(cells.at(-1)!.r).toBeGreaterThanOrEqual(1920 - 25)
      for (const c of cells) expect(c.item, `cell ${c.cell}`).toBeGreaterThan(0)
    }
    expect((await page.request.post(`${control}/rotate?deg=90`)).ok()).toBe(true)
    const narrow = await browser.newPage({viewport: {width: 1386, height: 1040}})
    try {
      await page.setViewportSize({width: 1920, height: 1080})
      await ready(page, '/?sound=0')
      await ready(narrow, `http://127.0.0.1:${OVERLAY_PORT}/?sound=0`)
      await reaches()
      expect(await centre(page, 1920)).toEqual(await centre(narrow, 1386))
      const shot = await page.screenshot({path: info.outputPath('overlay-sideways-1920x1080.png')})
      await info.attach('overlay sideways 1920x1080', {body: shot, contentType: 'image/png'})

      const ms = (await spin(page)).spin!.plan.duration * 1000
      await expect.poll(async () => (await goState(page)).spinning, {timeout: ms + 5000}).toBe(false)
      const done = await goState(page)
      await expect.poll(() => centre(page, 1920), {timeout: 3000}).toEqual(done.winner)
      await expect.poll(() => centre(narrow, 1386), {timeout: 3000}).toEqual(done.winner)
      await reaches()
    } finally {
      await narrow.close()
      await page.request.post(`${control}/rotate?deg=0`)
    }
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

// The in-app preview (P4.6): the app window from Vite with the Wails mock,
// its overlay status pointing at the real Go server. The iframe loads the
// page from 127.0.0.1 like the built app does from wails://wails.
test.describe('in-app preview of the Go server page', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  async function openPreview(page: Page) {
    await page.addInitScript((port) => {
      localStorage.setItem('wails-mock:overlay', JSON.stringify({enabled: true, port}))
    }, OVERLAY_PORT)
    await page.addInitScript(installWailsMock, {state: makeState(), folder: [], overlayBusy: []})
    await page.goto(`http://localhost:${APP_PORT}/`)
    await page.locator('[data-el="NavObs"]').click()
    await expect(page.locator('[data-el="ObsStatus"]')).toHaveAttribute('data-state', 'running')
    const frame = page.frameLocator('[data-el="ObsPreviewFrame"]')
    await expect(frame.locator('[data-el="ImageCell"] [data-el="ImageContent"]').first()).toBeVisible()
    return frame
  }

  test('shows the strip from the Go server, muted, fitted as in OBS', async ({page}, info) => {
    const frame = await openPreview(page)
    await expect(page.locator('[data-el="ObsPreviewFrame"]')).toHaveAttribute(
      'src',
      `http://127.0.0.1:${OVERLAY_PORT}/?sound=0`,
    )
    // The pane spans the Preview card (OBS page, ADR 017 §11.3) inside the panel.
    await page.locator('[data-el="ObsPreview"]').scrollIntoViewIfNeeded()
    const pane = await box(page, 'ObsPreview')
    const card = await box(page, 'ObsPreviewCard')
    expect(pane.x).toBeGreaterThan(1420)
    // Card: a 14 px Rulka ring and 4 px padding on each side (ADR 020).
    expect(Math.abs(card.width - 2 * 18 - pane.width)).toBeLessThanOrEqual(1)
    // 16:9 by default (ADR 025): the page fills the pane as it fills OBS.
    const filled = async (aspect: number) => {
      const p = await box(page, 'ObsPreview')
      const work = await box(frame, 'WorkWindow')
      expect(Math.abs(p.height - p.width / aspect)).toBeLessThanOrEqual(1)
      ;[work.x - p.x, work.y - p.y, work.width - p.width, work.height - p.height]
        .forEach((v) => expect(Math.abs(v)).toBeLessThanOrEqual(1))
    }
    await filled(16 / 9)
    // The preview is view only and plays nothing.
    for (const name of ['CellHit', 'Panel']) await expect(frame.locator(`[data-el="${name}"]`)).toHaveCount(0)
    const shot = await page.screenshot({path: info.outputPath('preview.png')})
    await info.attach('in-app preview', {body: shot, contentType: 'image/png'})
    await page.locator('[data-el="ObsShape/4:3"] input').check()
    await expect(async () => filled(4 / 3)).toPass({timeout: 3000})
  })

  test('a spin: preview and OBS page stop on the Go winner', async ({page, browser}) => {
    await openPreview(page)
    const obs = await browser.newPage({viewport: {width: 1386, height: 1040}})
    await ready(obs, `http://127.0.0.1:${OVERLAY_PORT}/?sound=0`)
    const preview = page.frame({url: new RegExp(`127\\.0\\.0\\.1:${OVERLAY_PORT}`)})!
    expect(preview).not.toBeNull()
    const started = await spin(page)
    const ms = started.spin!.plan.duration * 1000
    await expect.poll(async () => {
      const st = await goState(page)
      return st.winner !== null && !st.spinning
    }, {timeout: ms + 5000}).toBe(true)
    const done = await goState(page)
    await expect.poll(() => centreCell(preview), {timeout: 3000}).toEqual(done.winner)
    await expect.poll(() => centreCell(obs), {timeout: 3000}).toEqual(done.winner)
    await obs.close()
  })
})
