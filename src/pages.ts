import { provideBookmarkSurface, type InteropValueSchema, type PluginSurfaceSnapshot, type ValleyPluginApi } from '@valley/plugin-sdk'
import { addressOf, buildingOf } from './campus/data'
import { getCampus, isCampusInstance, readSelection, updateCampus } from './campus/store'
import { isElinkInstance } from './elink/model'
import { articleOf, isNewsInstance, newsSourceOf } from './news/model'
import { MENU_INSTANCE, placeOf } from './model'
import { folderOf, isPolyboxInstance, isSharePath, subjectOf } from './polybox/model'
import { subscribeTitles, titleOfTab } from './titles'
import { MODES, MODE_ICONS, modeTitleKey, type Mode } from './views'

/** The feature a page instance belongs to (the same choice as `Page`). */
export const featureOf = (instanceId: string | undefined): Mode =>
  isElinkInstance(instanceId) ? 'elink' : isCampusInstance(instanceId) ? 'campus' : isNewsInstance(instanceId) ? 'news' : isPolyboxInstance(instanceId) ? 'polybox' : 'menu'

/** The feature's sidebar glyph as the tab's icon. */
const visuals = Object.fromEntries(MODES.map(mode => [mode, {
  kind: 'icon' as const,
  src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${MODE_ICONS[mode].map(d => `<path d="${d}"/>`).join('')}</svg>`)}`
}])) as Record<Mode, { kind: 'icon'; src: string }>

// A state key named `path` is a realm path to Valley's bookmarks, so a share's folder is `folder`.
const text = { type: 'string' } as const
const stateSchema = {
  type: 'object',
  properties: { page: text, campus: text, building: text, level: text, view: text, feed: text, folder: text, file: text },
  required: ['page'],
  additionalProperties: false
} satisfies InteropValueSchema

export interface PolyboxPages {
  subscribe(listener: () => void): () => void
  /** The folder a subject's page shows. */
  pathOf(token: string): string
  showFolder(token: string, path: string): void
  /** Opens a share's file in Valley's viewer, kept first; rejects when it cannot be shown. */
  openFile(token: string, path: string): Promise<void>
  controllerOf(token: string): PluginSurfaceSnapshot['navigation']
}

const NO_STEPS = { canGoBack: false, canGoForward: false, goBack: () => {}, goForward: () => {} }

/**
 * Every Poly page as a host surface (2 Dec, on request): the ⋯ menu's Copy link and Save bookmark keep what the page shows,
 * and its tab wears the feature's icon. Valley restores a page's state in the background when its tab loads again; what the
 * pages share lives in settings, so only a subject's folder is taken from it then.
 */
export function registerPages(api: ValleyPluginApi, t: (key: string) => string, polybox: PolyboxPages): () => void {
  const stateOf = (instanceId: string | undefined): PluginSurfaceSnapshot['view'] => {
    const settings = api.settings.get()
    const page = instanceId ?? MENU_INSTANCE
    const feature = featureOf(instanceId)
    if (feature === 'campus') {
      const selection = readSelection(settings)
      return { page, view: selection.view, ...(selection.building ? { building: selection.building.code } : {}), ...(selection.level ? { level: selection.level } : {}) }
    }
    if (feature === 'news') return articleOf(instanceId) ? { page } : { page, feed: newsSourceOf(settings.newsFeed) }
    const token = subjectOf(instanceId)
    if (token) return { page, folder: polybox.pathOf(token) }
    return feature === 'menu' && !placeOf(instanceId) && typeof settings.campus === 'string' ? { page, campus: settings.campus } : { page }
  }
  const titleOf = (instanceId: string | undefined): string => {
    const feature = featureOf(instanceId)
    if (feature === 'campus') {
      const { building } = readSelection(api.settings.get())
      return building ? `${building.code} · ${addressOf(building)}` : t(modeTitleKey(feature))
    }
    if (feature === 'news' && !articleOf(instanceId)) { const source = newsSourceOf(api.settings.get().newsFeed); return t(source === 'saved' ? 'news.saved.title' : `news.feed.${source}`) }
    return titleOfTab(instanceId) || t(modeTitleKey(feature))
  }
  const description = (instanceId: string | undefined) => `${t('manifest.name')} · ${t(modeTitleKey(featureOf(instanceId)))}`
  const validate = (state: Record<string, unknown>) => typeof state.page === 'string' && (state.building === undefined || buildingOf(state.building) !== null) && (state.folder === undefined || isSharePath(state.folder)) && (state.file === undefined || isSharePath(state.file) && state.file !== '' && subjectOf(state.page) !== null)
  return provideBookmarkSurface(api, {
    id: 'poly.main_workspace',
    surface: 'main_workspace',
    subscribe: listener => {
      const offs = [subscribeTitles(listener), api.settings.subscribe(listener), api.ui.onLanguageChanged(listener), polybox.subscribe(listener)]
      return () => { for (const off of offs) off() }
    },
    getSnapshot: (instanceId?: string): PluginSurfaceSnapshot => {
      const token = subjectOf(instanceId)
      return {
        title: titleOf(instanceId),
        visual: visuals[featureOf(instanceId)],
        view: stateOf(instanceId),
        // Polybox steps through its folders; every other page leaves back and forward to the tab.
        navigation: (token && polybox.controllerOf(token)) || NO_STEPS
      }
    },
    restore: async (state, instanceId, options) => {
      if (!validate(state) || state.page !== (instanceId ?? MENU_INSTANCE)) throw new Error('invalid')
      const token = subjectOf(instanceId)
      if (token) polybox.showFolder(token, typeof state.file === 'string' ? folderOf(state.file) : typeof state.folder === 'string' ? state.folder : '')
      if (options?.background) return
      const feature = featureOf(instanceId)
      const set = (key: string, value: unknown) => { if (api.settings.get()[key] !== value) void api.settings.set(key, value as never) }
      set('mode', feature)
      if (feature === 'campus') {
        const building = typeof state.building === 'string' ? state.building : ''
        set('building', building)
        set('level', typeof state.level === 'string' ? state.level : '')
        set('campusView', state.view === '3d' ? '3d' : 'map')
        updateCampus({ room: null, focus: getCampus().focus + 1, focusOn: building || null })
      }
      if (feature === 'news' && state.feed !== undefined) set('newsFeed', newsSourceOf(state.feed))
      if (feature === 'menu' && typeof state.campus === 'string') set('campus', state.campus)
      if (token && typeof state.file === 'string') await polybox.openFile(token, state.file)
    }
  }, {
    stateSchema,
    validate,
    description: snapshot => description(String(snapshot.view.page))
  })
}
