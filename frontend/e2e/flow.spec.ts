import {expect, test, type APIRequestContext, type Page} from '@playwright/test'
import {APP_PORT, BRIDGE_PORT} from './ports'
import {installWailsBridge} from './wails-bridge'

// The whole flow (P5.1) on real Go: the app window from Vite talks to a
// fresh app session of the e2eserver bridge (wails-bridge.ts): the
// roulette service, the bindings package and the overlay server, with a
// temp folder of ten PNGs. Only the Wails IPC (HTTP + SSE here), the
// folder picker (answers that folder) and the asset server (the same
// image handler, proxied) stand in. The OBS page comes from the
// session's overlay server once the OBS page's Save turns it on.
const bridge = `http://127.0.0.1:${BRIDGE_PORT}`

interface Session {
  id: string
  folder: string
  overlayPort: number
}

interface GoState {
  items: {id: number; name: string}[]
  lastFolder: string
  spinning: boolean
  spin: {plan: {duration: number}} | null
  winner: {cell: number; item: number} | null
}

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)

// Roulette.State of the session, from the test side.
async function goState(req: APIRequestContext, s: Session): Promise<GoState> {
  const res = await req.post(`${bridge}/s/${s.id}/call/Roulette/State`, {data: '[]'})
  return (await res.json()).result
}

// Every cell on the strip: index, entry ID, whether it shows an image.
function strip(page: Page): Promise<[number, number, boolean][]> {
  return page.locator('[data-el="ImageCell"]').evaluateAll((els) => els
    .map((e) => [Number((e as HTMLElement).dataset.cell), Number((e as HTMLElement).dataset.item),
      !!e.querySelector('[data-el="ImageContent"]')] as [number, number, boolean])
    .sort((a, b) => a[0] - b[0]))
}

// The cell on the centre line of CellsContainer (the arrow line).
function centreCell(page: Page): Promise<{cell: number; item: number} | null> {
  return page.evaluate(() => {
    const field = document.querySelector('[data-el="CellsContainer"]')!.getBoundingClientRect()
    const y = field.top + field.height / 2
    for (const e of document.querySelectorAll<HTMLElement>('[data-el="ImageCell"]')) {
      const r = e.getBoundingClientRect()
      if (r.top <= y && y < r.bottom) return {cell: Number(e.dataset.cell), item: Number(e.dataset.item)}
    }
    return null
  })
}

// Every <img> of the strip decoded with real pixels.
function imagesDecoded(page: Page): Promise<boolean> {
  return page.locator('[data-el="ImageContent"]').evaluateAll((els) =>
    els.length > 0 && els.every((e) => (e as HTMLImageElement).complete && (e as HTMLImageElement).naturalWidth > 0))
}

async function imageNames(page: Page): Promise<string[]> {
  await el(page, 'NavImages').click()
  await expect(el(page, 'ImagesPage')).toBeVisible()
  return page.locator('[data-el="ImageName"]').allTextContents()
}

let session: Session

test.beforeEach(async ({request}) => {
  const res = await request.post(`${bridge}/session`)
  expect(res.ok()).toBe(true)
  session = await res.json()
})

test.afterEach(async ({request}) => {
  await request.delete(`${bridge}/session/${session.id}`)
})

test.use({viewport: {width: 1920, height: 1080}})

test('load folder, spin, delete winner: the OBS page stays in sync', async ({page, browser, request}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(installWailsBridge, {session: `${bridge}/s/${session.id}`})
  // The window's /img/{id} is Go's image handler, as through the Wails asset server.
  await page.route(`http://localhost:${APP_PORT}/img/*`, async (route) => {
    const id = new URL(route.request().url()).pathname.split('/').pop()
    await route.fulfill({response: await route.fetch({url: `${bridge}/s/${session.id}/img/${id}`})})
  })
  await page.goto(`http://localhost:${APP_PORT}/`)
  await expect(el(page, 'HomePage')).toBeVisible()
  await expect(el(page, 'ImageCell').first()).toBeVisible()

  // 1. Load the folder on the Images page: Go reads the ten PNGs.
  await el(page, 'NavImages').click()
  await el(page, 'ImagesLoadFolder').click()
  await expect(el(page, 'ImagesCount')).toHaveText('10')
  const loaded = await goState(request, session)
  expect(loaded.items).toHaveLength(10)
  expect(loaded.lastFolder).toBe(session.folder)
  await expect(page.locator('[data-el="ImageName"]')).toHaveText(loaded.items.map((x) => x.name))
  await expect.poll(() => imagesDecoded(page)).toBe(true)

  // 2. Turn the OBS page on: Enabled, the port, Save.
  await el(page, 'NavObs').click()
  await el(page, 'ObsEnabled').locator('input').click()
  await el(page, 'port').locator('input').fill(String(session.overlayPort))
  await el(page, 'SaveChanges').click()
  await expect(el(page, 'ObsStatus')).toHaveAttribute('data-state', 'running')
  const url = `http://127.0.0.1:${session.overlayPort}/`
  await expect(el(page, 'ObsUrl')).toHaveText(url)

  // 3. The OBS page from the real server shows the same strip.
  const obs = await browser.newPage({viewport: {width: 1386, height: 1040}})
  obs.on('pageerror', (e) => errors.push(`obs: ${e.message}`))
  await obs.goto(`${url}?sound=0`)
  await expect.poll(() => imagesDecoded(obs)).toBe(true)
  const rest = await strip(page)
  expect(rest.some(([, item]) => item > 0)).toBe(true)
  await expect.poll(() => strip(obs)).toEqual(rest)

  // 4. Roll from Home; both stop on Go's winner.
  await el(page, 'NavHome').click()
  await el(page, 'Roll').click()
  await expect.poll(async () => (await goState(request, session)).spinning).toBe(true)
  const started = await goState(request, session)
  const ms = started.spin!.plan.duration * 1000
  await expect.poll(async () => {
    const st = await goState(request, session)
    return st.winner !== null && !st.spinning
  }, {timeout: ms + 10_000}).toBe(true)
  const done = await goState(request, session)
  expect(done.winner!.item).toBeGreaterThan(0)
  await expect.poll(() => centreCell(page), {timeout: 5000}).toEqual(done.winner)
  await expect.poll(() => centreCell(obs), {timeout: 5000}).toEqual(done.winner)
  const spun = await strip(page)
  await expect.poll(() => strip(obs)).toEqual(spun)
  const winnerName = done.items.find((x) => x.id === done.winner!.item)!.name

  // 5. Delete the winner: the list shrinks, its cell empties on both.
  await expect(el(page, 'DeleteWinner')).toBeEnabled()
  await el(page, 'DeleteWinner').click()
  await expect.poll(async () => (await goState(request, session)).items.length).toBe(9)
  const after = await goState(request, session)
  expect(after.items.map((x) => x.name)).not.toContain(winnerName)
  const emptied = spun.map(([c, item, img]) => c === done.winner!.cell ? [c, 0, false] : [c, item, img])
  await expect.poll(() => strip(page)).toEqual(emptied)
  await expect.poll(() => strip(obs)).toEqual(emptied)
  await expect.poll(() => centreCell(obs)).toEqual({cell: done.winner!.cell, item: 0})
  expect(await imageNames(page)).toEqual(after.items.map((x) => x.name))
  await expect(el(page, 'ImagesCount')).toHaveText('9')

  // 6. The Switch style (ADR 026): OBS follows the preview; Save keeps it,
  // and the cells keep their images.
  await el(page, 'NavStyle').click()
  await el(page, 'Style/switch').click()
  for (const p of [page, obs]) {
    await expect(el(p, 'SwitchFrame')).toBeVisible()
    await expect(el(p, 'Pointer')).toBeVisible()
    await expect(el(p, 'ArrowRight')).toHaveCount(0)
  }
  await el(page, 'SaveChanges').click()
  await expect(el(page, 'SaveChanges')).toBeDisabled()
  await el(page, 'NavHome').click()
  await expect(el(page, 'SwitchFrame')).toBeVisible()
  await expect(el(obs, 'SwitchFrame')).toBeVisible()
  expect(await strip(page)).toEqual(emptied)
  expect(await strip(obs)).toEqual(emptied)

  await obs.close()
  expect(errors).toEqual([])
})
