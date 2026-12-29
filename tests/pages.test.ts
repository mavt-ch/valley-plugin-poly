import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkPluginPlaces, createMockValleyApi, pluginHeaderBar } from '@valley/plugin-testkit'
import { PLACE_GONE, PLUGIN_SURFACE_V1, isUiVisual, type PluginSurfaceProvider } from '@valley/plugin-sdk'
import { initRuntime } from '../src/city/runtime'
import { initLocalization } from '../src/city/localization'
import { getCampus, resetCampus, selectBuilding, selectLevel, updateCampus } from '../src/campus/store'
import { shownOf } from '../src/shown'
import { featureOf, registerPages, type PolyboxPages } from '../src/pages'
import { showRoot } from '../src/root'
import { titleTab } from '../src/titles'
import en from '../locales/en.json'

const t = (key: string) => (en as Record<string, string>)[key] ?? key
const TOKEN = 'AbCdEf1234567'
const SUBJECT = `polybox:${TOKEN}`

afterEach(() => { showRoot('menu'); resetCampus() })

function harness(settings: Record<string, unknown> = {}) {
  const published: [string, unknown, string | undefined][] = []
  const { api } = createMockValleyApi()
  const listeners = new Set<() => void>()
  const writes: [string, unknown][] = []
  api.settings.get = () => ({ ...settings })
  api.settings.set = vi.fn(async (key: string, value: unknown) => { await Promise.resolve(); writes.push([key, value]); settings[key] = value; for (const listener of [...listeners]) listener(); return { ok: true } }) as unknown as typeof api.settings.set
  api.settings.subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
  api.backend.call = vi.fn(async () => []) as unknown as typeof api.backend.call
  api.published.set = vi.fn(async (key: string, value: unknown, surfaceId?: string) => { published.push([key, value, surfaceId]); return { ok: true as const } })
  let provider: PluginSurfaceProvider | null = null
  const provided: unknown[] = []
  api.interop.extensions.provide = vi.fn((contract: unknown, value: never) => { provided.push(contract); provider = value; return () => {} }) as unknown as typeof api.interop.extensions.provide
  initRuntime(api)
  initLocalization(api)
  const folders = new Map<string, string>()
  const opened: [string, string][] = []
  const removed = new Set<string>()
  const polyboxListeners = new Set<() => void>()
  const polybox: PolyboxPages = {
    subscribe: listener => { polyboxListeners.add(listener); return () => { polyboxListeners.delete(listener) } },
    pathOf: token => folders.get(token) ?? '', nameOf: () => 'Analysis I', removed: token => removed.has(token),
    showFolder: (token, path) => { folders.set(token, path); for (const listener of [...polyboxListeners]) listener() },
    openFile: async (token, path) => { opened.push([token, path]) }
  }
  const pages = registerPages(api, t, polybox)
  const outside = (key: string, value: unknown) => { settings[key] = value; for (const listener of [...listeners]) listener() }
  return { api, settings, writes, folders, opened, removed, provided, published, pages, polybox, outside, provider: provider! as PluginSurfaceProvider, snapshot: (instanceId?: string) => provider!.getSnapshot(instanceId), restore: async (state: Record<string, unknown>, instanceId?: string, options?: { background?: boolean }) => provider!.restore(state, instanceId, options), showPlace: (state: Record<string, unknown>, instanceId?: string) => provider!.showPlace!(state, instanceId) }
}
const settle = () => new Promise(resolve => setTimeout(resolve, 0))

const PAGES: [string | undefined, string][] = [['menu', 'menu'], [undefined, 'menu'], ['place:eth:1', 'menu'], ['elink', 'elink'], ['campus', 'campus'], ['campus-x', 'campus'], ['news', 'news'], ['polybox', 'polybox'], [SUBJECT, 'polybox']]

describe('Poly pages as Valley surfaces', () => {
  it('gives every page a place, a header, a link state and its feature\'s own tab icon', () => {
    const { snapshot, provided } = harness({ campus: 'eth' })
    expect(provided).toEqual([PLUGIN_SURFACE_V1])
    const icons = new Set<string>(), keys = new Set<string>()
    for (const [instance, feature] of PAGES) {
      expect(featureOf(instance ?? 'menu')).toBe(feature)
      const page = snapshot(instance)
      expect(isUiVisual(page.visual)).toBe(true)
      icons.add(JSON.stringify(page.visual))
      keys.add(page.place!.key)
      expect(page.view.page).toBe(instance ?? 'menu')
      expect(page.place!.state.page).toBe(instance ?? 'menu')
      expect(page.navigation).toBeUndefined()
      expect(page.header!.title ?? page.header!.crumbs?.[0].label).toBe(page.title)
    }
    expect(icons.size).toBe(5)
    expect(keys.size).toBe(PAGES.length - 1)
  })

  it('names the page after what it shows', () => {
    const { api, snapshot, folders } = harness({ building: 'HG', campusView: '3d', newsFeed: 'globe' })
    titleTab(api, 'Archimedes', 'place:eth:9')
    expect(snapshot('place:eth:9').title).toBe('Archimedes')
    expect(snapshot('campus').title).toBe('HG · Rämistrasse 101, 8092 Zürich')
    expect(snapshot('campus').view).toEqual({ page: 'campus', view: '3d', building: 'HG' })
    expect(snapshot('news')).toMatchObject({ title: 'Globe magazine', view: { page: 'news', feed: 'globe' } })
    folders.set(TOKEN, 'Serien/Alt')
    expect(snapshot(SUBJECT)).toMatchObject({ title: 'Analysis I', view: { page: SUBJECT, folder: 'Serien/Alt' }, place: { title: 'Alt' } })
  })

  it('makes a step of every folder and shows each again without saving anything', async () => {
    const { provider, polybox, folders, writes, opened, showPlace, removed } = harness()
    const keys = await checkPluginPlaces(provider, {
      instanceId: SUBJECT, untouched: () => writes.length + opened.length,
      visit: ['', 'Serien', 'Serien/Alt', 'Skript'].map(path => () => polybox.showFolder(TOKEN, path))
    })
    expect(new Set(keys).size).toBe(4)
    expect(keys).toEqual([`${SUBJECT}/`, `${SUBJECT}/Serien`, `${SUBJECT}/Serien/Alt`, `${SUBJECT}/Skript`])
    const before = folders.get(TOKEN)
    await expect(showPlace({ page: SUBJECT, folder: '../x' }, SUBJECT)).rejects.toMatchObject({ code: PLACE_GONE })
    await expect(showPlace({ page: 'elink' }, SUBJECT)).rejects.toMatchObject({ code: PLACE_GONE })
    removed.add(TOKEN)
    await expect(showPlace({ page: SUBJECT, folder: 'Serien' }, SUBJECT)).rejects.toMatchObject({ code: PLACE_GONE })
    expect(folders.get(TOKEN)).toBe(before)
  })

  it('steps through buildings and floors: a click is saved, Back shows without saving and keeps the room of its floor', async () => {
    const { provider, writes, settings, outside } = harness({ mode: 'news', building: '', level: '', campusView: '3d' })
    const visit = [() => {}, () => selectBuilding('HG', 'Campus map', false), () => selectLevel('ETH.HG.F'), () => selectBuilding('CAB', 'Campus map', false)]
    const keys: string[] = []
    for (const go of visit) { go(); keys.push(provider.getSnapshot('campus').place!.key); await settle() }
    expect(keys).toEqual(['campus::', 'campus:HG:', 'campus:HG:ETH.HG.F', 'campus:CAB:'])
    expect(settings).toMatchObject({ building: 'CAB', level: '' })
    const written = writes.length
    await provider.showPlace!({ page: 'campus', building: 'HG', level: 'ETH.HG.F' }, 'campus')
    expect(provider.getSnapshot('campus')).toMatchObject({ place: { key: 'campus:HG:ETH.HG.F' }, view: { view: '3d', building: 'HG', level: 'ETH.HG.F' } })
    const room = { id: 'r1', name: 'HG F 7', number: '7', type: '', use: '', kind: 'teaching' as const, level: 'ETH.HG.F', polygons: [] }
    updateCampus({ room })
    await provider.showPlace!({ page: 'campus', building: 'HG', level: 'ETH.HG.F' }, 'campus')
    expect(getCampus().room).toBe(room)
    await provider.showPlace!({ page: 'campus', building: 'HG', level: '' }, 'campus')
    expect(getCampus().room).toBeNull()
    expect(writes).toHaveLength(written)
    expect(settings).toMatchObject({ mode: 'news', building: 'CAB', level: '' })
    // A building set elsewhere counts again.
    outside('building', 'ML')
    expect(provider.getSnapshot('campus').view.building).toBe('ML')
  })

  it('steps through the news feeds and leaves 2D, 3D and the menu plan\'s campus to the sidebar', async () => {
    const { api, provider, writes, outside } = harness({ newsFeed: 'news', campus: 'eth', campusView: 'map' })
    for (const feed of ['globe', 'saved', 'media']) { shownOf(api).choose({ newsFeed: feed }); await settle() }
    const written = writes.length
    expect(provider.getSnapshot('news').place!.key).toBe('news:media')
    await provider.showPlace!({ page: 'news', feed: 'globe' }, 'news')
    expect(provider.getSnapshot('news')).toMatchObject({ title: 'Globe magazine', place: { key: 'news:globe' } })
    expect(writes).toHaveLength(written)
    const [campus, menu] = [provider.getSnapshot('campus').place!.key, provider.getSnapshot('menu').place!.key]
    outside('campusView', '3d')
    outside('campus', 'uzh')
    expect([provider.getSnapshot('campus').place!.key, provider.getSnapshot('menu').place!.key]).toEqual([campus, menu])
  })

  it('shows a subject\'s path in the header, each part opening its folder', async () => {
    const { provider, folders } = harness()
    const bar = pluginHeaderBar(provider, SUBJECT)
    expect(bar.read().crumbs).toEqual([{ id: '/', label: 'Analysis I' }])
    folders.set(TOKEN, 'Serien/Alt')
    expect(bar.read().crumbs).toEqual([{ id: '/', label: 'Analysis I' }, { id: '/Serien', label: 'Serien' }, { id: '/Serien/Alt', label: 'Alt' }])
    await bar.open('/Serien')
    expect(folders.get(TOKEN)).toBe('Serien')
    await bar.open('/')
    expect(folders.get(TOKEN)).toBe('')
  })

  it('restores a bookmark or link with its page\'s state, and only the folder in the background', async () => {
    const { restore, settings, folders, opened } = harness({ mode: 'menu', building: '', campusView: 'map' })
    await restore({ page: 'campus', view: '3d', building: 'HG' }, 'campus', { background: true })
    await settle()
    expect(settings).toMatchObject({ mode: 'menu', building: '', campusView: 'map' })
    await restore({ page: 'campus', view: '3d', building: 'HG' }, 'campus')
    await settle()
    expect(settings).toMatchObject({ mode: 'campus', building: 'HG', campusView: '3d' })
    await restore({ page: 'news', feed: 'media' }, 'news')
    await settle()
    expect(settings).toMatchObject({ mode: 'news', newsFeed: 'media' })
    await restore({ page: SUBJECT, folder: 'Serien' }, SUBJECT, { background: true })
    expect(folders.get(TOKEN)).toBe('Serien')
    const file = { page: SUBJECT, folder: 'Slides', file: 'Slides/Lesson11.pdf' }
    await restore(file, SUBJECT, { background: true })
    expect(opened).toEqual([])
    await restore(file, SUBJECT)
    expect(opened).toEqual([[TOKEN, 'Slides/Lesson11.pdf']])
    expect(folders.get(TOKEN)).toBe('Slides')
    await expect(restore({ page: SUBJECT, file: '../x' }, SUBJECT)).rejects.toThrow()
    await expect(restore({ page: 'campus', file: 'x.pdf' }, 'campus')).rejects.toThrow()
    await expect(restore({ page: 'campus', building: 'XXX' }, 'campus')).rejects.toThrow()
    await expect(restore({ page: 'elink' }, 'campus')).rejects.toThrow()
    await expect(restore({ page: SUBJECT, folder: '../x' }, SUBJECT)).rejects.toThrow()
  })

  it('leaves the sidebar on its feature when a bookmark\'s own is hidden there', async () => {
    const { restore, settings } = harness({ mode: 'campus', hiddenTabs: ['news'], newsFeed: '' })
    await restore({ page: 'news', feed: 'media' }, 'news')
    await settle()
    // The Building and 3D city tabs in Properties follow the saved feature, so it must be one the sidebar can show.
    expect(settings).toMatchObject({ mode: 'campus', newsFeed: 'media' })
  })

  it('opens a bookmark\'s page in a tab without an instance, and Back returns to the page before', async () => {
    const { api, restore, snapshot, showPlace, folders } = harness({ mode: 'menu' })
    titleTab(api, 'Menu plan')
    const before = snapshot().place!
    await restore({ page: SUBJECT, folder: 'Serien' })
    expect(snapshot()).toMatchObject({ title: 'Analysis I', view: { page: SUBJECT, folder: 'Serien' }, place: { key: `${SUBJECT}/Serien` } })
    expect(folders.get(TOKEN)).toBe('Serien')
    await restore({ page: 'elink' })
    expect(snapshot()).toMatchObject({ title: 'eLink', view: { page: 'elink' } })
    await showPlace(before.state)
    expect(snapshot().place!.key).toBe(before.key)
    await expect(restore({ page: 'nowhere' })).rejects.toThrow()
    await expect(restore({ page: 'place:' })).rejects.toThrow()
    expect(snapshot('elink').view.page).toBe('elink')
  })

  it('publishes a mounted page for its bookmark and footer details, each change once', async () => {
    const { pages, published, polybox } = harness({ building: 'HG', campusView: 'map' })
    const off = pages.publish(SUBJECT, 'surface-1')
    expect(published).toEqual([['page', { title: 'Analysis I', page: SUBJECT, folder: '' }, 'surface-1'], ['footer', { items: { building: { available: false }, tiles: { available: false }, buildings: { available: false }, date: { available: false } } }, 'surface-1']])
    polybox.showFolder(TOKEN, 'Serien')
    polybox.showFolder(TOKEN, 'Serien')
    expect(published.slice(2)).toEqual([['page', { title: 'Analysis I', page: SUBJECT, folder: 'Serien' }, 'surface-1']])
    off()
    polybox.showFolder(TOKEN, '')
    expect(published).toHaveLength(3)
    pages.publish('campus', 'surface-2')()
    expect(published.at(-1)).toMatchObject(['footer', { items: { building: { text: 'Building · HG · Rämistrasse 101' } } }, 'surface-2'])
  })
})
