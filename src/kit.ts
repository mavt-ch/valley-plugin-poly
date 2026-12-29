import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { pageOf, subscribeRoot } from './root'
import { shownOf } from './shown'

/** An icon's paths on the 24 grid, stroke 1.75. */
export type Shapes = string[]
export const LEFT: Shapes = ['M15 6l-6 6 6 6']
export const RIGHT: Shapes = ['M9 6l6 6-6 6']
export const REFRESH: Shapes = ['M20 11a8 8 0 0 0-14.9-3.9L4 8.5', 'M4 4v4.5h4.5', 'M4 13a8 8 0 0 0 14.9 3.9l1.1-1.4', 'M20 20v-4.5h-4.5']
export const OPEN: Shapes = ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5']
export const TAB: Shapes = ['M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M4 9h16', 'M10 4v5']
export const SEARCH: Shapes = ['M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13', 'M20 20l-4.8-4.8']
export const CLOSE: Shapes = ['M6 6l12 12', 'M18 6L6 18']
/** A pen (rename; the Zukunftsblog's tag adds a line). */
export const PEN: Shapes = ['M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16z', 'M13.5 6.5l4 4']
/** An icon as data, for what Valley draws itself: tabs and headers. */
export const iconVisual = (shapes: Shapes, filled = false) => ({
  kind: 'icon' as const,
  src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${filled ? 'black' : 'none'}" stroke="black" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${shapes.map(d => `<path d="${d}"/>`).join('')}</svg>`)}`
})

/** `template` with its `{name}` places filled in. */
export const fill = (template: string, values: Record<string, string | number>): string =>
  Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, String(value)), template)

const dateFormats = new Map<string, Intl.DateTimeFormat>()
const numberFormats = new Map<string, Intl.NumberFormat>()
const collators = new Map<string, Intl.Collator>()
/** Building a formatter costs far more than formatting with it, so each combination is built once. */
function shared<T>(cache: Map<string, T>, locale: string | undefined, options: object, build: () => T): T {
  const key = `${locale ?? ''}|${JSON.stringify(options)}`
  let value = cache.get(key)
  if (!value) cache.set(key, value = build())
  return value
}
/** A formatter in the computer's own time zone is built again when that changes. */
export const dateFormat = (locale: string, options: Intl.DateTimeFormatOptions) =>
  shared(dateFormats, locale, options.timeZone ? options : { ...options, offset: new Date().getTimezoneOffset() }, () => new Intl.DateTimeFormat(locale, options))
export const numberFormat = (locale: string, options: Intl.NumberFormatOptions) => shared(numberFormats, locale, options, () => new Intl.NumberFormat(locale, options))
export const collator = (locale?: string, options: Intl.CollatorOptions = {}) => shared(collators, locale, options, () => new Intl.Collator(locale, options))

/** The words for a backend error: `<prefix>.<code>`, else `<prefix>.serviceError`. */
export const errorText = (t: (key: string) => string, prefix: string) => (error: unknown): string => {
  const key = `${prefix}.${error instanceof Error ? error.message : ''}`
  const text = t(key)
  return text === key ? t(`${prefix}.serviceError`) : text
}

/** What every feature's surfaces share. */
export function createKit(api: ValleyPluginApi) {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>

  const Icon = React.memo(({ shapes, filled }: { shapes: Shapes; filled?: boolean }): Node => h('svg', { viewBox: '0 0 24 24', fill: filled ? 'currentColor' : 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    ...shapes.map(d => h('path', { key: d, d }))))

  /** Renders again on every language change, and on a settings change when what `read` answers is another than at the last render. */
  function useSettings<T>(read: () => T): T {
    const [, setTick] = React.useState(0)
    const held = React.useRef<{ key: string; value: T } | null>(null)
    const value = read()
    const key = JSON.stringify(value)
    if (held.current?.key !== key) held.current = { key, value }
    const latest = React.useRef(read)
    latest.current = read
    React.useEffect(() => {
      const bump = () => setTick(tick => tick + 1)
      const offs = [api.ui.onLanguageChanged(bump), shownOf(api).subscribe(() => { if (JSON.stringify(latest.current()) !== held.current?.key) bump() })]
      return () => { for (const off of offs) off() }
    }, [])
    return held.current.value
  }

  /** The Refresh button's count (0 reads from the cache) and its short spin. */
  function useRefresh() {
    const [revision, setRevision] = React.useState(0)
    const [refreshing, setRefreshing] = React.useState(false)
    const refresh = () => { setRefreshing(true); setRevision(value => value + 1); setTimeout(() => setRefreshing(false), 600) }
    return { revision, refreshing, refresh }
  }

  /** True once the element has come near the visible part of its own window. */
  function useVisible(ref: { current: HTMLElement | null }): boolean {
    const [visible, setVisible] = React.useState(false)
    React.useEffect(() => {
      const element = ref.current
      const View = element?.ownerDocument.defaultView?.IntersectionObserver
      if (!element || visible) return
      if (!View) { setVisible(true); return }
      const observer = new View(entries => { if (entries.at(-1)?.isIntersecting) { setVisible(true); observer.disconnect() } }, { rootMargin: '300px' })
      observer.observe(element)
      return () => observer.disconnect()
    }, [visible])
    return visible
  }

  /** This plugin's page in the focused workspace tab, followed live. */
  function useActiveInstance(): string | undefined {
    const read = () => { const tab = api.getState().activePluginTab; return tab?.pluginId === api.pluginId ? pageOf(tab.instanceId) : undefined }
    const [instance, setInstance] = React.useState(read)
    React.useEffect(() => {
      const follow = () => setInstance(read())
      const offs = [api.subscribe(follow), subscribeRoot(follow)]
      return () => { for (const off of offs) off() }
    }, [])
    return instance
  }

  return { Icon, useSettings, useRefresh, useVisible, useActiveInstance }
}
