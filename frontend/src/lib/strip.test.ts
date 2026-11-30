import {describe, expect, it} from 'vitest'
import {cellY} from './spin'
import {
  arrows,
  arrowTransform,
  cellSize,
  coverShift,
  colorHex,
  contentBox,
  entries,
  fieldRect,
  placeImage,
  rotation,
  sideways,
  spriteColors,
  stripCells,
  visibleRange,
  cellsInRange,
  stripColors,
  viewSize,
  workSize,
  CellMode,
  ImageFill,
} from './strip'
import {config, makeState, refState} from '../../test/states'

const pad = (v: number) => ({left: v, right: v, top: v, bottom: v})

describe('frame', () => {
  it('normalizes rotations and finds the sideways ones', () => {
    expect([0, 90, 180, 270, 360, 450, -90].map(rotation)).toEqual([0, 90, 180, 270, 0, 90, 270])
    expect([0, 90, 180, 270].map(sideways)).toEqual([false, true, false, true])
  })

  it('puts the field inside the work window by fieldSize', () => {
    const p = {left: 5, right: 15, top: 20, bottom: 0}
    expect(workSize({w: 1366, h: 1020}, pad(10))).toEqual({w: 1386, h: 1040})
    expect(fieldRect({w: 1351, h: 1020}, p)).toEqual({x: 5, y: 20, w: 1351, h: 1020})
  })

  it('applies the cell floors and swaps the view sideways', () => {
    const c = config()
    expect(cellSize(c)).toEqual({w: 1000, h: 196})
    c.cellWidth = 20
    c.cellHeight = 5
    expect(cellSize(c)).toEqual({w: 100, h: 30})
    expect(viewSize({w: 1000, h: 187}, 90)).toEqual({w: 187, h: 1000})
    expect(viewSize({w: 1000, h: 196}, 180)).toEqual({w: 1000, h: 196})
  })
})

describe('image fit (internal/fit)', () => {
  it('pads the content box and moves its centre', () => {
    expect(contentBox({w: 1000, h: 196}, pad(15))).toEqual({x: 15, y: 15, w: 970, h: 166})
    expect(contentBox({w: 100, h: 100}, {left: 30, right: 10, top: 0, bottom: 20})).toEqual({x: 30, y: 0, w: 60, h: 80})
    expect(contentBox({w: 10, h: 10}, pad(15))).toEqual({x: 5, y: 5, w: 0, h: 0})
  })

  const box = {x: 15, y: 15, w: 970, h: 166}

  it('maps PreserveAspect to contain and Full to fill', () => {
    expect(placeImage(box, {w: 600, h: 400}, ImageFill.PreserveAspect)).toEqual({rect: box, fit: 'contain'})
    expect(placeImage(box, {w: 600, h: 400}, ImageFill.Full)).toEqual({rect: box, fit: 'fill'})
  })

  it('keeps the native size only when it fits both ways', () => {
    expect(placeImage(box, {w: 100, h: 50}, ImageFill.NativeSize)).toEqual({
      rect: {x: 450, y: 73, w: 100, h: 50},
      fit: 'fill',
    })
    expect(placeImage(box, {w: 300, h: 450}, ImageFill.NativeSize)).toEqual({rect: box, fit: 'contain'})
  })

  it('draws nothing for an empty image or box', () => {
    expect(placeImage(box, {w: 0, h: 10}, ImageFill.Full)).toBeNull()
    expect(placeImage({x: 0, y: 0, w: 0, h: 5}, {w: 10, h: 10}, ImageFill.Full)).toBeNull()
  })
})

describe('visibleRange', () => {
  it('matches a brute-force cull at many offsets', () => {
    const st = refState()
    st.strip.cells = Array.from({length: 60}, (_, k) => st.strip.cells[k % st.strip.cells.length])
    const l = st.layout
    const lim = st.field.h / 2 + cellSize(st.config).h / 2
    for (let off = -50; off < 206 * 50; off += 37.3) {
      const want = st.strip.cells
        .map((_, k) => k)
        .filter((k) => Math.abs(cellY(l, k, off)) < lim)
      const [a, b] = visibleRange(st, off)
      expect(Array.from({length: Math.max(0, b - a + 1)}, (_, i) => a + i)).toEqual(want)
    }
  })

  it('stays the same while the strip moves less than a cell', () => {
    const st = refState()
    expect(visibleRange(st, 30)).toEqual(visibleRange(st, 90))
  })

  it('is empty past the strip', () => {
    const [a, b] = visibleRange(refState(), 1e6)
    expect(a > b).toBe(true)
  })
})

describe('cellsInRange', () => {
  it('gives boxes at offset 0 that the track shifts by −offset', () => {
    const st = refState()
    const at0 = cellsInRange(st, 1, 4)
    const moved = stripCells(st, 103).filter((c) => c.index >= 1 && c.index <= 4)
    expect(moved.map((c) => c.rect.y)).toEqual(at0.map((c) => c.rect.y - 103))
  })
})

describe('stripCells', () => {
  it('places the Fill cells as in the reference (5 shown, cell 5 masked)', () => {
    const cells = stripCells(refState(), 0)
    expect(cells.map((c) => c.index)).toEqual([0, 1, 2, 3, 4])
    expect(cells.map((c) => c.y)).toEqual([412, 206, 0, -206, -412])
    expect(cells[0].rect).toEqual({x: 183, y: 0, w: 1000, h: 196})
    expect(cells[2].rect.y).toBe(412)
    expect(cells.map((c) => c.entry?.id)).toEqual([4, 2, 1, 5, 8])
  })

  it('moves with the offset and culls cells outside the field', () => {
    const cells = stripCells(refState(), 103)
    expect(cells.map((c) => c.index)).toEqual([0, 1, 2, 3, 4, 5])
    expect(cells[0].y).toBe(515)
    expect(stripCells(refState(), 206).map((c) => c.index)).toEqual([1, 2, 3, 4, 5])
  })

  it('counts from strip.first', () => {
    const st = refState()
    st.strip.first = 10
    expect(stripCells(st, 206 * 10).map((c) => c.index)).toEqual([10, 11, 12, 13, 14])
  })

  it('lays 7 cells of 187 sideways', () => {
    const cells = stripCells(refState(90), 0)
    expect(cells).toHaveLength(7)
    expect(cells[3].y).toBe(-1.5)
    expect(cells[0].rect).toEqual({x: 10, y: 683 - 589.5 - 93.5, w: 1000, h: 187})
  })

  it('looks up retained entries and leaves empty cells empty', () => {
    const st = makeState({images: 1, cells: [1, 0, 7]})
    st.strip.retained = [{id: 7, name: 'gone', path: '', width: 1, height: 1}]
    const cells = stripCells(st, 0)
    expect(cells.map((c) => c.entry?.name ?? null)).toEqual(['img01', null, 'gone', null, null])
    expect(entries(st).size).toBe(2)
  })

  it('applies the cell mode', () => {
    const st = refState()
    st.strip.cells[1].open = true
    const look = (mode: number) => {
      st.config.cellMode = mode
      return stripCells(st, 0).map((c) => [c.odd, c.covered])
    }
    expect(look(CellMode.Default).flat().every((v) => !v)).toBe(true)
    expect(look(CellMode.Alternate).map(([odd]) => odd)).toEqual([true, false, true, false, true])
    expect(look(CellMode.Alternate).some(([, cov]) => cov)).toBe(false)
    expect(look(CellMode.Closed)).toEqual([
      [false, true],
      [false, false],
      [false, true],
      [false, true],
      [false, true],
    ])
  })

  it('takes cover slides from the animator in Closed mode', () => {
    const st = refState()
    st.strip.cells[1].open = true
    const covers = new Map([
      [0, 0.5],
      [1, 1],
    ])
    st.config.cellMode = CellMode.Closed
    const cells = stripCells(st, 0, covers)
    expect(cells.map((c) => [c.cover, c.covered])).toEqual([
      [0.5, true],
      [1, false],
      [0, true],
      [0, true],
      [0, true],
    ])
    st.config.cellMode = CellMode.Default
    expect(stripCells(st, 0, covers).every((c) => c.cover === 1 && !c.covered)).toBe(true)
  })
})

describe('arrow swing and cover slide', () => {
  const right = {side: 'right' as const, rect: {x: 0, y: 0, w: 1, h: 1}, pivot: 0, mirror: false}
  const left = {...right, side: 'left' as const, mirror: true}

  it('turns the arrows by ±25° like RouletteArrow', () => {
    expect(arrowTransform(right, 0)).toBeNull()
    expect(arrowTransform(left, 0)).toBe('scaleX(-1)')
    // Unity −25° (clockwise) is CSS +25°; the tip goes up.
    expect(arrowTransform(right, 1)).toBe('rotate(25deg)')
    expect(arrowTransform(left, 0.5)).toBe('rotate(-12.5deg) scaleX(-1)')
  })

  it('slides the cover by twice the view width, turned twice by the rotation', () => {
    const view = {w: 1000, h: 196}
    expect(coverShift(view, 0, 0)).toEqual({x: 0, y: 0})
    expect(coverShift(view, 0, 1)).toEqual({x: -2000, y: 0})
    expect(coverShift(view, 0, 0.25)).toEqual({x: -500, y: 0})
    expect(coverShift({w: 187, h: 1000}, 90, 1)).toEqual({x: 0, y: 374})
    expect(coverShift(view, 180, 1)).toEqual({x: 2000, y: 0})
    expect(coverShift({w: 187, h: 1000}, -90, 1)).toEqual({x: 0, y: -374})
  })
})

describe('arrows', () => {
  const field = {x: 10, y: 10, w: 1366, h: 1020}

  it('places the right arrow by SetupArrow at defaults', () => {
    const [a, ...rest] = arrows(config(), field)
    expect(rest).toEqual([])
    expect(a.side).toBe('right')
    expect(a.rect.h).toBe(98)
    expect(a.rect.w).toBeCloseTo((133 * 98) / 99, 9)
    // x = centre + CellWidth/2 + w·(pivot − attach); box starts pivot·w left of it.
    const x = 693 + 500 + a.rect.w * 0.25
    expect(a.rect.x).toBeCloseTo(x - 0.85 * a.rect.w, 9)
    expect(a.rect.y).toBe(520 - 49)
    expect(a.pivot).toBeCloseTo(0.85 * a.rect.w, 9)
    expect(a.mirror).toBe(false)
  })

  it('mirrors the left arrow and follows arrowsPresence', () => {
    const c = config()
    c.arrowsPresence = [true, false]
    const [a] = arrows(c, field)
    expect(a.side).toBe('left')
    expect(a.mirror).toBe(true)
    expect(a.rect.x).toBeCloseTo(693 - 500 - a.rect.w * 0.25 - 0.85 * a.rect.w, 9)
    c.arrowsPresence = [false, false]
    expect(arrows(c, field)).toEqual([])
    c.arrowsPresence = [true, true]
    expect(arrows(c, field).map((x) => x.side)).toEqual(['left', 'right'])
  })
})

describe('colors', () => {
  it('converts config colors to hex', () => {
    expect(colorHex({r: 0.2039, g: 0.5294, b: 0.2314, a: 1})).toBe('#34873b')
    expect(colorHex({r: 2, g: -1, b: 1, a: 0.5})).toBe('#ff00ff80')
  })

  it('reads sprite tints from the config, with a fallback', () => {
    const c = config()
    expect(stripColors(c)).toEqual({
      cellEven: {outer: '#34873b', inner: '#121212'},
      cellOdd: {outer: '#34873b', inner: '#121212'},
      arrowLeft: '#ffffff',
      arrowRight: '#ffffff',
    })
    const fb = {outer: '#010203', inner: '#040506'}
    expect(spriteColors(c, 'NOPE', fb)).toBe(fb)
    c.customSprites = undefined as never
    expect(stripColors(c).arrowRight).toBe('#ffffff')
  })
})
