import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {expect, test} from './fixtures'
import {makeState, refState} from '../test/states'
import type {Page} from '@playwright/test'

// Reference captures (P1.5) are 1344x756, the 1920x1080 layout at 0.7.
// Boxes below were measured on those PNGs (x, y, w, h in screen px):
// drawn image rects per strip cell, the arrow's white fill, the cell outlines.
type Box = [number, number, number, number]
const TOL = 3

const IMAGES: Record<number, Record<number, Box>> = {
  0: {0: [460, 31, 78, 117], 1: [461, 176, 77, 116], 2: [412, 320, 174, 116], 3: [412, 464, 174, 116], 4: [461, 608, 77, 116]},
  90: {0: [32, 296, 109, 164], 1: [169, 295, 110, 165], 2: [307, 295, 110, 165], 3: [445, 295, 110, 165], 4: [583, 341, 110, 73], 5: [721, 341, 110, 73], 6: [859, 295, 110, 165]},
  180: {0: [461, 608, 77, 116], 1: [412, 464, 174, 116], 2: [412, 320, 174, 116], 3: [461, 176, 77, 116], 4: [412, 31, 175, 117]},
  270: {0: [857, 295, 110, 165], 1: [719, 341, 110, 74], 2: [581, 341, 110, 74], 3: [443, 295, 110, 165], 4: [305, 341, 110, 73], 5: [167, 295, 110, 165], 6: [29, 295, 110, 165]},
}

const ARROW: Record<number, Box> = {
  0: [807, 354, 72, 52],
  90: [476, 1, 50, 68],
  180: [118, 350, 73, 52],
  270: [473, 687, 49, 69],
}

const REF_FILE: Record<number, string> = {
  0: 'ref-idle-10-images.png',
  90: 'ref-rot90-idle.png',
  180: 'ref-rot180-idle.png',
  270: 'ref-rot270-idle.png',
}

// Drawn rect of each cell's image: the <img> box narrowed by object-fit.
async function drawnImages(page: Page): Promise<Record<number, Box>> {
  return page.evaluate(() => {
    const out: Record<number, [number, number, number, number]> = {}
    for (const cell of document.querySelectorAll<HTMLElement>('[data-el="ImageCell"]')) {
      const img = cell.querySelector<HTMLImageElement>('[data-el="ImageContent"]')
      if (!img) continue
      const r = img.getBoundingClientRect()
      let [w, h] = [r.width, r.height]
      if (getComputedStyle(img).objectFit === 'contain') {
        const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight)
        // The <img> is upright in screen space (views counter-rotate).
        ;[w, h] = [img.naturalWidth * k, img.naturalHeight * k]
      }
      out[Number(cell.dataset.cell)] = [r.x + (r.width - w) / 2, r.y + (r.height - h) / 2, w, h]
    }
    return out
  })
}

async function arrowBox(page: Page, name: string): Promise<Box> {
  const b = await page.locator(`[data-el="${name}"]`).boundingBox()
  if (!b) throw new Error(`no ${name}`)
  return [b.x, b.y, b.width, b.height]
}

async function ready(page: Page, cells: number) {
  await page.goto('/')
  await expect(page.locator('[data-el="ImageCell"]')).toHaveCount(cells)
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
  await page.evaluate(() => document.fonts.ready)
}

for (const rot of [0, 90, 180, 270]) {
  test.describe(`strip at ${rot}° vs ${REF_FILE[rot]}`, () => {
    test.use({viewport: {width: 1344, height: 756}, wailsState: refState(rot)})

    test('images, arrow and screenshot', async ({page}, info) => {
      await ready(page, rot % 180 ? 7 : 5)

      const got = await drawnImages(page)
      expect(Object.keys(got).sort()).toEqual(Object.keys(IMAGES[rot]).sort())
      for (const [cell, want] of Object.entries(IMAGES[rot])) {
        got[Number(cell)].forEach((v, i) => expect(Math.abs(v - want[i]), `cell ${cell} [${i}]`).toBeLessThanOrEqual(TOL))
      }

      // The reference's white fill lies inside the arrow sprite box, near its edges.
      const [x, y, w, h] = await arrowBox(page, 'ArrowRight')
      const [fx, fy, fw, fh] = ARROW[rot]
      // Sideways the 1344x756 window cuts the arrow at the top/bottom edge.
      const [top, bottom] = [Math.max(y, 0), Math.min(y + h, 756)]
      const margins = [fx - x, fy - top, x + w - (fx + fw), bottom - (fy + fh)]
      for (const m of margins) {
        expect(m, `arrow margins ${margins}`).toBeGreaterThanOrEqual(-TOL)
        expect(m, `arrow margins ${margins}`).toBeLessThanOrEqual(15)
      }
      await expect(page.locator('[data-el="ArrowLeft"]')).toHaveCount(0)

      const shot = await page.screenshot({path: info.outputPath(`strip-${rot}.png`)})
      await info.attach('port', {body: shot, contentType: 'image/png'})
      const ref = readFileSync(fileURLToPath(new URL(`../../docs/wiki/images/${REF_FILE[rot]}`, import.meta.url)))
      await info.attach('reference', {body: ref, contentType: 'image/png'})
    })
  })
}

test.describe('empty strip vs ref-idle-empty.png', () => {
  test.use({viewport: {width: 1344, height: 756}, wailsState: makeState()})

  test('cell outlines line up', async ({page}) => {
    await ready(page, 5)
    // Green outline extents measured on the reference, per cell (top, bottom inclusive).
    const tops = [22, 166, 310, 455, 599]
    const bottoms = [157, 301, 446, 590, 734]
    const boxes = await page.locator('[data-el="ImageCell"]').evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect()).map((r) => [r.x, r.y, r.width, r.height]),
    )
    boxes.forEach(([x, y, w, h], i) => {
      // The sprite's outer row is transparent: the outline starts ~1 px in.
      expect(Math.abs(y - tops[i]), `cell ${i} top`).toBeLessThanOrEqual(2)
      expect(Math.abs(y + h - 1 - bottoms[i]), `cell ${i} bottom`).toBeLessThanOrEqual(2)
      expect(Math.abs(x - 150), `cell ${i} left`).toBeLessThanOrEqual(2)
      expect(Math.abs(w - 700), `cell ${i} width`).toBeLessThanOrEqual(2)
    })
    await expect(page.locator('[data-el="ImageContent"]')).toHaveCount(0)
  })
})

test.describe('strip at 1920x1080', () => {
  test.use({viewport: {width: 1920, height: 1080}, wailsState: refState()})

  test('cells, field and arrow sit at the spec boxes', async ({page}) => {
    await ready(page, 5)
    const field = await page.locator('[data-el="CellsContainer"]').boundingBox()
    expect(field).toEqual({x: 30, y: 30, width: 1366, height: 1020})
    const ys = await page.locator('[data-el="ImageCell"]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().y))
    expect(ys).toEqual([30, 236, 442, 648, 854])
    const [x, y, w, h] = await arrowBox(page, 'ArrowRight')
    const aw = (133 * 98) / 99
    expect(x).toBeCloseTo(713 + 500 + aw * 0.25 - aw * 0.85, 1)
    expect(y).toBeCloseTo(491, 1)
    expect(w).toBeCloseTo(aw, 1)
    expect(h).toBeCloseTo(98, 1)
  })
})
