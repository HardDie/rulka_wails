import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {expect, test} from './fixtures'
import {spinState} from '../test/states'
import {cellY, offset, type Plan} from '../src/lib/spin'
import type {Page} from '@playwright/test'

// A spin plan served by the Wails mock, driven by Playwright's fake clock.
// No spin video was captured (P1.5); the stills are the reference.
const T0 = Date.UTC(2026, 10, 29, 12, 0, 0)
const MID = 4 // seconds into the plan: Rolling at full speed
// Field centre on screen at 1344x756 (WorkWindow centre at 0.7 scale).
const CENTRE = {x: (30 + 683) * 0.7, y: (30 + 510) * 0.7}

const REF: Record<number, [string, string]> = {
  0: ['ref-spin-mid.png', 'ref-spin-winner.png'],
  90: ['ref-rot90-spin-mid.png', 'ref-rot90-winner.png'],
}

// Cell index and its screen centre along the strip (y at 0°, x at 90°).
async function cellCentres(page: Page, rot: number): Promise<[number, number][]> {
  return page.locator('[data-el="ImageCell"]').evaluateAll(
    (els, side) =>
      els.map((e) => {
        const r = e.getBoundingClientRect()
        return [Number((e as HTMLElement).dataset.cell), side ? r.x + r.width / 2 : r.y + r.height / 2] as [number, number]
      }),
    rot % 180 !== 0,
  )
}

const pageNow = (page: Page) => page.evaluate(() => Date.now())

for (const rot of [0, 90]) {
  test.describe(`spin at ${rot}°`, () => {
    const st = spinState({rotation: rot, startedAt: T0})
    const plan = st.spin!.plan as unknown as Plan
    test.use({viewport: {width: 1344, height: 756}, wailsState: st})

    test('moves by the plan, swings the arrow, stops on the winner', async ({page}, info) => {
      await page.clock.install({time: T0 - 1000})
      await page.goto('/')
      await page.clock.pauseAt(T0 + MID * 1000 - 100)
      await page.clock.runFor(100)
      await expect(page.locator('[data-el="ImageCell"]').first()).toBeVisible()

      // Mid-spin: every drawn cell sits where offset(plan, t) puts it.
      const t = ((await pageNow(page)) - T0) / 1000
      const want = offset(plan, t)
      const speed = 2000 * 0.7 // screen px per second at full speed
      for (const [i, c] of await cellCentres(page, rot)) {
        // Unity y up is screen up at 0°, screen left at 90° (work window +90°).
        const along = rot ? CENTRE.x - cellY(st.layout, i, want) * 0.7 : CENTRE.y - cellY(st.layout, i, want) * 0.7
        expect(Math.abs(c - along), `cell ${i}`).toBeLessThanOrEqual(speed / 60 + 1)
      }

      // The arrow swings on ticks: run frames until it is well into a swing.
      // At full speed a tick comes every ~6 frames, so the swing restarts
      // near 15° and never reaches 25° (as in Rulka).
      const turns: string[] = []
      for (let k = 0; k < 30; k++) {
        await page.clock.runFor(17)
        const tr = await page.locator('[data-el="ArrowRight"]').evaluate((e) => (e as HTMLElement).style.transform)
        turns.push(tr)
        if (Number(/rotate\(([-\d.]+)deg\)/.exec(tr)?.[1] ?? 0) >= 14) break
      }
      expect(Number(/rotate\(([-\d.]+)deg\)/.exec(turns[turns.length - 1])?.[1]), turns.join(' | ')).toBeGreaterThanOrEqual(14)
      const mid = await page.screenshot({path: info.outputPath(`spin-mid-${rot}.png`)})
      await info.attach('port mid-spin', {body: mid, contentType: 'image/png'})

      // End: the winner cell is on the centre line and the arrow is at rest.
      await page.clock.runFor(Math.ceil((plan.duration - MID) * 1000) + 600)
      const centres = new Map(await cellCentres(page, rot))
      const centre = rot ? CENTRE.x : CENTRE.y
      expect(Math.abs(centres.get(plan.winner)! - centre)).toBeLessThanOrEqual(1)
      expect(await page.locator('[data-el="ArrowRight"]').evaluate((e) => (e as HTMLElement).style.transform)).toBe('')
      const end = await page.screenshot({path: info.outputPath(`spin-end-${rot}.png`)})
      await info.attach('port winner', {body: end, contentType: 'image/png'})

      for (const [name, file] of [['reference mid-spin', REF[rot][0]], ['reference winner', REF[rot][1]]]) {
        const ref = readFileSync(fileURLToPath(new URL(`../../docs/wiki/images/${file}`, import.meta.url)))
        await info.attach(name, {body: ref, contentType: 'image/png'})
      }
    })
  })
}
