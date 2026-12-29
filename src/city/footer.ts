import type { WorkspaceDetailValue } from '@valley/plugin-sdk'
import { isCampusInstance, type Selection } from '../campus/store'
import { uiText } from './localization'
import type { CityState } from './store'
import { formatDate, formatMetres, formatNumber } from './format'

/** The items `ui.footerDetails` declares in config.json. */
export const FOOTER_ITEMS = ['building', 'tiles', 'buildings', 'date'] as const

/**
 * The details of the open page (2 Dec, on request): nothing outside the campus map; on it the building, the clicked LoD2
 * building in 3D or else the selected ETH building; the 3D model's facts only while it shows 3D. The list to choose from stays the same.
 */
export function footerItems(state: CityState, page: string, selection: Selection): Record<string, WorkspaceDetailValue> {
  const items: Record<string, WorkspaceDetailValue> = Object.fromEntries(FOOTER_ITEMS.map(id => [id, { available: false }]))
  if (!isCampusInstance(page)) return items
  const index = selection.view === '3d' ? state.index : null
  const clicked = selection.view === '3d' ? state.selected : null
  if (clicked) items.building = { text: `${uiText('footer.building')} · ${clicked.egid ?? '—'} · ${formatMetres(clicked.height)}` }
  else if (selection.building) items.building = { text: `${uiText('footer.building')} · ${[selection.building.code, selection.building.street].filter(Boolean).join(' · ')}` }
  if (index) {
    items.tiles = { text: `${uiText('footer.tiles')} · ${formatNumber(state.loadedTiles)} / ${formatNumber(index.stats.tiles)}` }
    items.buildings = { text: `${uiText('footer.buildings')} · ${formatNumber(index.stats.buildings)}` }
    items.date = { text: `${uiText('footer.date')} · ${formatDate(index.source.date)}` }
  }
  return items
}
