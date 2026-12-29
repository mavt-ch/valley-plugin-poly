import type { ValleyPluginApi } from '@valley/plugin-sdk'

type Key = 'building' | 'level' | 'newsFeed'
type Values = Partial<Record<Key, string>>
type Settings = Record<string, unknown>

/**
 * What the pages show of the choices the settings keep: the building, its floor and the news feed. A person's choice is
 * shown at once and saved; a step back or forward only shows its choice, and the saved one stays.
 */
export interface Shown {
  /** The settings, with what the pages show in place of what is saved. */
  read(): Settings
  choose(values: Values): void
  show(values: Values): void
  /** Hears of every settings change too. */
  subscribe(listener: () => void): () => void
}

const stores = new WeakMap<ValleyPluginApi, Shown>()

export function shownOf(api: ValleyPluginApi): Shown {
  const known = stores.get(api)
  if (known) return known
  /** `saved`: the setting when `value` came up. Once it is another, it was changed elsewhere and counts again. */
  const held = new Map<Key, { value: string; saved: unknown }>()
  const writing = new Map<Key, number>()
  const listeners = new Set<() => void>()
  const hold = (values: Values) => {
    const settings = api.settings.get()
    for (const [key, value] of Object.entries(values) as [Key, string][]) held.set(key, { value, saved: settings[key] })
    for (const listener of [...listeners]) listener()
  }
  const store: Shown = {
    read: () => {
      const settings = { ...api.settings.get() } as Settings
      for (const [key, { value, saved }] of held) {
        if (settings[key] === saved || writing.get(key)) settings[key] = value
        else held.delete(key)
      }
      return settings
    },
    choose: values => {
      const keys = Object.keys(values) as Key[]
      for (const key of keys) writing.set(key, (writing.get(key) ?? 0) + 1)
      hold(values)
      for (const key of keys) {
        const settled = () => {
          writing.set(key, writing.get(key)! - 1)
          const entry = held.get(key)
          if (entry && !writing.get(key)) entry.saved = api.settings.get()[key]
        }
        Promise.resolve(api.settings.set(key, values[key]!)).then(settled, settled)
      }
    },
    show: hold,
    subscribe: listener => {
      listeners.add(listener)
      const off = api.settings.subscribe(listener)
      return () => { listeners.delete(listener); off() }
    }
  }
  stores.set(api, store)
  return store
}
