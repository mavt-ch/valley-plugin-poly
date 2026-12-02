import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { collator, createKit, dateFormat, errorText, fill, numberFormat } from '../src/kit'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('shared kit', () => {
  it('renders again for the settings a surface reads and for the language, not for other settings', () => {
    const { api } = createMockValleyApi()
    const settings: Record<string, unknown> = { day: '2026-12-02', camera: 1 }
    const listeners = new Set<() => void>()
    let language = () => {}
    api.settings.get = () => settings
    api.settings.subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
    api.ui.onLanguageChanged = ((listener: () => void) => { language = listener; return () => {} }) as typeof api.ui.onLanguageChanged
    const set = (key: string, value: unknown) => act(() => { settings[key] = value; for (const listener of [...listeners]) listener() })
    const { useSettings } = createKit(api)
    const seen: { day: unknown }[] = []
    const Probe = () => { seen.push(useSettings(() => ({ day: settings.day }))); return null }
    const view = render(api.React.createElement(Probe))
    expect(seen).toHaveLength(1)
    set('camera', 2)
    expect(seen).toHaveLength(1)
    set('day', '2026-12-03')
    expect(seen.at(-1)).toEqual({ day: '2026-12-03' })
    const renders = seen.length
    act(() => language())
    expect(seen).toHaveLength(renders + 1)
    // The value keeps its identity while what it says is the same.
    expect(seen.at(-1)).toBe(seen.at(-2))
    view.unmount()
    expect(listeners.size).toBe(0)
  })

  it('builds each formatter once and formats like a fresh one', () => {
    const options = { day: 'numeric', month: 'short', timeZone: 'UTC' } as const
    expect(dateFormat('de', options)).toBe(dateFormat('de', { ...options }))
    expect(dateFormat('en', options)).not.toBe(dateFormat('de', options))
    const day = new Date('2026-12-02T10:00:00Z')
    for (const locale of ['en', 'de', 'fr', 'es', 'zh-CN']) {
      expect(dateFormat(locale, options).format(day)).toBe(new Intl.DateTimeFormat(locale, options).format(day))
      expect(numberFormat(locale, { maximumFractionDigits: 1 }).format(1234.56)).toBe(new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(1234.56))
      for (const [a, b] of [['Äpfel', 'Zug'], ['a', 'B'], ['é', 'e']]) expect(Math.sign(collator(locale).compare(a, b))).toBe(Math.sign(a.localeCompare(b, locale)))
    }
  })

  it('builds a formatter of the local time zone again when that zone changes', () => {
    const zone = vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-60)
    const before = dateFormat('en', { hour: '2-digit' })
    zone.mockReturnValue(300)
    expect(dateFormat('en', { hour: '2-digit' })).not.toBe(before)
  })

  it('fills templates and names errors', () => {
    expect(fill('{a} of {b}', { a: 1, b: 'two' })).toBe('1 of two')
    const words = (key: string) => ({ 'x.notFound': 'Missing', 'x.serviceError': 'Failed' } as Record<string, string>)[key] ?? key
    expect(errorText(words, 'x')(new Error('notFound'))).toBe('Missing')
    expect(errorText(words, 'x')(new Error('other'))).toBe('Failed')
    expect(errorText(words, 'x')('text')).toBe('Failed')
  })
})
