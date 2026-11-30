import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {expect, test} from './fixtures'
import {makeState, refState} from '../test/states'
import type {Locator, Page} from '@playwright/test'

type Box = [number, number, number, number]
const TOL = 3

// Measured on ref-list-tab.png (1344x756 = the layout at 0.7), screen px.
// Ten images; Rulka shows the list centred, so row 2 is at the top.
// Row outlines of rows 2..9.
const ROW_TOPS = [30, 117, 205, 292, 380, 467, 555, 642]
const [ROW_X, ROW_W, ROW_H] = [128, 714, 84]
// Drawn thumbnails of rows 2 (300x450) and 3 (600x400); remove button of row 2.
const THUMBS: Record<number, Box> = {1: [670, 39, 44, 65], 2: [644, 127, 97, 65]}
const REMOVE_ROW2: Box = [804, 59, 29, 27]
// Viewer scrollbar handle (light green), StoreWindow scrollbar (olive).
const HANDLE_Y = [90, 666]
const STORE_BAR: Box = [1265, 155, 15, 528]

const near = (got: number[], want: number[], what: string) =>
  want.forEach((v, i) => expect(Math.abs(got[i] - v), `${what} [${i}] got ${got}`).toBeLessThanOrEqual(TOL))

async function box(l: Locator): Promise<Box> {
  const b = await l.boundingBox()
  if (!b) throw new Error('no box')
  return [b.x, b.y, b.width, b.height]
}

// Drawn rect of an object-fit: contain image.
async function drawn(l: Locator): Promise<Box> {
  return l.evaluate((img: HTMLImageElement) => {
    const r = img.getBoundingClientRect()
    const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight)
    const [w, h] = [img.naturalWidth * k, img.naturalHeight * k]
    return [r.x + (r.width - w) / 2, r.y + (r.height - h) / 2, w, h] as Box
  })
}

async function openList(page: Page) {
  await page.goto('/')
  await page.locator('[data-el="NavImages"]').click()
  await expect(page.locator('[data-el="Viewer"]')).toBeVisible()
}

const rows = (page: Page) => page.locator('[data-el="ContentElementView"]')
const names = (page: Page) => page.locator('[data-el="ContentName"]').allTextContents()
const nums = (page: Page) => page.locator('[data-el="Numeration"]').allTextContents()
const calls = (page: Page) => page.evaluate(() => (window as any).__wailsCalls.map((c: unknown[]) => c[0]))

test.describe('image list vs ref-list-tab.png', () => {
  test.use({viewport: {width: 1344, height: 756}, wailsState: refState()})

  test('rows, thumbnails, scrollbars and screenshot', async ({page}, info) => {
    await openList(page)
    await expect(rows(page)).toHaveCount(10)
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
    await page.evaluate(() => document.fonts.ready)

    for (const [k, top] of ROW_TOPS.entries()) {
      const [x, y, w, h] = await box(rows(page).nth(k + 1))
      near([x, y, w, h], [ROW_X, top, ROW_W, ROW_H], `row ${k + 2}`)
    }
    for (const [i, want] of Object.entries(THUMBS)) {
      near(await drawn(page.locator('[data-el="Image"]').nth(Number(i))), want, `thumb ${i}`)
    }
    near(await box(page.locator('[data-el="RemoveButton"]').nth(1)), REMOVE_ROW2, 'remove')
    const [, hy, , hh] = await box(page.locator('[data-el="Scrollbar/Handle"]'))
    near([hy, hy + hh], HANDLE_Y, 'handle')
    near(await box(page.locator('[data-el="StoreScrollbar"]')), STORE_BAR, 'store scrollbar')

    const shot = await page.screenshot({path: info.outputPath('list-tab.png')})
    await info.attach('port', {body: shot, contentType: 'image/png'})
    const ref = readFileSync(fileURLToPath(new URL('../../docs/wiki/images/ref-list-tab.png', import.meta.url)))
    await info.attach('reference', {body: ref, contentType: 'image/png'})
  })

  test('dragging the handle scrolls to the first row', async ({page}) => {
    await openList(page)
    const handle = page.locator('[data-el="Scrollbar/Handle"]')
    const [x, y, w] = await box(handle)
    await page.mouse.move(x + w / 2, y + 20)
    await page.mouse.down()
    await page.mouse.move(x + w / 2, y - 200, {steps: 5})
    await page.mouse.up()
    // Row 1 now sits at the view top (35 ref px = 24.5 screen px).
    near([(await box(rows(page).first()))[1]], [24.5], 'row 1')
    near([(await box(handle))[1]], [24.5], 'handle top')
  })
})

test.describe('content panel at 1920x1080', () => {
  test.use({viewport: {width: 1920, height: 1080}, wailsState: makeState()})

  const BOXES: [string, number, number, number, number][] = [
    ['Viewer', 19.5, 20, 1386, 1040],
    ['Viewer/Border', 20, 20, 1386, 1040],
    ['EditorBlock', 44.5, 45, 1330, 990],
    ['ContentViewer/View', 39.8, 35, 1307.1, 1010],
    ['Scrollbar', 1355.5, 35, 20, 1010],
    ['ContentViewerWindow', 1435, 85, 404, 960],
    ['ContentViewerWindow/SaveButton', 1775, 153, 64, 64],
    ['ClearButton', 1775, 85, 64, 64],
    ['SaveFileButton', 1503, 85, 64, 64],
    ['FileName', 1435, 153, 336, 64],
    ['StoreWindow', 1435, 221, 404, 754],
    ['StoreScrollbar', 1809, 221, 20, 754],
  ]

  test('spec boxes', async ({page}) => {
    await openList(page)
    for (const [name, ...want] of BOXES) {
      const win = '[data-el="ContentViewerWindow"]'
      const got = await box(page.locator(`${win}[data-el="${name}"], ${win} [data-el="${name}"]`))
      want.forEach((v, i) => expect(Math.abs(got[i] - v), `${name} [${i}] got ${got}`).toBeLessThanOrEqual(1))
    }
  })

  test('load a folder, remove an item, clear', async ({page}) => {
    await openList(page)
    await expect(rows(page)).toHaveCount(0)

    await page.locator('[data-el="ContentViewerWindow"] [data-el="SaveFileButton"]').click()
    await expect(rows(page)).toHaveCount(10)
    expect(await nums(page)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])
    await expect(page.locator('[data-el="Image"]').first()).toHaveAttribute('src', '/img/1')

    await page.locator('[data-el="RemoveButton"]').nth(2).click()
    await expect(rows(page)).toHaveCount(9)
    expect(await names(page)).toEqual(['img01', 'img02', 'img04', 'img05', 'img06', 'img07', 'img08', 'img09', 'img10'])
    expect(await nums(page)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9'])

    await page.locator('[data-el="ContentViewerWindow"] [data-el="ClearButton"]').click()
    await expect(rows(page)).toHaveCount(0)
    expect(await calls(page)).toEqual(expect.arrayContaining(['OpenFolder', 'Remove', 'Clear']))
    const remove = await page.evaluate(() => (window as any).__wailsCalls.find((c: unknown[]) => c[0] === 'Remove'))
    expect(remove).toEqual(['Remove', 2])
  })

  test('the list covers the roulette only on the Images page', async ({page}) => {
    await page.goto('/')
    await expect(page.locator('[data-el="Viewer"]')).toBeHidden()
    await page.locator('[data-el="NavImages"]').click()
    const hit = await page.evaluate(() => document.elementFromPoint(700, 540)?.closest('[data-el="Viewer"]') !== null)
    expect(hit).toBe(true)
    await page.locator('[data-el="NavHome"]').click()
    await expect(page.locator('[data-el="Viewer"]')).toHaveCount(0)
  })

  test('main window buttons load a file or a folder', async ({page}) => {
    await page.goto('/')
    const main = page.locator('[data-el="MainWindow"]')
    near(await box(main.locator('[data-el="OpenFileButton"]')), [1435, 85, 64, 64], 'open file')
    near(await box(main.locator('[data-el="OpenFolderButton"]')), [1503, 85, 64, 64], 'open folder')

    await main.locator('[data-el="OpenFolderButton"]').click()
    await page.locator('[data-el="NavImages"]').click()
    await expect(rows(page)).toHaveCount(10)

    await page.locator('[data-el="NavHome"]').click()
    await main.locator('[data-el="OpenFileButton"]').click()
    await page.locator('[data-el="NavImages"]').click()
    await expect(rows(page)).toHaveCount(1)
    expect(await calls(page)).toEqual(expect.arrayContaining(['OpenFolder', 'OpenFile']))
  })
})
