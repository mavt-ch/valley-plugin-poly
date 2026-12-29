import type { ValleyPluginApi } from '@valley/plugin-sdk'

const titles = new Map<string, string>()
const listeners = new Set<() => void>()

/** Names a page's tab; the page's bookmark and copied link carry the same name. */
export function titleTab(api: ValleyPluginApi, title: string, instanceId?: string): void {
  api.workspace.setMainTabTitle(title, instanceId)
  const key = instanceId ?? ''
  if (titles.get(key) === title) return
  titles.delete(key)
  titles.set(key, title)
  if (titles.size > 200) titles.delete(titles.keys().next().value!)
  for (const listener of [...listeners]) listener()
}
/** A tab that turns to another page goes without a name until that page gives it one. */
export const forgetTitle = (instanceId?: string) => { titles.delete(instanceId ?? '') }
export const titleOfTab = (instanceId?: string) => titles.get(instanceId ?? '') ?? ''
export function subscribeTitles(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
