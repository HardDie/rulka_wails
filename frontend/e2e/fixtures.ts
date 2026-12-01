import {test as base, expect} from '@playwright/test'
import {installWailsMock, type UpdateMock} from './wails-mock'
import {makeState, refImageSvg} from '../test/states'
import type {State} from '../src/lib/model'

// Every e2e test gets the Wails mock installed.
// `wailsState` is the roulette state the mock serves; default: empty, defaults.
// `wailsFolder` is what a folder pick loads; default: the ten reference images.
// `overlayBusy` lists ports the mocked overlay server cannot listen on.
// `wailsUpdate` scripts the mocked updater (UpdateMock); default: 0.2.0, up to date.
// `/img/{id}` serves the reference test image `id` as SVG.
export const test = base.extend<{
  wailsState: State
  wailsFolder: State['items']
  overlayBusy: number[]
  wailsUpdate: UpdateMock
}>({
  wailsState: [makeState(), {option: true}],
  wailsFolder: [makeState({images: 10}).items, {option: true}],
  overlayBusy: [[], {option: true}],
  wailsUpdate: [{}, {option: true}],
  page: async ({page, wailsState, wailsFolder, overlayBusy, wailsUpdate}, use) => {
    await page.addInitScript(installWailsMock, {state: wailsState, folder: wailsFolder, overlayBusy, update: wailsUpdate})
    await page.route('**/img/*', (route) => {
      const id = Number(new URL(route.request().url()).pathname.split('/').pop())
      return route.fulfill({contentType: 'image/svg+xml', body: refImageSvg(id)})
    })
    await use(page)
  },
})

export {expect}

// `lastFolder` after a pick in the mock (wails-mock.ts).
export const MOCK_FOLDER = '/home/streamer/Pictures/roulette'
