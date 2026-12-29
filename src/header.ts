import type { PluginHeader, PluginHeaderAction, ValleyPluginApi } from '@valley/plugin-sdk'
import { REFRESH, iconVisual } from './kit'

/** What a mounted page adds to its header; the title or path comes from `src/pages.ts`. */
export type PageBar = Pick<PluginHeader, 'title' | 'actions' | 'status'>
type Point = { x: number; y: number }
type Press = (id: string, anchor: Point) => void | Promise<void>

const bars = new Map<string, { owner: object; text: string; bar: PageBar; press: Press }>()
const listeners = new Set<() => void>()
const changed = () => { for (const listener of [...listeners]) listener() }
const keyOf = (instanceId: string | undefined) => instanceId ?? ''

export const barOf = (instanceId: string | undefined): PageBar => bars.get(keyOf(instanceId))?.bar ?? {}
export const pressBar = async (instanceId: string | undefined, id: string, anchor: Point): Promise<void> => { await bars.get(keyOf(instanceId))?.press(id, anchor) }
export function subscribeBars(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const refreshAction = (label: string, busy: boolean): PluginHeaderAction => ({ id: 'refresh', label, icon: iconVisual(REFRESH), busy })

/** Hands a page's part of the header over, and takes it back when the page goes. */
export function createHeader(api: ValleyPluginApi) {
  const React = api.React
  return function useBar(instanceId: string | undefined, bar: PageBar, press: Press): void {
    const owner = React.useRef<object>({}).current
    React.useLayoutEffect(() => {
      const text = JSON.stringify(bar)
      const before = bars.get(keyOf(instanceId))?.text
      bars.set(keyOf(instanceId), { owner, text, bar, press })
      if (before !== text) changed()
    })
    React.useLayoutEffect(() => () => { if (bars.get(keyOf(instanceId))?.owner === owner) { bars.delete(keyOf(instanceId)); changed() } }, [instanceId])
  }
}
