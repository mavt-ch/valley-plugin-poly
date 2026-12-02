import type { ValleyPluginApi } from '@valley/plugin-sdk'

/**
 * Loading skeletons (2 Dec, on request), drawn in the shape of what they stand for with the surface's own row and card
 * classes. They fade in after a short pause, so an answer from the cache never flashes one, and never pulse.
 */
export const SKELETON_CSS = `
@keyframes poly-skel-in { from { opacity: 0; } to { opacity: 1; } }
.poly-skel-in { animation: poly-skel-in 200ms ease-out 120ms backwards; pointer-events: none; }
.poly-skel { display: block; max-width: 100%; height: 10px; border-radius: 4px; background: var(--hover-bg); }
.poly-skel.inline { display: inline-block; vertical-align: middle; }
.poly-place.poly-skel-row { cursor: default; padding-right: 38px; }
.poly-place.poly-skel-row:hover { background: transparent; }
.poly-skel-row .poly-place-name, .poly-skel-row .poly-place-meta { display: flex; align-items: center; height: 1.35em; }
.poly-card.poly-skel-card .poly-card-body { gap: 8px; }
.poly-skel-heading { padding: 6px 2px 12px; }
.poly-page-title > .poly-skel { margin: 0 auto; }
.elink-row .poly-skel { height: 12px; }
.elink-row .poly-skel.badge { width: 22px; height: 20px; border-radius: 3px; }
.elink-row .poly-skel:last-child { justify-self: end; }
.elink-head .poly-skel { height: 13px; }
.pbx-file.poly-skel-row, .pbx-tile.poly-skel-row { cursor: default; }
.pbx-file.poly-skel-row:hover, .pbx-tile.poly-skel-row:hover { background: transparent; }
.pbx-file.poly-skel-row .pbx-file-date, .pbx-file.poly-skel-row .pbx-file-size { display: flex; justify-content: center; }
.pbx-file.poly-skel-row .poly-skel.icon { width: 16px; height: 16px; }
.pbx-tile.poly-skel-row .poly-skel.icon { width: 44px; height: 44px; border-radius: 6px; }
@container (max-width: 720px) { .pbx-file.poly-skel-row .pbx-file-date.created { display: none; } }
@container (max-width: 520px) { .pbx-file.poly-skel-row .pbx-file-date { display: none; } }
.poly-building-row.poly-skel-row { cursor: default; }
.poly-building-row.poly-skel-row:hover { background: transparent; }
.poly-building-row.poly-skel-row .poly-building-row-meta { gap: 6px; padding: 3px 0; }
/* The map and the 3D stage: the ground with a few blocks of buildings between the streets. */
.poly-skel-map { position: absolute; inset: 0; display: grid; grid-template-columns: 2fr 1fr 3fr 1.5fr; grid-template-rows: 1.5fr 1fr 2fr 1fr; gap: 14px; padding: 14px; box-sizing: border-box; }
.poly-skel-map > .poly-skel { width: auto; height: auto; max-width: none; }
.poly-skel-map > .poly-skel:nth-child(2) { grid-row: span 2; }
.poly-skel-map > .poly-skel:nth-child(5) { grid-column: span 2; }
@media (prefers-reduced-motion: reduce) { .poly-skel-in { animation: none; } }
`

/** The widths a list of skeleton rows cycles through, so the rows do not look stamped. */
const WIDTHS = [62, 48, 74, 55, 68, 42]
export const skeletonWidth = (index: number) => `${WIDTHS[index % WIDTHS.length]}%`

export function createSkeletons(React: ValleyPluginApi['React']) {
  const h = React.createElement
  type Node = ReturnType<typeof h>
  const bar = (width: string | number, extra: { className?: string; height?: number; key?: string | number } = {}): Node =>
    h('span', { key: extra.key, className: `poly-skel${extra.className ? ` ${extra.className}` : ''}`, style: { width, ...(extra.height ? { height: extra.height } : {}) }, 'aria-hidden': true })
  const block = (className: string): Node => h('span', { className: `poly-skel ${className}`, 'aria-hidden': true })
  /** The wrapper that names what is loading; `className` is the surface's own list or grid. */
  const region = (label: string, className: string, children: Node[]): Node =>
    h('div', { className: `${className} poly-skel-in`.trim(), role: 'status', 'aria-busy': true, 'aria-label': label }, ...children)
  const times = (count: number, draw: (index: number) => Node): Node[] => Array.from({ length: count }, (_, index) => draw(index))

  return {
    bar, region,
    /** Menu plan sidebar: place rows with name, count and location. */
    places: (label: string, count: number): Node => region(label, '', times(count, index => h('div', { key: index, className: 'poly-place poly-skel-row' },
      h('span', { className: 'poly-place-name' }, bar(skeletonWidth(index), { height: 12 })), bar(48), h('span', { className: 'poly-place-meta' }, bar(skeletonWidth(index + 2)))))),
    /** Menu plan page: dish cards. */
    cards: (label: string, count: number): Node => region(label, 'poly-cards', times(count, index => h('div', { key: index, className: 'poly-card poly-skel-card' },
      h('span', { className: 'poly-card-image' }), h('span', { className: 'poly-card-body' }, bar('40%'), bar(skeletonWidth(index), { height: 14 }), bar('100%'), bar('70%'))))),
    /** eLink: one direction's heading and departures; `arrival` adds the page's column. */
    departures: (label: string, className: string, groups: number, rows: number, arrival: boolean): Node => region(label, className, times(groups, group => h('section', { key: group, className: 'elink-group' },
      h('div', { className: 'elink-head' }, h('span', { className: 'elink-title' }, bar('60%')), bar(76)),
      arrival ? h('div', { className: 'elink-route' }, bar('80%')) : null,
      ...times(rows, index => h('div', { key: index, className: 'elink-row' }, block('badge'), bar(skeletonWidth(index)), bar(36), arrival ? bar(44) : null, bar(22)))))),
    /** Polybox: a folder's entries as list rows or grid tiles. */
    files: (label: string, count: number): Node => region(label, '', times(count, index => h('div', { key: index, className: 'pbx-file poly-skel-row' },
      block('icon'), bar(skeletonWidth(index), { height: 12 }), h('span', { className: 'pbx-file-date created' }, bar(84)), h('span', { className: 'pbx-file-date modified' }, bar(84)), h('span', { className: 'pbx-file-size' }, bar(44))))),
    tiles: (label: string, count: number): Node => region(label, 'pbx-grid', times(count, index => h('div', { key: index, className: 'pbx-tile poly-skel-row' },
      h('span', { className: 'pbx-tile-icon' }, block('icon')), bar(skeletonWidth(index)), bar(44)))),
    /** Campus sidebar: found rooms. */
    rooms: (label: string, count: number): Node => region(label, '', times(count, index => h('div', { key: index, className: 'poly-building-row poly-skel-row' },
      bar(15, { height: 15 }), h('span', { className: 'poly-building-row-meta' }, bar(64), bar(skeletonWidth(index)))))),
    /** The right sidebar's facts. */
    facts: (label: string, count: number): Node => region(label, 'z3d-facts', times(count, index => h(React.Fragment, { key: index }, bar(64), h('span', { style: { display: 'grid', justifyItems: 'end' } }, bar(skeletonWidth(index)))))),
    /** The 2D map and the 3D stage. */
    map: (label: string): Node => region(label, 'poly-skel-map', times(13, index => h('span', { key: index, className: 'poly-skel', 'aria-hidden': true }))),
  }
}
