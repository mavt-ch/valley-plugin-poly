import { PLUGIN_SURFACE_V1, placeGone, type PluginHeader, type PluginPlace, type PluginSurfaceProvider, type ValleyPluginApi } from '@valley/plugin-sdk'
import { addressOf, buildingOf } from './campus/data'
import { getCampus, isCampusInstance, readSelection, showSelection, updateCampus } from './campus/store'
import { footerItems } from './city/footer'
import { getState as getCity, subscribe as subscribeCity } from './city/store'
import { isElinkInstance } from './elink/model'
import { barOf, pressBar, subscribeBars } from './header'
import { iconVisual } from './kit'
import { articleOf, isNewsInstance, newsSourceOf } from './news/model'
import { MENU_INSTANCE, placeOf } from './model'
import { folderOf, isPolyboxInstance, isSharePath, subjectOf } from './polybox/model'
import { pageOf, showRoot, subscribeRoot } from './root'
import { shownOf } from './shown'
import { forgetTitle, subscribeTitles, titleOfTab } from './titles'
import { MODES, MODE_ICONS, hiddenTabsOf, modeTitleKey, type Mode } from './views'

/** The feature a page belongs to (the same choice as `Page`). */
export const featureOf = (page: string): Mode =>
  isElinkInstance(page) ? 'elink' : isCampusInstance(page) ? 'campus' : isNewsInstance(page) ? 'news' : isPolyboxInstance(page) ? 'polybox' : 'menu'
const isPage = (value: unknown): value is string => typeof value === 'string' && (value === MENU_INSTANCE || placeOf(value) !== null || featureOf(value) !== 'menu')

/** The feature's sidebar glyph as the tab's icon. */
const visuals = Object.fromEntries(MODES.map(mode => [mode, iconVisual(MODE_ICONS[mode])])) as Record<Mode, ReturnType<typeof iconVisual>>

export interface PolyboxPages {
  subscribe(listener: () => void): () => void
  /** The folder a subject's page shows. */
  pathOf(token: string): string
  nameOf(token: string): string
  /** The subject was in the list while the plugin ran and is no longer. */
  removed(token: string): boolean
  showFolder(token: string, path: string): void
  /** Opens a share's file in Valley's viewer, kept first; rejects when it cannot be shown. */
  openFile(token: string, path: string): Promise<void>
}

type State = Record<string, unknown>
const textOf = (value: unknown) => typeof value === 'string' ? value : ''

/**
 * Every Poly page as a host surface (2 Dec, on request): its header, its places for Back and Forward (a page, a subject's
 * folder, a building with its floor, a news feed) and what a link or bookmark keeps of it (`ui.routes` and `ui.bookmarks` in
 * config.json). Valley restores a page's state in the background when its tab loads again; what the pages share lives in
 * settings, so only a subject's folder is taken from it then.
 */
export function registerPages(api: ValleyPluginApi, t: (key: string) => string, polybox: PolyboxPages) {
  const shown = shownOf(api)
  const stateOf = (page: string): State => {
    const settings = shown.read()
    const feature = featureOf(page)
    if (feature === 'campus') {
      const selection = readSelection(settings)
      return { page, view: selection.view, ...(selection.building ? { building: selection.building.code } : {}), ...(selection.level ? { level: selection.level } : {}) }
    }
    if (feature === 'news') return articleOf(page) ? { page } : { page, feed: newsSourceOf(settings.newsFeed) }
    const token = subjectOf(page)
    if (token) return { page, folder: polybox.pathOf(token) }
    return feature === 'menu' && !placeOf(page) && typeof settings.campus === 'string' ? { page, campus: settings.campus } : { page }
  }
  const titleOf = (page: string, instanceId: string | undefined): string => {
    const feature = featureOf(page)
    if (feature === 'campus') {
      const { building } = readSelection()
      return building ? `${building.code} · ${addressOf(building)}` : t(modeTitleKey(feature))
    }
    if (feature === 'news' && !articleOf(page)) { const source = newsSourceOf(shown.read().newsFeed); return t(source === 'saved' ? 'news.saved.title' : `news.feed.${source}`) }
    const token = subjectOf(page)
    return token ? polybox.nameOf(token) : titleOfTab(instanceId) || t(modeTitleKey(feature))
  }
  /** A step of Back and Forward. The menu plan's campus, the day and 2D or 3D belong to the sidebar and are none. */
  const placeFor = (page: string, title: string): PluginPlace => {
    const state = stateOf(page)
    const token = subjectOf(page)
    if (token) {
      const folder = polybox.pathOf(token)
      // The `/` before the folder keeps Valley from taking a share's folder for a renamed realm folder.
      return { key: `${page}/${folder}`, state, title: folder.slice(folder.lastIndexOf('/') + 1) || title }
    }
    if (isCampusInstance(page)) return { key: `${page}:${textOf(state.building)}:${textOf(state.level)}`, state: { page, building: textOf(state.building), level: textOf(state.level) }, title }
    return state.feed === undefined ? { key: page, state: { page }, title } : { key: `${page}:${state.feed}`, state, title }
  }
  const headerOf = (page: string, title: string, instanceId: string | undefined): PluginHeader => {
    const token = subjectOf(page)
    if (!token) return { title, ...barOf(instanceId) }
    const folder = polybox.pathOf(token)
    const parts = folder ? folder.split('/') : []
    return { crumbs: [{ id: '/', label: title }, ...parts.map((label, index) => ({ id: `/${parts.slice(0, index + 1).join('/')}`, label }))], ...barOf(instanceId) }
  }
  const validate = (state: State): state is State & { page: string } => isPage(state.page)
    && (state.building === undefined || state.building === '' || buildingOf(state.building) !== null)
    && (state.folder === undefined || isSharePath(state.folder))
    && (state.file === undefined || isSharePath(state.file) && state.file !== '' && subjectOf(state.page) !== null)
  /** Only a tab without an instance changes its page; every other one shows the page it was opened for. */
  const takePage = (page: string, instanceId: string | undefined): boolean => {
    if (instanceId !== undefined) return page === instanceId
    if (page !== pageOf(undefined)) { forgetTitle(undefined); showRoot(page) }
    return true
  }
  const subscribe = (listener: () => void) => {
    const offs = [subscribeTitles(listener), subscribeRoot(listener), subscribeBars(listener), shown.subscribe(listener), api.ui.onLanguageChanged(listener), polybox.subscribe(listener)]
    return () => { for (const off of offs) off() }
  }
  const provider: PluginSurfaceProvider = {
    id: 'poly.main_workspace',
    surface: 'main_workspace',
    subscribe,
    getSnapshot: instanceId => {
      const page = pageOf(instanceId)
      const title = titleOf(page, instanceId)
      return { title, visual: visuals[featureOf(page)], view: stateOf(page), place: placeFor(page, title), header: headerOf(page, title, instanceId) }
    },
    showPlace: async (state, instanceId) => {
      if (!validate(state)) throw placeGone()
      const token = subjectOf(state.page)
      if (token && polybox.removed(token) || !takePage(state.page, instanceId)) throw placeGone()
      if (token) polybox.showFolder(token, textOf(state.folder))
      else if (isCampusInstance(state.page)) showSelection(textOf(state.building), textOf(state.level))
      else if (state.feed !== undefined) shown.show({ newsFeed: newsSourceOf(state.feed) })
    },
    restore: async (state, instanceId, options) => {
      if (!validate(state) || !takePage(state.page, instanceId)) throw new Error('invalid')
      const token = subjectOf(state.page)
      if (token) polybox.showFolder(token, state.file === undefined ? textOf(state.folder) : folderOf(textOf(state.file)))
      if (options?.background) return
      const feature = featureOf(state.page)
      const set = (key: string, value: string) => { if (api.settings.get()[key] !== value) void api.settings.set(key, value) }
      // A hidden feature is not one the sidebar can stand on.
      if (!hiddenTabsOf(api.settings.get().hiddenTabs).includes(feature)) set('mode', feature)
      if (feature === 'campus') {
        const building = textOf(state.building)
        shown.choose({ building, level: textOf(state.level) })
        set('campusView', state.view === '3d' ? '3d' : 'map')
        updateCampus({ room: null, focus: getCampus().focus + 1, focusOn: building || null })
      }
      if (feature === 'news' && state.feed !== undefined) shown.choose({ newsFeed: newsSourceOf(state.feed) })
      if (feature === 'menu' && typeof state.campus === 'string') set('campus', state.campus)
      if (token && typeof state.file === 'string') await polybox.openFile(token, state.file)
    },
    onHeader: async (event, instanceId) => {
      const token = subjectOf(pageOf(instanceId))
      if (event.part === 'crumb' && token && event.id) polybox.showFolder(token, event.id.slice(1))
      if (event.part === 'action' && event.id) await pressBar(instanceId, event.id, event.anchor ?? { x: 0, y: 0 })
    }
  }
  return {
    off: api.interop.extensions.provide(PLUGIN_SURFACE_V1, provider),
    /** What Valley reads of a mounted page without asking it: the bookmark it would save and its footer details (`ui.published`). */
    publish: (instanceId: string | undefined, surfaceId: string): (() => void) => {
      const sent = new Map<string, string>()
      const set = (key: string, value: unknown) => {
        const text = JSON.stringify(value)
        if (sent.get(key) === text) return
        sent.set(key, text)
        const failed = () => { if (sent.get(key) === text) sent.delete(key) }
        void api.published.set(key, value, surfaceId).then(result => { if (!result.ok) failed() }, failed)
      }
      const send = () => {
        const page = pageOf(instanceId)
        set('page', { title: titleOf(page, instanceId), ...stateOf(page) })
        set('footer', { items: footerItems(getCity(), page, readSelection()) })
      }
      send()
      const offs = [subscribe(send), subscribeCity(send)]
      return () => { for (const off of offs) off() }
    }
  }
}
