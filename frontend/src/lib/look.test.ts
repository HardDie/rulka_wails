import {describe, expect, it, vi} from 'vitest'
import {BOOKMARK, CHECK_MARK, CONTROL, FRAMES, frameVars, installLook, LOOK_COLORS} from './look'

const root = () => document.createElement('html')
const prop = (r: HTMLElement, k: string) => r.style.getPropertyValue(k)

describe('look', () => {
  it('uses Rulka sprites with their Unity borders', () => {
    expect(CONTROL.src).toMatch(/contorlWindow\.png$/)
    expect(CONTROL.slice).toEqual({l: 14, b: 13, r: 13, t: 13})
    expect(BOOKMARK.src).toMatch(/commonBorderBookmark\.png$/)
    expect(BOOKMARK.slice).toEqual({l: 14, b: 12, r: 14, t: 15})
    expect(CHECK_MARK).toMatch(/UICheckMark\.png$/)
  })

  it('tints only white sprites, in Rulka colors', () => {
    const byName = Object.fromEntries(FRAMES.map((f) => [f.name, f]))
    expect(byName.control.tint).toBeUndefined()
    expect(byName.tab.tint).toBeUndefined()
    expect(byName.window.tint).toBe(LOOK_COLORS.blue)
    expect(byName.primary.tint).toBe(LOOK_COLORS.olive)
    expect(byName.danger.tint).toBe(LOOK_COLORS.red)
    expect(byName.row.tint).toBe('#133b17')
    expect(byName.window.sprite.src).toMatch(/commonBorder\.png$/)
    expect(byName.primary.sprite.src).toMatch(/commonBorderFill\.png$/)
  })

  it('turns a frame into CSS variables in CSS order', () => {
    const tab = FRAMES.find((f) => f.name === 'tab')!
    expect(frameVars(tab, 'x.png')).toEqual({
      '--rk-tab-src': 'url("x.png")',
      '--rk-tab-slice': '15 14 12 14 fill',
      '--rk-tab-width': '15px 14px 12px 14px',
    })
    const control = FRAMES.find((f) => f.name === 'control')!
    expect(frameVars(control, 'c.png')['--rk-control-slice']).toBe('13 13 13 14')
  })

  it('sets plain sprites as is and tinted ones when baked', async () => {
    const r = root()
    const bake = vi.fn(async (src: string, tint: string) => `data:${tint}`)
    await installLook(r, bake)
    expect(prop(r, '--rk-control-src')).toBe(`url("${CONTROL.src}")`)
    expect(prop(r, '--rk-window-src')).toBe(`url("data:${LOOK_COLORS.blue}")`)
    expect(prop(r, '--rk-primary-slice')).toBe('14 14 14 14 fill')
    expect(prop(r, '--rk-check-src')).toBe(`url("${CHECK_MARK}")`)
    expect(bake).toHaveBeenCalledTimes(FRAMES.filter((f) => f.tint).length)
    expect(r.dataset.look).toBe('ready')
  })

  it('leaves a failed bake to the plain CSS border', async () => {
    const r = root()
    await installLook(r, async (_src, tint) => {
      if (tint === LOOK_COLORS.red) throw new Error('no canvas')
      return 'data:ok'
    })
    expect(prop(r, '--rk-danger-src')).toBe('')
    expect(prop(r, '--rk-window-src')).toBe('url("data:ok")')
    expect(r.dataset.look).toBe('partial')
  })
})
