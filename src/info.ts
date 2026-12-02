import { METADATA_PANEL_SEGMENT_V1, type ValleyPluginApi } from '@valley/plugin-sdk'
import { createSkeletons } from './skeleton'

export const INFO_CSS = `
.poly-info .props-info-row:has(.poly-skel):hover { background: transparent; }
.poly-info .props-info-value a { color: var(--link-color, var(--accent-color)); text-decoration: none; overflow-wrap: anywhere; }
.poly-info .props-info-value a:hover { text-decoration: underline; }
`

/** One fact of the open page: its key, its label and what it says; a fact without a value is left out. */
export type InfoRow = [key: string, label: string, value: unknown]
export type InfoProps = { instanceId?: string }

/** Draws the Info tab's facts like the host's Info rows. */
export function createInfo(api: ValleyPluginApi) {
  const React = api.React
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const skeleton = createSkeletons(React)
  const row = (key: string, label: Node | string, value: unknown): Node => h('div', { key, className: 'props-info-row', 'data-info': key },
    h('dt', { className: 'props-info-key' }, label), h('dd', { className: 'props-info-value' }, value as Node))
  const body = (children: (Node | null)[], label?: string): Node => h('div', { className: 'right-panel-body props-info poly-info' },
    h('dl', label ? { className: 'props-info-table poly-skel-in', role: 'status', 'aria-busy': true, 'aria-label': label } : { className: 'props-info-table' }, ...children))
  return {
    rows: (facts: InfoRow[]): Node => body(facts.filter(([, , value]) => value !== null && value !== undefined && value !== '').map(([key, label, value]) => row(key, label, value))),
    loading: (label: string): Node => body(Array.from({ length: 5 }, (_, index) => row(String(index), skeleton.bar(56), skeleton.bar(`${[70, 45, 60, 38, 52][index]}%`))), label),
    note: (text: string): Node => h('p', { className: 'props-info-hint' }, text),
    link: (url: string, text: string): Node => h('a', { href: url, title: url, onClick: (event: MouseEvent) => { event.preventDefault(); void api.links.open(url) } }, text)
  }
}

/**
 * The Properties Info tab of every Poly page (2 Dec, on request): one tab whose facts are those of the open page. It stands
 * in for the host's Info (label `Info`), which keeps its Footer details picker above; the footer's items stay as they are.
 */
export function registerInfo(api: ValleyPluginApi, Info: (props: InfoProps) => ReturnType<ValleyPluginApi['React']['createElement']>): () => void {
  return api.interop.extensions.provide(METADATA_PANEL_SEGMENT_V1, {
    id: 'poly.info', label: 'Info', labelKey: 'info.title', icon: 'info', pluginSurfaces: ['main_workspace'],
    render: ctx => {
      const instanceId = ctx.tab?.instanceId ?? ctx.subject?.instanceId
      return api.React.createElement(Info, { key: instanceId ?? '', instanceId })
    }
  })
}
