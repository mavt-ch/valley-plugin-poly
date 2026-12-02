import { WORKSPACE_DETAILS_V1, type ValleyPluginApi, type WorkspaceDetailValue, type WorkspaceDetailsProvider } from '@valley/plugin-sdk'
import { isCampusInstance, readSelection, type Selection } from '../campus/store'
import { uiText } from './localization'
import { getState, subscribe, type CityState } from './store'
import { formatDate, formatMetres, formatNumber } from './format'

export const FOOTER_ITEMS = ['building', 'tiles', 'buildings', 'date'] as const
export const FOOTER_DEFAULTS = ['building', 'tiles']

/**
 * The details of the open page (2 Dec, on request): nothing outside the campus map; on it the building, the clicked LoD2
 * building in 3D or else the selected ETH building; the 3D model's facts only while it shows 3D. The list to choose from stays the same.
 */
export function footerItems(state: CityState, instanceId: string | undefined, selection: Selection): Record<string, WorkspaceDetailValue> {
  const items: Record<string, WorkspaceDetailValue> = Object.fromEntries(FOOTER_ITEMS.map(id => [id, { available: false }]))
  if (!isCampusInstance(instanceId)) return items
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

export function registerFooter(api: ValleyPluginApi): () => void {
  let revision = 0
  const provider: WorkspaceDetailsProvider = {
    id: 'poly.city.details',
    label: 'Campus map',
    labelKey: 'campusMap.title',
    pluginViews: true,
    items: FOOTER_ITEMS.map(id => ({ id, label: uiText(`footer.${id}`), labelKey: `city.footer.${id}`, kind: 'text' as const })),
    defaultItems: [...FOOTER_DEFAULTS],
    subscribe: listener => {
      const changed = () => { revision++; listener() }
      const offs = [subscribe(changed), api.settings.subscribe(changed)]
      return () => { for (const off of offs) off() }
    },
    getSnapshot: context => ({ items: footerItems(getState(), context.instanceId, readSelection(api.settings.get())), revision: String(revision) }),
  }
  return api.interop.extensions.provide(WORKSPACE_DETAILS_V1, provider)
}
