// Roulette states for tests, shaped like internal/roulette.State.
// default-config.json is config.Default() as Go sends it.
import type {State} from '../src/lib/model'
import {initialTouched, range, roll, type Plan} from '../src/lib/spin'
import defaultConfig from './default-config.json' with {type: 'json'}

// The ten test images of the reference captures (scripts/re/ref-images.py).
export const REF_COLORS = ['e6194b', '3cb44b', 'ffe119', '4363d8', 'f58231', '911eb4', '46f0f0', 'f032e6', 'bcf60c', 'fabebe']

export const refSize = (id: number) => (id % 2 ? {w: 600, h: 400} : {w: 300, h: 450})

export const config = () => structuredClone(defaultConfig) as State['config']

// Layout as Go computes it: 5 cells of 196 upright, 7 of 187 sideways.
function geometry(rot: number) {
  const side = rot % 180 !== 0
  const h = side ? 187 : 196
  const count = side ? 7 : 5
  return {
    field: side ? {w: 1020, h: 1366} : {w: 1366, h: 1020},
    layout: {cellHeight: h, rawCellHeight: h, gap: 10, field: side ? 1366 : 1020, count},
    cellHeight: h,
    count,
  }
}

// State at rest after Fill. `cells` are entry IDs from strip cell 0 down
// (0 = empty); missing ones are empty. `images` entries are loaded.
export function makeState(opts: {images?: number; cells?: number[]; rotation?: number} = {}): State {
  const rot = opts.rotation ?? 0
  const g = geometry(rot)
  const cfg = config()
  cfg.startRotation = rot
  cfg.cellHeight = g.cellHeight
  const items = Array.from({length: opts.images ?? 0}, (_, i) => {
    const id = i + 1
    const s = refSize(id)
    return {id, name: `img${String(id).padStart(2, '0')}`, path: `/ref/img${id}.png`, width: s.w, height: s.h}
  })
  const ids = opts.cells ?? []
  const cells = Array.from({length: g.count + 1}, (_, i) => ({item: ids[i] ?? 0, odd: i % 2 === 0, open: false}))
  return {
    version: 1,
    at: 0,
    items,
    lastFolder: '',
    loading: false,
    config: cfg,
    field: g.field,
    layout: g.layout,
    strip: {gen: 1, offset: 0, high: 0, touched: 0, first: 0, cells, retained: []},
    spinning: false,
    rolling: false,
    autoRoll: {running: false, forward: true, clock: [0, 0, 0, 0], period: [0, 0, 0, 0], event: '', seq: 0},
  } as unknown as State
}

// Cell order in each reference capture (strip cell 0 first).
export const REF_ORDER: Record<number, number[]> = {
  0: [4, 2, 1, 5, 8],
  90: [4, 10, 2, 8, 1, 7, 6],
  180: [6, 3, 5, 4, 7],
  270: [8, 7, 9, 10, 1, 4, 2],
}

export const refState = (rotation = 0) => makeState({images: 10, cells: REF_ORDER[rotation], rotation})

// A small SVG like the reference test image `id` (number on a colored card).
export function refImageSvg(id: number): string {
  const {w, h} = refSize(id)
  const color = '#' + REF_COLORS[(id - 1) % REF_COLORS.length]
  const font = Math.min(w, h) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect width="${w}" height="${h}" fill="${color}"/>` +
    `<rect x="12" y="12" width="${w - 24}" height="${h - 24}" fill="none" stroke="#000" stroke-width="8"/>` +
    `<text x="${w / 2}" y="${h / 2}" font-family="sans-serif" font-size="${font}" text-anchor="middle" dominant-baseline="central">${String(id).padStart(2, '0')}</text>` +
    `</svg>`
}

// Highest offset a plan reaches (Go's planMax).
export function planMax(p: Plan): number {
  let m = Math.max(p.start.offset, p.final)
  for (const g of p.segments) m = Math.max(m, g.offset, g.offset + g.speed * g.duration + (g.accel * g.duration * g.duration) / 2)
  return m
}

// A reference state with a Roll from rest started at `startedAt` (ms),
// like Go sends it: every cell the plan reaches is in `strip.cells`.
export function spinState(opts: {rotation?: number; startedAt?: number; cellMode?: number} = {}): State {
  const rot = opts.rotation ?? 0
  const st = refState(rot)
  const c = st.config
  if (opts.cellMode !== undefined) c.cellMode = opts.cellMode
  const l = st.layout
  const motion = {moveSpeed: c.moveSpeed, acceleration: c.acceleration, evenMoveTimer: c.evenMoveTimer, deceleration: c.decceleration}
  const plan = roll(motion, l, {offset: 0, speed: 0})
  const [, last] = range(l, planMax(plan))
  const order = REF_ORDER[rot]
  const cells = Array.from({length: last + 1}, (_, i) => ({item: order[i] ?? ((i * 7) % 10) + 1, odd: i % 2 === 0, open: false}))
  return {
    ...st,
    version: 2,
    strip: {...st.strip, touched: initialTouched(l), cells},
    spinning: true,
    rolling: true,
    spin: {plan, startedAt: opts.startedAt ?? 0, stop: false},
  } as unknown as State
}
