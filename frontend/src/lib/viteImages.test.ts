import {describe, expect, it, vi} from 'vitest'
import {imageMiss} from '../../vite-wails-images'

function run(method: string, url: string) {
  const res = {statusCode: 200, end: vi.fn()}
  const next = vi.fn()
  imageMiss({method, url} as never, res as never, next)
  return {res, next}
}

describe('imageMiss (wails dev)', () => {
  it('answers image URLs with 404 so Wails asks the Go handler', () => {
    const {res, next} = run('GET', '/img/12')
    expect(res.statusCode).toBe(404)
    expect(res.end).toHaveBeenCalled()
    expect(next).not.toHaveBeenCalled()
  })

  it('answers sound file URLs with 404 too (ADR 022)', () => {
    const {res, next} = run('GET', '/sound/ARROW_SOUND_IMG?v=x')
    expect(res.statusCode).toBe(404)
    expect(next).not.toHaveBeenCalled()
  })

  it('passes every other request on', () => {
    for (const [m, u] of [['GET', '/'], ['GET', '/src/main.ts'], ['POST', '/img/1'], ['POST', '/sound/X']]) {
      const {res, next} = run(m, u)
      expect(next).toHaveBeenCalled()
      expect(res.statusCode).toBe(200)
    }
  })
})
