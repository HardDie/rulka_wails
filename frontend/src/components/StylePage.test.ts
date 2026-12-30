import {fireEvent, render} from '@testing-library/svelte'
import {afterEach, describe, expect, it, vi} from 'vitest'
import StylePage from './StylePage.svelte'
import {config} from '../../test/states'
import {draftOf, isDirty, type Draft} from '../lib/form'
import {setLanguage} from '../lib/i18n'
import {STYLES} from '../lib/theme'

const one = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-el="${name}"]`)!
const draft = (): Draft => draftOf({config: config(), language: 'ru', overlay: {enabled: false, port: 4747}})

describe('StylePage', () => {
  afterEach(() => setLanguage('ru'))

  it('offers every style; Rulka is the default', () => {
    const {container} = render(StylePage, {draft: draft()})
    const inputs = [...one(container, 'Style').querySelectorAll('input')]
    expect(inputs.map((i) => i.value)).toEqual([...STYLES])
    expect(inputs.filter((i) => i.checked).map((i) => i.value)).toEqual(['rulka'])
  })

  it('puts only the style in the draft', async () => {
    const d = draft()
    const onchange = vi.fn()
    const {container} = render(StylePage, {draft: d, onchange})
    await fireEvent.click(one(container, 'Style/switch').querySelector('input')!)
    const next = onchange.mock.calls[0][0] as Draft
    expect(next).toEqual({...d, config: {...d.config, style: 'switch'}})
    expect(d.config.style).toBe('rulka')
    expect(isDirty(d, next)).toBe(true)
  })

  it('the hint follows the style and the language', () => {
    setLanguage('en')
    const d = draft()
    d.config.style = 'switch'
    const {container} = render(StylePage, {draft: d})
    expect(one(container, 'StyleField/Hint').textContent).toContain('outline')
  })

  it('shows nothing before the form is loaded', () => {
    expect(render(StylePage, {draft: null}).container.querySelector('input')).toBeNull()
  })
})
