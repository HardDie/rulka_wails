import {render} from '@testing-library/svelte'
import {describe, expect, it, vi} from 'vitest'
import SaveBar from './SaveBar.svelte'

const one = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-el="${name}"]`)
const save = (c: HTMLElement) => one(c, 'SaveChanges') as HTMLButtonElement

describe('SaveBar', () => {
  it('clean: no note, Save disabled', () => {
    const {container} = render(SaveBar, {})
    expect(one(container, 'SaveNote')).toBeNull()
    expect(save(container).disabled).toBe(true)
    expect(save(container).textContent).toBe('Сохранить изменения')
  })

  it('dirty and valid: "Unsaved changes", Save enabled and called', () => {
    const onSave = vi.fn()
    const {container} = render(SaveBar, {dirty: true, onSave})
    expect(one(container, 'SaveBar')!.dataset.dirty).toBe('')
    expect(one(container, 'SaveNote')!.textContent).toBe('Есть несохранённые изменения')
    save(container).click()
    expect(onSave).toHaveBeenCalledOnce()
  })

  it('invalid or saving: Save disabled', async () => {
    const {container, rerender} = render(SaveBar, {dirty: true, valid: false})
    expect(save(container).disabled).toBe(true)
    expect(one(container, 'SaveNote')!.dataset.i18n).toBe('PORT_SAVE_INVALID')
    await rerender({dirty: true, valid: true, saving: true})
    expect(save(container).disabled).toBe(true)
  })

  it('shows the error of a failed save', () => {
    const {container} = render(SaveBar, {dirty: true, error: 'disk full'})
    expect(one(container, 'SaveError')!.textContent).toContain('Не сохранено:')
    expect(one(container, 'SaveError')!.textContent).toContain('disk full')
    expect(save(container).disabled).toBe(false)
  })
})
