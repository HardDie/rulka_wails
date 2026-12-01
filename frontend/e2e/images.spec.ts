import {expect, test} from './fixtures'
import {makeState} from '../test/states'
import type {Locator, Page} from '@playwright/test'

// Images page (ADR 017 §6, P6.4) on the Wails mock: the list inside the
// panel, native scroll, rows of number, thumbnail, name and "Remove".
// It replaced the old tab 1 list over the work window (ADR 011, superseded).
const SHOT = process.env.IMAGES_SHOT

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
const rows = (page: Page) => el(page, 'ImageRow')
const texts = (page: Page, name: string) => el(page, name).allTextContents()
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls as unknown[][])
const callNames = async (page: Page) => (await calls(page)).map((c) => c[0])
const loaded = (img: Locator) => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)

async function openImages(page: Page) {
  await page.goto('/')
  await el(page, 'NavImages').click()
  await expect(el(page, 'ImagesPage')).toBeVisible()
}

async function box(l: Locator) {
  const b = await l.boundingBox()
  if (!b) throw new Error('no box')
  return b
}

// Many entries of the reference images, for the long list.
const many = (n: number) => makeState({images: n}).items

test.describe('images page at 1920x1080', () => {
  test.use({viewport: {width: 1920, height: 1080}})

  test('empty: one line of text, Clear disabled', async ({page}) => {
    await openImages(page)
    await expect(el(page, 'ImagesEmpty')).toHaveText('Картинки не загружены')
    await expect(rows(page)).toHaveCount(0)
    await expect(el(page, 'ImagesClear')).toBeDisabled()
    await expect(el(page, 'ImagesCount')).toHaveText('0')
  })

  test('load folder: rows with number, name, thumbnail', async ({page}) => {
    await openImages(page)
    await el(page, 'ImagesLoadFolder').click()
    await expect(rows(page)).toHaveCount(10)
    expect(await texts(page, 'ImageNumber')).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])
    expect(await texts(page, 'ImageName')).toEqual(Array.from({length: 10}, (_, i) => `img${String(i + 1).padStart(2, '0')}`))
    await expect(el(page, 'ImagesCount')).toHaveText('10')
    const thumb = el(page, 'ImageThumb').first()
    await expect(thumb).toHaveAttribute('src', '/img/1')
    // Lazy thumbnails of the open page do load (P3.4 saw hidden ones hang).
    await expect.poll(() => loaded(thumb)).toBe(true)
    const b = await box(thumb)
    expect([b.width, b.height].map(Math.round)).toEqual([112, 63])
    expect(await thumb.evaluate((i) => getComputedStyle(i).objectFit)).toBe('contain')
    await expect(el(page, 'ImagesEmpty')).toHaveCount(0)
    expect(await callNames(page)).toContain('OpenFolder')
  })

  test('load image: one row', async ({page}) => {
    await openImages(page)
    await el(page, 'ImagesLoadImage').click()
    await expect(rows(page)).toHaveCount(1)
    expect(await callNames(page)).toContain('OpenFile')
  })

  test('remove: the row goes, numbering follows', async ({page}) => {
    await openImages(page)
    await el(page, 'ImagesLoadFolder').click()
    await expect(rows(page)).toHaveCount(10)
    await el(page, 'ImageRemove').nth(2).click()
    await expect(rows(page)).toHaveCount(9)
    expect(await texts(page, 'ImageName')).toEqual(['img01', 'img02', 'img04', 'img05', 'img06', 'img07', 'img08', 'img09', 'img10'])
    expect(await texts(page, 'ImageNumber')).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9'])
    expect((await calls(page)).find((c) => c[0] === 'Remove')).toEqual(['Remove', 2])
  })

  test('clear: empty state text', async ({page}) => {
    await openImages(page)
    await el(page, 'ImagesLoadFolder').click()
    await expect(rows(page)).toHaveCount(10)
    await el(page, 'ImagesClear').click()
    await expect(rows(page)).toHaveCount(0)
    await expect(el(page, 'ImagesEmpty')).toBeVisible()
    expect(await callNames(page)).toContain('Clear')
  })

  test('picker cancel empties the list (UC-06)', async ({page}) => {
    await openImages(page)
    await el(page, 'ImagesLoadFolder').click()
    await expect(rows(page)).toHaveCount(10)
    await page.evaluate(() => ((window as any).__wailsPickerCancel = true))
    await el(page, 'ImagesLoadFolder').click()
    await expect(rows(page)).toHaveCount(0)
    await expect(el(page, 'ImagesEmpty')).toBeVisible()
    await el(page, 'NavHome').click()
    await expect(el(page, 'ImageCount')).toHaveText('0')
  })

  test('the work window is not covered while Images is open', async ({page}) => {
    await openImages(page)
    await el(page, 'ImagesLoadFolder').click()
    await expect(rows(page)).toHaveCount(10)
    const panel = await box(el(page, 'Panel'))
    const work = await box(el(page, 'WorkWindow'))
    expect([work.x, work.y, work.width, work.height]).toEqual([20, 20, 1386, 1040])
    // The centre of the work window is the work window, not a list.
    const hit = await page.evaluate(() => {
      const e = document.elementFromPoint(700, 540)
      return !!e?.closest('[data-el="WorkWindow"]') && !e?.closest('[data-el="ImagesPage"]')
    })
    expect(hit).toBe(true)
    for (const name of ['ImagesPage', 'ImageList']) {
      const b = await box(el(page, name))
      expect(b.x, name).toBeGreaterThanOrEqual(panel.x)
      expect(b.x + b.width, name).toBeLessThanOrEqual(panel.x + panel.width)
      expect(b.y + b.height, name).toBeLessThanOrEqual(panel.y + panel.height)
    }
    for (const gone of ['Viewer', 'ContentViewerWindow', 'Windows']) await expect(el(page, gone)).toHaveCount(0)
  })

  test.describe('long list', () => {
    // A bare array would read as Playwright's [value, options] pair.
    test.use({wailsFolder: [many(300), {scope: 'test'}]})

    test('scrolls inside the panel, top-aligned; buttons stay', async ({page}) => {
      await openImages(page)
      await el(page, 'ImagesLoadFolder').click()
      await expect(rows(page)).toHaveCount(300)
      const list = el(page, 'ImageList')
      const panel = await box(el(page, 'Panel'))
      const lb = await box(list)
      expect(lb.y + lb.height).toBeLessThanOrEqual(panel.y + panel.height)
      expect(await list.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true)
      // Top-aligned: row 1 at the list's top.
      expect((await box(rows(page).first())).y - lb.y).toBeLessThan(4)
      const buttonY = (await box(el(page, 'ImagesClear'))).y
      await list.hover()
      await page.mouse.wheel(0, 100000)
      await expect.poll(() => list.evaluate((e) => Math.ceil(e.scrollTop + e.clientHeight) >= e.scrollHeight)).toBe(true)
      // The page itself did not move: only the list scrolled.
      expect((await box(el(page, 'ImagesClear'))).y).toBe(buttonY)
      expect(await el(page, 'PanelPage').evaluate((e) => e.scrollTop)).toBe(0)
      const last = rows(page).last()
      await expect(last.locator('[data-el="ImageNumber"]')).toHaveText('300')
      await expect(last).toBeInViewport()
      await expect.poll(() => loaded(last.locator('[data-el="ImageThumb"]'))).toBe(true)
    })
  })

  test('Home buttons load into the same list', async ({page}) => {
    await page.goto('/')
    await el(page, 'LoadFolder').click()
    await el(page, 'NavImages').click()
    await expect(rows(page)).toHaveCount(10)
    await el(page, 'NavHome').click()
    await el(page, 'LoadImage').click()
    await el(page, 'NavImages').click()
    await expect(rows(page)).toHaveCount(1)
  })

  test('screenshot with 10 images', async ({page}) => {
    test.skip(!SHOT, 'set IMAGES_SHOT to a PNG path')
    await openImages(page)
    await el(page, 'ImagesLoadFolder').click()
    await expect(rows(page)).toHaveCount(10)
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({path: SHOT!})
  })
})
