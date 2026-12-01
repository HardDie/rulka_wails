import {expect, test} from './fixtures'
import type {Page} from '@playwright/test'

// The mocked bindings.Update (wails-mock.ts) that P8.5 builds on:
// it follows the Go states (ADR 021) and sends `update:status`.

// Records every update:status state in window.__updateStates.
async function watch(page: Page) {
  await page.goto('/')
  await page.evaluate(() => {
    const w = window as any
    w.__updateStates = []
    w.runtime.EventsOnMultiple('update:status', (s: any) => w.__updateStates.push(s.state), -1)
  })
}

const call = (page: Page, name: string) =>
  page.evaluate((n) => (window as any).go.bindings.Update[n]().then((r: unknown) => ({r}), (e: unknown) => ({e})), name)
const states = (page: Page) => page.evaluate(() => (window as any).__updateStates as string[])
const status = (page: Page) => page.evaluate(() => (window as any).go.bindings.Update.Status())

test.describe('available update', () => {
  test.use({wailsUpdate: {version: '0.2.0', latest: 'v0.3.0', stepMs: 10}})

  test('check, download, restart', async ({page}) => {
    await watch(page)
    expect(await call(page, 'Version')).toEqual({r: '0.2.0'})
    expect((await call(page, 'Check')).r).toMatchObject({state: 'available', latest: '0.3.0', current: '0.2.0'})
    expect(await call(page, 'Download')).toEqual({r: null})
    await expect.poll(() => status(page).then((s: any) => s.state)).toBe('ready')
    const st = await status(page)
    expect(st.done).toBe(st.total)
    expect(await call(page, 'Restart')).toEqual({r: null})
    expect(await page.evaluate(() => (window as any).__wailsRestarted)).toBe(true)
    expect([...new Set(await states(page))]).toEqual(['checking', 'available', 'downloading', 'ready'])
  })

  test('cancel goes back to available', async ({page}) => {
    await watch(page)
    await call(page, 'Check')
    await call(page, 'Cancel')
    expect((await status(page)).state).toBe('available')
    await call(page, 'Download')
    await call(page, 'Cancel')
    expect((await status(page)).state).toBe('available')
    expect((await call(page, 'Restart')).e).toBe('update: not now')
  })
})

test.describe('errors', () => {
  test.use({wailsUpdate: {latest: '0.3.0', downloadError: 'checksum mismatch', restartError: 'x', stepMs: 10}})

  test('a failed download can be retried', async ({page}) => {
    await watch(page)
    await call(page, 'Check')
    await call(page, 'Download')
    await expect.poll(() => status(page).then((s: any) => s.state)).toBe('error')
    expect((await status(page)).error).toBe('checksum mismatch')
    expect(await call(page, 'Download')).toEqual({r: null})
  })
})

test.describe('check error', () => {
  test.use({wailsUpdate: {checkError: 'offline'}})

  test('rejects and shows the error', async ({page}) => {
    await watch(page)
    expect((await call(page, 'Check')).e).toBe('offline')
    expect(await status(page)).toMatchObject({state: 'error', error: 'offline'})
    expect((await call(page, 'Download')).e).toBe('update: not now')
  })
})

test('up to date by default', async ({page}) => {
  await watch(page)
  expect((await call(page, 'Check')).r).toMatchObject({state: 'upToDate', latest: '0.2.0'})
  expect((await call(page, 'Download')).e).toBe('update: not now')
})

test.describe('dev build', () => {
  test.use({wailsUpdate: {version: 'dev'}})

  test('never checks', async ({page}) => {
    await watch(page)
    expect((await call(page, 'Check')).r).toMatchObject({state: 'dev'})
    expect(await states(page)).toEqual([])
  })
})
