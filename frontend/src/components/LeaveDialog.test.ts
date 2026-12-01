import {render} from '@testing-library/svelte'
import {describe, expect, it, vi} from 'vitest'
import LeaveDialog from './LeaveDialog.svelte'

const one = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-el="${name}"]`)

describe('LeaveDialog', () => {
  it('three buttons call their handlers; Save has the focus', () => {
    const h = {onSave: vi.fn(), onDiscard: vi.fn(), onStay: vi.fn()}
    const {container} = render(LeaveDialog, h)
    expect([...container.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Сохранить', 'Отменить', 'Остаться'])
    expect(document.activeElement).toBe(one(container, 'LeaveSave'))
    one(container, 'LeaveSave')!.click()
    one(container, 'LeaveDiscard')!.click()
    one(container, 'LeaveStay')!.click()
    expect([h.onSave, h.onDiscard, h.onStay].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
  })

  it('Escape is Stay; other keys do nothing', () => {
    const onStay = vi.fn()
    render(LeaveDialog, {onStay})
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter'}))
    window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))
    expect(onStay).toHaveBeenCalledOnce()
  })

  it('saving disables the buttons; an error shows', () => {
    const {container} = render(LeaveDialog, {saving: true, error: 'disk full'})
    expect([...container.querySelectorAll('button')].every((b) => b.disabled)).toBe(true)
    expect(one(container, 'LeaveError')!.textContent).toContain('disk full')
  })
})
