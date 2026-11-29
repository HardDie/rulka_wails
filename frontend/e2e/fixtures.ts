import {test as base, expect} from '@playwright/test'
import {installWailsMock} from './wails-mock'
import {makeState, refImageSvg} from '../test/states'
import type {State} from '../src/lib/model'

// Every e2e test gets the Wails mock installed.
// `wailsState` is the roulette state the mock serves; default: empty, defaults.
// `/img/{id}` serves the reference test image `id` as SVG.
export const test = base.extend<{wailsState: State}>({
  wailsState: [makeState(), {option: true}],
  page: async ({page, wailsState}, use) => {
    await page.addInitScript(installWailsMock, wailsState)
    await page.route('**/img/*', (route) => {
      const id = Number(new URL(route.request().url()).pathname.split('/').pop())
      return route.fulfill({contentType: 'image/svg+xml', body: refImageSvg(id)})
    })
    await use(page)
  },
})

export {expect}
