// Fake clock and frame scheduler for animator tests.
import type {Clock, Frames} from '../src/lib/animator'

// Frames run only when the test says so.
export class FakeTime implements Clock, Frames {
  t: number
  queue = new Map<number, () => void>()
  private next = 1
  constructor(t = 1_000_000) {
    this.t = t
  }
  now = () => this.t
  request = (cb: () => void) => {
    const h = this.next++
    this.queue.set(h, cb)
    return h
  }
  cancel = (h: unknown) => {
    this.queue.delete(h as number)
  }
  // Advances by ms and runs the frame callbacks queued before.
  frame(ms: number) {
    this.t += ms
    const q = [...this.queue.values()]
    this.queue.clear()
    for (const cb of q) cb()
  }
  // Runs frames at fps until nothing is queued; returns the frame count.
  runAll(fps: number, limit = 100_000): number {
    let n = 0
    while (this.queue.size && n < limit) {
      this.frame(1000 / fps)
      n++
    }
    return n
  }
}

