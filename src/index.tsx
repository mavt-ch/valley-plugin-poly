import type { PluginPageViewProps, PluginSegmentViewProps, ValleyPluginApi, ValleyPluginModule } from '@valley/plugin-sdk'
import { VIEWS_CSS, createPolyViews } from './views'
import { React, initRuntime } from './city/runtime'
import { initLocalization } from './city/localization'
import { injectStyles } from './city/styles'
import { readSettings } from './city/store'
import { CityProperties } from './city/Panel'
import { openCampus } from './campus/store'
import { CAMPUS_CSS } from './campus/styles'
import { BuildingProperties } from './campus/properties'
import { ELINK_CSS } from './elink/views'
import { NEWS_CSS } from './news/views'
import { POLYBOX_CSS } from './polybox/views'
import { INFO_CSS } from './info'
import { registerPages } from './pages'
import { pageOf, subscribeRoot } from './root'
import { SKELETON_CSS } from './skeleton'
import { SETTINGS_CSS, createSettings } from './settings'
import en from '../locales/en.json'
import de from '../locales/de.json'
import es from '../locales/es.json'
import fr from '../locales/fr.json'
import zh from '../locales/zh-CN.json'

let valley: ValleyPluginApi
let views: ReturnType<typeof createPolyViews>
let Settings: ReturnType<typeof createSettings>
let pages: ReturnType<typeof registerPages>
const t = (key: string) => { const result = valley.ui.t(key); return result === key ? (en as Record<string, string>)[key] ?? key : result }

/** The page a tab shows; one without an instance can turn to another page. */
function usePage(instanceId: string | undefined): string {
  const [, setTick] = React.useState(0)
  React.useEffect(() => subscribeRoot(() => setTick(value => value + 1)), [])
  return pageOf(instanceId)
}

/** The views `ui.views` in config.json names. */
export function PanelView() { return <views.Panel /> }
export function PageView({ instanceId, surfaceId }: PluginPageViewProps) {
  const page = usePage(instanceId)
  React.useEffect(() => pages.publish(instanceId, surfaceId), [instanceId, surfaceId])
  return <views.Page instanceId={instanceId} page={page} />
}
export function SettingsView() { return <Settings /> }
/** Poly's Info tab in Properties (2 Dec, on request): the facts of the open page, in place of Valley's own Info. */
export function InfoView({ subject }: PluginSegmentViewProps) {
  const page = usePage(subject.tab?.instanceId ?? subject.subject?.instanceId)
  return <views.Info key={page} page={page} />
}
export function BuildingView() { return <BuildingProperties /> }
export function CityView() { return <CityProperties /> }

/** The command `open`. */
export function openCommand(): { shown: boolean } { openCampus(t('campusMap.title')); return { shown: true } }

/**
 * Poly: ETH and UZH in Valley. One left-sidebar panel (Icon Rail) with five tabs: the eLink shuttle,
 * the menu plan of ETH Zentrum, ETH Hönggerberg and the UZH outlets, the campus map (ETH's buildings
 * in 2D and in the Stadt Zürich 3D model), ETH News and the user's Polybox links; one page shows a place's menus or, with instance
 * `elink`, the eLink timetable of the day, with instance `campus` the campus map, with `news` the news
 * feed, with `news:<article>` one article and with `polybox` the table of subjects and Polybox links.
 */
export function register(api: ValleyPluginApi) {
  valley = api
  const offCatalogs = api.ui.registerCatalogs({ en, de, es, fr, 'zh-CN': zh })
  initRuntime(api)
  initLocalization(api)
  const disposeCityStyles = injectStyles()
  const style = document.createElement('style')
  style.id = 'poly-styles'
  style.textContent = VIEWS_CSS + CAMPUS_CSS + ELINK_CSS + NEWS_CSS + POLYBOX_CSS + SKELETON_CSS + INFO_CSS + SETTINGS_CSS
  document.getElementById(style.id)?.remove()
  document.head.appendChild(style)
  readSettings()
  const offSettings = api.settings.subscribe(readSettings)
  views = createPolyViews(api, { t })
  Settings = createSettings(api, t)
  pages = registerPages(api, t, views.polybox)
  return () => {
    pages.off()
    offSettings()
    offCatalogs()
    disposeCityStyles()
    style.remove()
  }
}
const plugin: ValleyPluginModule = { register }
export default plugin
