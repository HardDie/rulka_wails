import {fireEvent, render} from '@testing-library/svelte'
import {afterEach, describe, expect, it, vi} from 'vitest'
import UpdatePanel from './UpdatePanel.svelte'
import {setLanguage} from '../lib/i18n'
import {UPDATE_DEFAULT, type UpdateStatus} from '../lib/update'

const one = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-el="${name}"]`)
const st = (p: Partial<UpdateStatus>): UpdateStatus => ({...UPDATE_DEFAULT, current: '0.2.0', ...p})
const buttons = (c: HTMLElement) => [...c.querySelectorAll('button')].map((b) => b.dataset.el)

describe('UpdatePanel', () => {
  afterEach(() => setLanguage('ru'))

  it('is hidden and inert while closed', async () => {
    const {container, rerender} = render(UpdatePanel, {status: st({}), open: false})
    const sheet = one(container, 'UpdatePanel')!
    expect(sheet.getAttribute('aria-hidden')).toBe('true')
    expect(sheet.hasAttribute('inert') || (sheet as any).inert === true).toBe(true)
    expect(sheet.classList.contains('open')).toBe(false)
    await rerender({open: true})
    expect(sheet.getAttribute('aria-hidden')).toBe('false')
    expect(sheet.hasAttribute('inert') || (sheet as any).inert === true).toBe(false)
    expect(sheet.classList.contains('open')).toBe(true)
    expect(sheet.classList.contains('rk-group')).toBe(true)
  })

  it('available: version, notes as text, Download', async () => {
    const onAction = vi.fn()
    const {container} = render(UpdatePanel, {
      status: st({state: 'available', latest: '0.3.0', notesUrl: 'https://github.com/x/releases/tag/v0.3.0'}),
      open: true,
      onAction,
    })
    expect(one(container, 'UpdateMessage')!.textContent).toContain('Доступна новая версия:')
    expect(one(container, 'UpdateValue')!.textContent).toBe('v0.3.0')
    expect(one(container, 'UpdateNotes')!.textContent).toBe('https://github.com/x/releases/tag/v0.3.0')
    expect(container.querySelector('a')).toBeNull()
    expect(one(container, 'UpdateProgress')).toBeNull()
    expect(buttons(container)).toEqual(['UpdateDownload', 'UpdateClose'])
    await fireEvent.click(one(container, 'UpdateDownload')!)
    expect(onAction).toHaveBeenCalledWith('download')
  })

  it('downloading: bar, percent, MB, Cancel', async () => {
    const onAction = vi.fn()
    const {container, rerender} = render(UpdatePanel, {
      status: st({state: 'downloading', latest: '0.3.0', done: 1_000_000, total: 4_000_000}),
      open: true,
      onAction,
    })
    const bar = one(container, 'UpdateProgress')!
    expect(bar.getAttribute('role')).toBe('progressbar')
    expect(bar.getAttribute('aria-valuenow')).toBe('25')
    expect(one(container, 'UpdateProgressFill')!.style.width).toBe('25%')
    expect(one(container, 'UpdateProgressText')!.textContent).toMatch(/25%\s+1\.0 \/ 3\.8 МБ/)
    expect(buttons(container)).toEqual(['UpdateCancel', 'UpdateClose'])
    await fireEvent.click(one(container, 'UpdateCancel')!)
    expect(onAction).toHaveBeenCalledWith('cancel')
    await rerender({status: st({state: 'downloading', done: 2_000_000, total: -1})})
    expect(bar.hasAttribute('aria-valuenow')).toBe(false)
    expect(one(container, 'UpdateProgressFill')!.classList.contains('unknown')).toBe(true)
    expect(one(container, 'UpdateProgressText')!.textContent!.trim()).toBe('1.9 МБ')
  })

  it('ready: full bar and Restart', async () => {
    const onAction = vi.fn()
    const {container} = render(UpdatePanel, {status: st({state: 'ready', latest: '0.3.0', done: 9, total: 9}), open: true, onAction})
    expect(one(container, 'UpdateProgressFill')!.style.width).toBe('100%')
    await fireEvent.click(one(container, 'UpdateRestart')!)
    expect(onAction).toHaveBeenCalledWith('restart')
  })

  it('error: message and Retry; dev and checking: Close only', async () => {
    const onAction = vi.fn()
    const {container, rerender} = render(UpdatePanel, {status: st({state: 'error', error: 'offline'}), open: true, onAction})
    expect(one(container, 'UpdateValue')!.textContent).toBe('offline')
    await fireEvent.click(one(container, 'UpdateRetry')!)
    expect(onAction).toHaveBeenCalledWith('check')
    await rerender({status: st({state: 'dev', current: 'dev'})})
    expect(one(container, 'UpdateMessage')!.textContent).toContain('Сборка для разработки')
    expect(buttons(container)).toEqual(['UpdateClose'])
    await rerender({status: st({state: 'checking'})})
    expect(buttons(container)).toEqual(['UpdateClose'])
  })

  it('Close calls onClose; text follows the language', async () => {
    const onClose = vi.fn()
    const {container} = render(UpdatePanel, {status: st({state: 'upToDate'}), open: true, onClose})
    await fireEvent.click(one(container, 'UpdateClose')!)
    expect(onClose).toHaveBeenCalledOnce()
    setLanguage('en')
    await vi.waitFor(() => expect(one(container, 'UpdateClose')!.textContent).toBe('Close'))
    expect(one(container, 'UpdateMessage')!.textContent).toContain('You have the latest version:')
    expect(one(container, 'UpdateValue')!.textContent).toBe('v0.2.0')
  })
})
