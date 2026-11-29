import {test as base, expect} from '@playwright/test'
import {installWailsMock} from './wails-mock'

// Every e2e test gets the Wails mock installed.
export const test = base.extend({
  page: async ({page}, use) => {
    await page.addInitScript(installWailsMock)
    await use(page)
  },
})

export {expect}
