import {render} from '@testing-library/svelte'
import {describe, expect, it} from 'vitest'
import App from './App.svelte'

describe('App', () => {
  it('renders the root element', () => {
    const {container} = render(App)
    expect(container.querySelector('main#root')).not.toBeNull()
  })
})
