import {expect, test} from './fixtures'

test('page loads', async ({page}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')

  await expect(page).toHaveTitle('Rulka Image Roulette')
  await expect(page.locator('main#root')).toBeAttached()
  expect(errors).toEqual([])
})
