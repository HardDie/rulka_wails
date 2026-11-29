import {describe, expect, it} from 'vitest'
import {TOOLTIP, isTooltipKey, tooltipBox, tooltipTarget, tooltipText} from './tooltip'

describe('tooltipBox', () => {
  it('puts the bottom-right corner on the pointer at 1920 wide', () => {
    expect(tooltipBox({x: 900, y: 500}, {w: 300, h: 60}, 1920)).toEqual({left: 600, top: 440, scale: 1})
  })

  it('scales by screen width / 1920; the top uses the unscaled height', () => {
    expect(tooltipBox({x: 900, y: 500}, {w: 300, h: 60}, 960)).toEqual({left: 750, top: 440, scale: 0.5})
  })

  it('keeps the left edge 40 px from the screen edge', () => {
    expect(tooltipBox({x: 100, y: 50}, {w: 300, h: 60}, 1920).left).toBe(TOOLTIP.minLeft)
  })

  it('uses scale 1 for an empty screen', () => {
    expect(tooltipBox({x: 0, y: 0}, {w: 0, h: 0}, 0).scale).toBe(1)
  })
})

describe('tooltip target and text', () => {
  const tr = (k: string) => `<${k}>`

  it('finds the nearest element with a tooltip', () => {
    document.body.innerHTML = '<div data-tooltip="A"><span><b id="in">x</b></span></div><p id="none"></p>'
    expect(tooltipTarget(document.getElementById('in'))?.dataset.tooltip).toBe('A')
    expect(tooltipTarget(document.getElementById('none'))).toBeNull()
    expect(tooltipTarget(null)).toBeNull()
    expect(tooltipTarget(window)).toBeNull()
  })

  it('translates the key; plain text otherwise; the key wins', () => {
    document.body.innerHTML = '<i id="k" data-tooltip="K"></i><i id="p" data-tooltip-text="cat"></i>' +
      '<i id="b" data-tooltip="K" data-tooltip-text="cat"></i><i id="e" data-tooltip=""></i>'
    const el = (id: string) => document.getElementById(id)
    expect(tooltipText(el('k'), tr)).toBe('<K>')
    expect(tooltipText(el('p'), tr)).toBe('cat')
    expect(tooltipText(el('b'), tr)).toBe('<K>')
    expect(tooltipText(el('e'), tr)).toBe('')
    expect(tooltipText(null, tr)).toBe('')
  })

  it('listens to left ALT only', () => {
    expect(isTooltipKey({code: 'AltLeft'})).toBe(true)
    expect(isTooltipKey({code: 'AltRight'})).toBe(false)
  })
})
