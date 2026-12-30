// The Style page and the Switch style (ADR 026, UC-28).
import {expect, test} from './fixtures'
import {refState} from '../test/states'
import type {Page} from '@playwright/test'

const el = (page: Page, name: string) => page.locator(`[data-el="${name}"]`)
const box = async (page: Page, name: string) => (await el(page, name).boundingBox())!

test.use({viewport: {width: 1920, height: 1080}})

async function pickSwitch(page: Page) {
  await page.goto('/')
  await el(page, 'NavStyle').click()
  await el(page, 'Style/switch').click()
  await expect(el(page, 'SwitchFrame')).toBeVisible()
}

for (const rot of [0, 90, 180, 270]) {
  test.describe(`at ${rot}°`, () => {
    const st = refState(rot)
    st.config.cellWidth = 710
    test.use({wailsState: st})

    test('the outline frames the centre cell', async ({page}, info) => {
      await pickSwitch(page)
      // The centre cell and the outline ease to their size at rest.
      await page.waitForTimeout(400)
      const field = await box(page, 'CellsContainer')
      const p = await box(page, 'Pointer')
      expect(p.x + p.width / 2).toBeCloseTo(field.x + field.width / 2, 0)
      expect(p.y + p.height / 2).toBeCloseTo(field.y + field.height / 2, 0)
      const cells = await el(page, 'ImageCell').evaluateAll((l) => l.map((e) => {
        const r = e.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height]
      }))
      const same = cells.filter((c) => [p.x, p.y, p.width, p.height].every((v, i) => Math.abs(v - c[i]) <= 1.5))
      expect(same).toHaveLength(1)
      // A dark band keeps the frame off the window's edge.
      const work = await box(page, 'WorkWindow')
      const frame = await box(page, 'SwitchFrame')
      expect([frame.x - work.x, frame.y - work.y, work.width - frame.width, work.height - frame.height].map(Math.round)).toEqual([28, 28, 56, 56])
      // Sideways: the home screen, nothing overlapping the outline.
      await expect(el(page, 'SwitchHome')).toHaveCount(rot % 180 ? 1 : 0)
      if (rot % 180) {
        const title = await box(page, 'SwitchTitle')
        const icons = await box(page, 'SwitchIcons')
        expect(title.y + title.height).toBeLessThanOrEqual(p.y)
        expect(icons.y).toBeGreaterThanOrEqual(p.y + p.height)
      }
      await info.attach('switch', {body: await page.screenshot(), contentType: 'image/png'})
    })
  })
}

test.describe('choosing', () => {
  test.use({wailsState: refState()})

  test('applies at once, resets on leave, stays after Save', async ({page}) => {
    await pickSwitch(page)
    await expect(el(page, 'Border')).toHaveCount(0)
    await expect(el(page, 'ArrowRight')).toHaveCount(0)

    await el(page, 'NavHome').click()
    await expect(el(page, 'SwitchFrame')).toHaveCount(0)
    await expect(el(page, 'ArrowRight')).toBeVisible()

    await el(page, 'NavStyle').click()
    await el(page, 'Style/switch').click()
    await page.getByRole('button', {name: 'Сохранить'}).click()
    await el(page, 'NavHome').click()
    await expect(el(page, 'SwitchFrame')).toBeVisible()
    await page.reload()
    await expect(el(page, 'SwitchFrame')).toBeVisible()
  })

  test('the panel keeps its look', async ({page}) => {
    await page.goto('/')
    await el(page, 'NavStyle').click()
    const nav = el(page, 'PanelNav')
    await page.mouse.move(5, 5)
    const before = await nav.screenshot()
    await el(page, 'Style/switch').click()
    await expect(el(page, 'SwitchFrame')).toBeVisible()
    await page.mouse.move(5, 5)
    expect((await nav.screenshot()).equals(before)).toBe(true)
  })
})
