import {describe, expect, it} from 'vitest'
import {live} from './live'

// A fake Go: each call waits until released, and the log keeps the order.
function fake() {
  const log: string[] = []
  const gates: (() => void)[] = []
  const wait = () => new Promise<void>((r) => gates.push(r))
  const api = {
    preview: async (c: number) => {
      log.push(`start preview ${c}`)
      await wait()
      log.push(`end preview ${c}`)
    },
    discard: async () => {
      log.push('discard')
      return 'saved'
    },
    save: async (f: string) => {
      log.push(`save ${f}`)
      if (f === 'bad') throw new Error('disk full')
      return f
    },
  }
  // Lets every queued call finish.
  const settle = async () => {
    for (let i = 0; i < 20; i++) {
      await Promise.resolve()
      gates.splice(0).forEach((g) => g())
    }
  }
  return {api, log, settle}
}

describe('live', () => {
  it('sends a preview', async () => {
    const {api, log, settle} = fake()
    live(api).preview(1)
    await settle()
    expect(log).toEqual(['start preview 1', 'end preview 1'])
  })

  it('a waiting preview is replaced by the newest one', async () => {
    const {api, log, settle} = fake()
    const l = live(api)
    l.preview(1)
    await Promise.resolve()
    l.preview(2)
    l.preview(3)
    l.preview(4)
    await settle()
    expect(log).toEqual(['start preview 1', 'end preview 1', 'start preview 4', 'end preview 4'])
  })

  it('a preview never starts before the last one ends', async () => {
    const {api, log, settle} = fake()
    const l = live(api)
    l.preview(1)
    await Promise.resolve()
    l.preview(2)
    await Promise.resolve()
    expect(log).toEqual(['start preview 1'])
    await settle()
    expect(log.at(-1)).toBe('end preview 2')
  })

  it('discard drops the waiting preview and runs after the running one', async () => {
    const {api, log, settle} = fake()
    const l = live(api)
    l.preview(1)
    await Promise.resolve()
    l.preview(2)
    const d = l.discard()
    await settle()
    expect(await d).toBe('saved')
    expect(log).toEqual(['start preview 1', 'end preview 1', 'discard'])
  })

  it('a preview after discard runs after it', async () => {
    const {api, log, settle} = fake()
    const l = live(api)
    l.preview(1)
    void l.discard()
    l.preview(2)
    await settle()
    expect(log).toEqual(['discard', 'start preview 2', 'end preview 2'])
  })

  it('save drops the waiting preview; its error rejects and the queue goes on', async () => {
    const {api, log, settle} = fake()
    const l = live(api)
    l.preview(1)
    const bad = l.save('bad')
    await expect(bad).rejects.toThrow('disk full')
    const ok = l.save('ok')
    l.preview(2)
    await settle()
    expect(await ok).toBe('ok')
    expect(log).toEqual(['save bad', 'save ok', 'start preview 2', 'end preview 2'])
  })
})
