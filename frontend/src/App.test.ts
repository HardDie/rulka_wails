import {render} from '@testing-library/svelte'
import {describe, expect, it} from 'vitest'
import App from './App.svelte'

describe('App', () => {
  it('mounts the screen in the root element', () => {
    const {container} = render(App)
    expect(container.querySelector('main#root [data-el="Canvas"]')).not.toBeNull()
  })
})
