import {cleanup, fireEvent, render} from '@testing-library/svelte'
import {afterEach, describe, expect, it, vi} from 'vitest'
import ObsWindow from './ObsWindow.svelte'
import {OBS_DEFAULT, type ObsStatus} from '../lib/obs'
import {language} from '../lib/i18n'

const el = (c: HTMLElement, name: string) => c.querySelector(`[data-el="${name}"]`) as HTMLElement
const running: ObsStatus = {state: 'running', host: '127.0.0.1', port: 4800, url: 'http://127.0.0.1:4800/', error: ''}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  language.set('ru')
})

describe('ObsWindow', () => {
  it('shows the stopped status, port and URL by default', () => {
    language.set('en')
    const {container} = render(ObsWindow)
    expect(el(container, 'ObsStatus').dataset.state).toBe('stopped')
    expect(el(container, 'ObsStatus').textContent).toContain('Off')
    expect(el(container, 'ObsStatus').dataset.tooltip).toBe('PORT_OBS_STATUS_STOPPED')
    expect(el(container, 'ObsPort').querySelector('input')!.value).toBe('4747')
    expect(el(container, 'ObsUrl').textContent).toBe(OBS_DEFAULT.url)
    expect(el(container, 'ObsToggle').getAttribute('aria-pressed')).toBe('false')
    expect(el(container, 'ObsError')).toBeNull()
  })

  it('toggle shows on and calls back', async () => {
    const onToggle = vi.fn()
    const {container} = render(ObsWindow, {enabled: true, status: running, onToggle})
    const off = render(ObsWindow).container
    expect(el(container, 'ObsToggle').getAttribute('aria-pressed')).toBe('true')
    expect(el(container, 'ObsToggle').querySelector('img')!.src).not.toBe(el(off, 'ObsToggle').querySelector('img')!.src)
    expect(el(container, 'ObsStatusDot').style.background).not.toBe(el(off, 'ObsStatusDot').style.background)
    await fireEvent.click(el(container, 'ObsToggle'))
    expect(onToggle).toHaveBeenCalledOnce()
  })

  it('error: red dot, the message as tooltip and text', () => {
    const msg = 'overlay listen 127.0.0.1:4800: address already in use'
    const {container} = render(ObsWindow, {status: {...running, state: 'error', error: msg}})
    const s = el(container, 'ObsStatus')
    expect(s.dataset.state).toBe('error')
    expect(s.dataset.tooltipText).toBe(msg)
    expect(s.dataset.tooltip).toBeUndefined()
    expect(el(container, 'ObsError').textContent).toBe(msg)
  })

  it('port: sends a valid changed port on Enter, not while typing', async () => {
    const onPort = vi.fn()
    const {container} = render(ObsWindow, {status: running, onPort})
    const input = el(container, 'ObsPort').querySelector('input')!
    await fireEvent.input(input, {target: {value: '50x00'}})
    expect(input.value).toBe('5000')
    expect(onPort).not.toHaveBeenCalled()
    await fireEvent.keyDown(input, {key: 'Enter'})
    input.blur()
    await fireEvent.blur(input)
    expect(onPort).toHaveBeenCalledWith(5000)
    expect(onPort).toHaveBeenCalledOnce()
  })

  it('port: an invalid one turns red and is dropped on blur', async () => {
    const onPort = vi.fn()
    const {container} = render(ObsWindow, {status: running, onPort})
    const input = el(container, 'ObsPort').querySelector('input')!
    await fireEvent.input(input, {target: {value: '80'}})
    expect(el(container, 'ObsPort').hasAttribute('data-invalid')).toBe(true)
    expect(input.getAttribute('aria-invalid')).toBe('true')
    await fireEvent.blur(input)
    expect(onPort).not.toHaveBeenCalled()
    expect(input.value).toBe('4800')
    expect(el(container, 'ObsPort').hasAttribute('data-invalid')).toBe(false)
  })

  it('copy: "Copied" for a moment after success, nothing on failure', async () => {
    vi.useFakeTimers()
    const onCopy = vi.fn(() => Promise.resolve(true))
    const {container} = render(ObsWindow, {status: running, onCopy})
    await fireEvent.click(el(container, 'CopyUrl'))
    await vi.waitFor(() => expect(el(container, 'ObsCopied')).not.toBeNull())
    await vi.advanceTimersByTimeAsync(1600)
    expect(el(container, 'ObsCopied')).toBeNull()
    onCopy.mockResolvedValueOnce(false)
    await fireEvent.click(el(container, 'CopyUrl'))
    await vi.advanceTimersByTimeAsync(0)
    expect(el(container, 'ObsCopied')).toBeNull()
  })

  it('preview: the page with sound off while running, else the placeholder', async () => {
    language.set('en')
    const {container, rerender} = render(ObsWindow, {status: running})
    const frame = el(container, 'ObsPreviewFrame') as HTMLIFrameElement
    expect(frame.getAttribute('src')).toBe('http://127.0.0.1:4800/?sound=0')
    expect(frame.title).toBe('OBS page preview')
    expect(frame.tabIndex).toBe(-1)
    expect(el(container, 'ObsPreviewOff')).toBeNull()
    const box = el(container, 'ObsPreview')
    expect([box.style.top, box.style.width]).toEqual(['272px', '404px'])
    expect(parseFloat(box.style.height)).toBeCloseTo((404 * 1040) / 1386, 3)

    for (const props of [{status: OBS_DEFAULT}, {status: {...running, state: 'error' as const, error: 'busy'}}, {status: running, open: false}]) {
      await rerender(props)
      expect(el(container, 'ObsPreviewFrame'), JSON.stringify(props)).toBeNull()
      expect(el(container, 'ObsPreviewOff').textContent!.trim()).toBe(
        'The preview shows here while the OBS page is running',
      )
      expect(el(container, 'ObsPreviewBorder')).not.toBeNull()
    }
    await rerender({status: running, open: true})
    expect(el(container, 'ObsPreviewFrame')).not.toBeNull()
  })
})
