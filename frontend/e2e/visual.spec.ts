import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {expect, test} from './fixtures'
import {makeState, refState} from '../test/states'
import {pixelDiff, type Rect} from '../src/lib/pixeldiff'
import type {Page} from '@playwright/test'
import type {State} from '../src/lib/model'

// P5.2: the work window against Rulka's reference captures (P1.5).
// Only the work window is compared; the panel differs on purpose (ADR 017).
// Thresholds and results: docs/wiki/Visual-Regression.md.

// The work window at the capture size 1344x756: (20, 20, 1386, 1040) x 0.7.
const CLIP = {x: 14, y: 14, width: 970, height: 728}
// Per-pixel color threshold (pixelmatch scale) and match radius in px.
// The captures went through JPEG (Reference-Captures.md) and Unity scales
// images with its own filter: soft edges and 1 px shifts must pass.
const THRESHOLD = 0.15
const RADIUS = 1

interface Case {
  name: string
  ref: string
  state: State
  // Highest share of mismatched pixels, in percent: the measured share
  // (docs/wiki/Visual-Regression.md) plus about 0.4 points.
  limit: number
  // Rects (screen px at 1344x756) left out of the diff.
  mask?: Rect[]
}

// The strip of a capture: `cells` from strip cell 0, at `offset` (ref px).
function at(st: State, offset: number, cells: number[]): State {
  st.strip.offset = offset
  st.strip.cells = cells.map((item) => ({item, open: false}))
  return st
}

function fill(mode: number): State {
  const st = refState(0)
  st.config.imageParameters.imageFill = mode
  return st
}

// Cell orders are read off the captures. Offsets (ref px) were fitted:
// the cell outlines give a first guess (cell 1 starts 38 px higher at 0°,
// 98 px further left at 90°; 0.7 screen px per ref px), then a sweep in
// 0.5 steps kept the one with the lowest diff. The arrow's swing phase in
// a mid-spin capture is not reproducible, so its swing area is masked.
const CASES: Case[] = [
  {name: 'idle empty', ref: 'ref-idle-empty.png', state: makeState(), limit: 0.3},
  {name: 'idle 10 images', ref: 'ref-idle-10-images.png', state: refState(0), limit: 0.9},
  {name: 'fill native', ref: 'ref-fill-native.png', state: fill(0), limit: 0.9},
  {name: 'fill full', ref: 'ref-fill-full.png', state: fill(2), limit: 1.5},
  {name: 'rotation 90 idle', ref: 'ref-rot90-idle.png', state: refState(90), limit: 1.4},
  {name: 'rotation 180 idle', ref: 'ref-rot180-idle.png', state: refState(180), limit: 1.0},
  {name: 'rotation 270 idle', ref: 'ref-rot270-idle.png', state: refState(270), limit: 1.1},
  {
    name: 'spin mid 0',
    ref: 'ref-spin-mid.png',
    state: at(refState(0), 55.5, [8, 9, 10, 6, 5, 2]),
    limit: 1.0,
    mask: [[780, 310, 130, 140]],
  },
  {
    name: 'spin mid 90',
    ref: 'ref-rot90-spin-mid.png',
    state: at(refState(90), 140, [1, 5, 2, 4, 9, 10, 8, 6]),
    limit: 1.0,
    mask: [[430, 0, 140, 110]],
  },
  // At rest on the winner: Rulka shows no extra highlight, so the strip
  // alone is the state. Rulka stopped 1-4 ref px off the exact centre that
  // the port's snap gives (0 at 0°, 1.5 at 90°); the fitted offsets keep
  // that residue out of the look comparison.
  {name: 'winner 0', ref: 'ref-spin-winner.png', state: at(refState(0), -1, [2, 10, 7, 4, 3, 0]), limit: 1.2},
  {name: 'winner 90', ref: 'ref-rot90-winner.png', state: at(refState(90), 4, [5, 2, 4, 6, 8, 1, 10, 0]), limit: 0.8},
]

const fixture = (id: number) =>
  readFileSync(fileURLToPath(new URL(`../test/ref-images/img${String(id).padStart(2, '0')}.png`, import.meta.url)))

const reference = (file: string) => readFileSync(fileURLToPath(new URL(`../../docs/wiki/images/${file}`, import.meta.url)))

// Decodes both PNGs in the page, crops the reference to CLIP and diffs them.
// Returns the counts and the diff picture as base64 PNG.
async function compare(page: Page, port: Buffer, ref: Buffer, mask: Rect[]) {
  return page.evaluate(
    async ({port, ref, clip, src, opts}) => {
      const diffFn = new Function(`return (${src})`)() as typeof pixelDiff
      const pixels = async (b64: string, sx: number, sy: number) => {
        const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob()
        const bmp = await createImageBitmap(blob, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})
        const c = new OffscreenCanvas(clip.width, clip.height)
        const g = c.getContext('2d', {colorSpace: 'srgb'})!
        g.drawImage(bmp, -sx, -sy)
        return g.getImageData(0, 0, clip.width, clip.height).data
      }
      const a = await pixels(port, 0, 0)
      const b = await pixels(ref, clip.x, clip.y)
      const r = diffFn(a, b, clip.width, clip.height, opts)
      const c = new OffscreenCanvas(clip.width, clip.height)
      c.getContext('2d')!.putImageData(new ImageData(r.diff, clip.width, clip.height), 0, 0)
      const png = await c.convertToBlob({type: 'image/png'})
      const bytes = new Uint8Array(await png.arrayBuffer())
      let s = ''
      for (let k = 0; k < bytes.length; k += 0x8000) s += String.fromCharCode(...bytes.subarray(k, k + 0x8000))
      return {mismatched: r.mismatched, total: r.total, diff: btoa(s)}
    },
    {
      port: port.toString('base64'),
      ref: ref.toString('base64'),
      clip: CLIP,
      src: pixelDiff.toString(),
      // Masks are in screen px; the diff works in the cropped frame.
      opts: {threshold: THRESHOLD, radius: RADIUS, mask: mask.map(([x, y, w, h]) => [x - CLIP.x, y - CLIP.y, w, h] as Rect)},
    },
  )
}

// Opens the app on the real test images and shoots the work window.
async function shoot(page: Page, st: State): Promise<Buffer> {
  // Byte-identical to the images Rulka showed (scripts/re/ref-images.py).
  await page.route('**/img/*', (route) => {
    const id = Number(new URL(route.request().url()).pathname.split('/').pop())
    return route.fulfill({contentType: 'image/png', body: fixture(id)})
  })
  await page.goto('/')
  await expect(page.locator('[data-el="WorkWindow"]')).toBeVisible()
  await expect(page.locator('[data-el="ImageContent"]')).toHaveCount(st.strip.cells.filter((x) => x.item).length)
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
  await page.evaluate(() => document.fonts.ready)
  return page.screenshot({clip: CLIP, animations: 'disabled'})
}

for (const c of CASES) {
  test.describe(`visual: ${c.name} vs ${c.ref}`, () => {
    test.use({viewport: {width: 1344, height: 756}, wailsState: c.state})

    test(`work window within ${c.limit}%`, async ({page}, info) => {
      const port = await shoot(page, c.state)
      const ref = reference(c.ref)
      const r = await compare(page, port, ref, c.mask ?? [])
      const pct = (100 * r.mismatched) / r.total
      info.annotations.push({type: 'diff', description: `${c.name}: ${pct.toFixed(3)}% (${r.mismatched}/${r.total})`})
      console.log(`visual ${c.name}: ${pct.toFixed(3)}%`)
      // On failure (or with VISUAL_DUMP=1): the three pictures, also as
      // files in the test's output dir.
      if (pct > c.limit || process.env.VISUAL_DUMP) {
        const shots: [string, Buffer][] = [['port', port], ['reference', ref], ['diff', Buffer.from(r.diff, 'base64')]]
        for (const [name, body] of shots) {
          writeFileSync(info.outputPath(`${name}.png`), body)
          await info.attach(name, {body, contentType: 'image/png'})
        }
      }
      expect(pct, `${c.name}: mismatched ${r.mismatched} of ${r.total} px`).toBeLessThanOrEqual(c.limit)
    })
  })
}

// The limits must still catch a real change: one wrong picture in a cell.
test.describe('visual: a wrong image fails', () => {
  // Cell 2 shows 03 (landscape, like 01) instead of 01.
  const st = at(refState(0), 0, [4, 2, 3, 5, 8, 0])
  test.use({viewport: {width: 1344, height: 756}, wailsState: st})

  test('idle 10 images with 03 for 01 is over the limit', async ({page}) => {
    const port = await shoot(page, st)
    const r = await compare(page, port, reference('ref-idle-10-images.png'), [])
    const pct = (100 * r.mismatched) / r.total
    console.log(`visual wrong image: ${pct.toFixed(3)}%`)
    expect(pct).toBeGreaterThan(CASES[1].limit * 2)
  })
})
