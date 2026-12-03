import { describe, expect, it, vi } from 'vitest'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { PLUGIN_SURFACE_V1, WORKSPACE_BOOKMARK_V1, isUiVisual, type PluginSurfaceSnapshot } from '@valley/plugin-sdk'
import { initRuntime } from '../src/city/runtime'
import { featureOf, registerPages, type PolyboxPages } from '../src/pages'
import { titleTab } from '../src/titles'
import en from '../locales/en.json'

const t = (key: string) => (en as Record<string, string>)[key] ?? key

function harness(settings: Record<string, unknown> = {}) {
  const { api } = createMockValleyApi()
  api.settings.get = () => settings
  api.settings.set = vi.fn(async (key: string, value: unknown) => { settings[key] = value; return { ok: true } }) as unknown as typeof api.settings.set
  api.settings.subscribe = () => () => {}
  let surface: { getSnapshot(instanceId?: string): PluginSurfaceSnapshot; restore(state: Record<string, unknown>, instanceId?: string, options?: { background?: boolean }): Promise<void> } | null = null
  const provided: unknown[] = []
  api.interop.extensions.provide = vi.fn((contract: unknown, value: never) => { provided.push(contract); surface = value; return () => {} }) as unknown as typeof api.interop.extensions.provide
  api.interop.services.provide = vi.fn((contract: unknown) => { provided.push(contract); return () => {} }) as unknown as typeof api.interop.services.provide
  initRuntime(api)
  const folders = new Map<string, string>()
  const opened: [string, string][] = []
  const controller = { canGoBack: true, canGoForward: false, goBack: () => {}, goForward: () => {} }
  const polybox: PolyboxPages = { subscribe: () => () => {}, pathOf: token => folders.get(token) ?? '', showFolder: (token, path) => { folders.set(token, path) }, openFile: async (token, path) => { opened.push([token, path]) }, controllerOf: token => token === 'AbCdEf1234567' ? controller : undefined }
  registerPages(api, t, polybox)
  return { api, settings, folders, opened, provided, controller, snapshot: (instanceId?: string) => surface!.getSnapshot(instanceId), restore: (state: Record<string, unknown>, instanceId?: string, options?: { background?: boolean }) => surface!.restore(state, instanceId, options) }
}

const PAGES: [string | undefined, string][] = [['menu', 'menu'], [undefined, 'menu'], ['place:eth:1', 'menu'], ['elink', 'elink'], ['campus', 'campus'], ['campus-x', 'campus'], ['news', 'news'], ['polybox', 'polybox'], ['polybox:AbCdEf1234567', 'polybox']]

describe('Poly pages as Valley surfaces', () => {
  it('gives every page a bookmark, a link state and its feature\'s own tab icon', () => {
    const { snapshot, provided } = harness({ campus: 'eth' })
    expect(provided).toEqual([WORKSPACE_BOOKMARK_V1, PLUGIN_SURFACE_V1])
    const icons = new Set<string>()
    for (const [instance, feature] of PAGES) {
      expect(featureOf(instance)).toBe(feature)
      const page = snapshot(instance)
      expect(isUiVisual(page.visual)).toBe(true)
      icons.add(JSON.stringify(page.visual))
      expect(page.bookmark).toMatchObject({ surface: 'main_workspace', title: page.title, state: page.view })
      expect(page.view.page).toBe(instance ?? 'menu')
    }
    expect(icons.size).toBe(5)
  })

  it('names the page after what it shows and leaves back and forward to the tab, except in Polybox', () => {
    const { api, snapshot, controller, folders } = harness({ building: 'HG', campusView: '3d', newsFeed: 'globe' })
    titleTab(api, 'Archimedes', 'place:eth:9')
    expect(snapshot('place:eth:9').title).toBe('Archimedes')
    expect(snapshot('campus').title).toBe('HG · Rämistrasse 101, 8092 Zürich')
    expect(snapshot('campus').view).toEqual({ page: 'campus', view: '3d', building: 'HG' })
    expect(snapshot('news')).toMatchObject({ title: 'Globe magazine', view: { page: 'news', feed: 'globe' } })
    expect(snapshot('menu').navigation).toMatchObject({ canGoBack: false, canGoForward: false })
    folders.set('AbCdEf1234567', 'Serien')
    expect(snapshot('polybox:AbCdEf1234567').navigation).toBe(controller)
    expect(snapshot('polybox:AbCdEf1234567').view).toEqual({ page: 'polybox:AbCdEf1234567', folder: 'Serien' })
  })

  it('restores a bookmark or link with its page\'s state, and only the folder in the background', async () => {
    const { restore, settings, folders, opened } = harness({ mode: 'menu', building: '', campusView: 'map' })
    await restore({ page: 'campus', view: '3d', building: 'HG' }, 'campus', { background: true })
    expect(settings).toMatchObject({ mode: 'menu', building: '', campusView: 'map' })
    await restore({ page: 'campus', view: '3d', building: 'HG' }, 'campus')
    expect(settings).toMatchObject({ mode: 'campus', building: 'HG', campusView: '3d' })
    await restore({ page: 'news', feed: 'media' }, 'news')
    expect(settings).toMatchObject({ mode: 'news', newsFeed: 'media' })
    await restore({ page: 'polybox:AbCdEf1234567', folder: 'Serien' }, 'polybox:AbCdEf1234567', { background: true })
    expect(folders.get('AbCdEf1234567')).toBe('Serien')
    const file = { page: 'polybox:AbCdEf1234567', folder: 'Slides', file: 'Slides/Lesson11.pdf' }
    await restore(file, 'polybox:AbCdEf1234567', { background: true })
    expect(opened).toEqual([])
    await restore(file, 'polybox:AbCdEf1234567')
    expect(opened).toEqual([['AbCdEf1234567', 'Slides/Lesson11.pdf']])
    expect(folders.get('AbCdEf1234567')).toBe('Slides')
    await expect(restore({ page: 'polybox:AbCdEf1234567', file: '../x' }, 'polybox:AbCdEf1234567')).rejects.toThrow()
    await expect(restore({ page: 'campus', file: 'x.pdf' }, 'campus')).rejects.toThrow()
    await expect(restore({ page: 'campus', building: 'XXX' }, 'campus')).rejects.toThrow()
    await expect(restore({ page: 'elink' }, 'campus')).rejects.toThrow()
    await expect(restore({ page: 'polybox:AbCdEf1234567', folder: '../x' }, 'polybox:AbCdEf1234567')).rejects.toThrow()
  })
})
