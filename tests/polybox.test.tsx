import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { createPolyboxViews } from '../src/polybox/views'
import { SYNC_EVENT, SYNC_IDLE, isSharePath, keptPath, linksOf, normalizeUrl, parsePasted, shareDavUrl, shareTitle, shareToken, sortFiles, subjectInstance, subjectOf, type PolyboxFile, type SyncStatus } from '../src/polybox/model'
import en from '../locales/en.json'

const t = (key: string) => (en as Record<string, string>)[key] ?? key
const settle = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setTimeout(resolve, 0)) })
const SHARE = 'https://polybox.ethz.ch/index.php/s/AbCdEf1234567'
const OTHER = 'https://polybox.ethz.ch/index.php/s/ZyXwVu9876543'
const dav = (path: string) => `${shareDavUrl('AbCdEf1234567')}${path}`
const ROOT: PolyboxFile[] = [
  { name: 'Serie 10.pdf', path: 'Serie 10.pdf', isFolder: false, size: 362419, created: '2026-11-20T09:00:00.000Z', modified: '2026-11-26T14:55:14.000Z', type: 'application/pdf', url: dav('Serie%2010.pdf') },
  { name: 'Übungsstunden', path: 'Übungsstunden', isFolder: true, modified: '2026-11-27T13:02:21.000Z', url: dav('%C3%9Cbungsstunden/') },
  { name: 'Serie 2.pdf', path: 'Serie 2.pdf', isFolder: false, size: 104601, modified: '2026-09-23T16:18:49.000Z', type: 'application/pdf', url: dav('Serie%202.pdf') }
]
const LESSONS: PolyboxFile[] = [{ name: 'Lektion 01.pdf', path: 'Übungsstunden/Lektion 01.pdf', isFolder: false, size: 6870585, type: 'application/pdf', url: dav('%C3%9Cbungsstunden/Lektion%2001.pdf') }]

function harness(view: 'panel' | 'page', settings: Record<string, unknown> = {}, instanceId?: string, locked?: { password: string }, prepared: { offline?: boolean; hold?: Promise<void>; saved?: Record<string, PolyboxFile[]>; status?: SyncStatus } = {}) {
  const { api } = createMockValleyApi()
  const listeners = new Set<() => void>()
  const calls: [string, Record<string, unknown>][] = []
  const backend = { offline: false, hold: Promise.resolve() as Promise<void>, status: SYNC_IDLE as SyncStatus, saved: {} as Record<string, PolyboxFile[]>, listening: 0, ...prepared }
  let report: (payload: unknown) => void = () => undefined
  api.backend.on = ((event: string, listener: (payload: unknown) => void) => { if (event === SYNC_EVENT) { backend.listening++; report = listener } return () => { backend.listening-- } }) as typeof api.backend.on
  const emit = (status: Partial<SyncStatus>, token = 'AbCdEf1234567') => act(() => report({ token, status: { ...SYNC_IDLE, ...status } }))
  api.backend.call = vi.fn(async (name: string, input: Record<string, unknown>) => {
    calls.push([name, input])
    if (name === 'polybox.title' && locked) return ''
    if (name === 'polybox.title') return input.token === 'AbCdEf1234567' ? 'Analysis I - HS26' : 'Physik I'
    if (name === 'polybox.unlock') { if (input.password !== locked?.password) return { ok: false, reason: 'rejected' }; locked = undefined; return { ok: true } }
    if (name === 'polybox.list' && locked) throw new Error('polyboxPassword')
    if (name === 'polybox.status') return backend.status
    if (name === 'polybox.sync') return backend.status
    if (name === 'polybox.unsync') return null
    if (name === 'polybox.saved') return backend.saved[input.path as string] ?? null
    if (name === 'polybox.list') await backend.hold
    if (name === 'polybox.list' && backend.offline) throw new Error('networkError')
    if (name === 'polybox.list') return input.path === 'Übungsstunden' ? LESSONS : ROOT
    if (name === 'polybox.keep') return `.valley/plugins/data/poly/polybox/${input.token}/${input.path}`
    if (name === 'polybox.reveal') return null
    if (name === 'polybox.forget') return 0
    throw new Error('serviceError')
  }) as unknown as typeof api.backend.call
  api.settings.get = () => settings
  api.settings.set = vi.fn(async (key: string, value: unknown) => { await Promise.resolve(); settings[key] = value; for (const listener of [...listeners]) listener(); return { ok: true } }) as unknown as typeof api.settings.set
  api.settings.subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
  api.ui.language = () => 'en'
  api.ui.hasModKey = (() => false) as typeof api.ui.hasModKey
  api.getState = (() => ({ activePluginTab: null })) as unknown as typeof api.getState
  const menus: { id?: string; label?: string }[][] = []
  let choice: string | null = null
  api.ui.openMenu = vi.fn(async (items: { id?: string; label?: string }[]) => { menus.push(items); return choice }) as unknown as typeof api.ui.openMenu
  const openMainTab = vi.fn()
  api.workspace.openMainTab = openMainTab as unknown as typeof api.workspace.openMainTab
  const setTitle = vi.fn()
  api.workspace.setMainTabTitle = setTitle as unknown as typeof api.workspace.setMainTabTitle
  const open = vi.fn(async () => ({ ok: true }))
  api.links.open = open as unknown as typeof api.links.open
  const openFile = vi.fn()
  api.workspace.openFile = openFile as unknown as typeof api.workspace.openFile
  const goBack = vi.fn(), goForward = vi.fn()
  api.workspace.goBack = goBack as unknown as typeof api.workspace.goBack
  api.workspace.goForward = goForward as unknown as typeof api.workspace.goForward
  const system = vi.fn(), finder = vi.fn(), inFiles = vi.fn()
  const ownData = vi.fn(async () => ({ status: 'opened' as const }))
  api.files.openOwnData = ownData as unknown as typeof api.files.openOwnData
  Object.defineProperty(api, 'pluginId', { value: 'poly', configurable: true })
  api.files.openWithDefaultApp = system as unknown as typeof api.files.openWithDefaultApp
  api.files.revealInFinder = finder as unknown as typeof api.files.revealInFinder
  api.files.revealLabel = (() => 'Show in Finder') as typeof api.files.revealLabel
  api.workspace.revealInFiles = inFiles as unknown as typeof api.workspace.revealInFiles
  const copy = vi.fn(async () => undefined)
  api.ui.writeClipboardText = copy as unknown as typeof api.ui.writeClipboardText
  const views = createPolyboxViews(api, t)
  let controller: { canGoBack: boolean; canGoForward: boolean; goBack(): void; goForward(): void } | null = null
  const navigation = { setController: (next: typeof controller) => { controller = next } }
  const { container, unmount } = render(api.React.createElement(view === 'panel' ? views.PolyboxPanelBody : views.PolyboxPage, { instanceId, navigation } as never))
  return { api, views, pages: views.pages, backend, emit, unmount, copy, settings, calls, open, openFile, system, finder, inFiles, ownData, goBack, controller: () => controller, openMainTab, setTitle, menus, container, choose: (id: string | null) => { choice = id } }
}
const paste = (target: Element, text: string) => fireEvent.paste(target, { clipboardData: { getData: (type: string) => type === 'text/plain' ? text : '' } })

afterEach(cleanup)

describe('Polybox model', () => {
  it('knows share links, share paths and the share title, and reads pasted lines', () => {
    expect(shareToken(SHARE)).toBe('AbCdEf1234567')
    expect(shareToken('https://polybox.ethz.ch/s/AbCdEf1234567?path=%2F')).toBe('AbCdEf1234567')
    expect(shareToken('https://polybox.ethz.ch/apps/files/')).toBeNull()
    expect(shareToken('https://example.com/index.php/s/AbCdEf1234567')).toBeNull()
    expect(normalizeUrl(' polybox.ethz.ch/index.php/s/AbCdEf1234567 ')).toBe(SHARE)
    expect(parsePasted(`Analysis I\t${SHARE}\n\n${OTHER}`)).toEqual([{ name: 'Analysis I', url: SHARE }, { name: '', url: OTHER }])
    expect(linksOf([{ name: ' A ', url: ' x ' }, { name: '', url: '' }, 'junk'])).toEqual([{ name: 'A', url: 'x' }])
    expect(linksOf([{ name: 'A', url: 'x', sync: true }, { name: 'B', url: 'y', sync: 'yes' }, { name: 'C', url: 'z', sync: false }])).toEqual([{ name: 'A', url: 'x', sync: true }, { name: 'B', url: 'y' }, { name: 'C', url: 'z' }])
    expect(subjectOf(subjectInstance('AbCdEf1234567'))).toBe('AbCdEf1234567')
    expect(subjectOf('polybox')).toBeNull()
    expect(subjectOf('polybox:../x')).toBeNull()
    expect(['', 'a', 'a/b c', 'Übungsstunden/Woche 1'].every(isSharePath)).toBe(true)
    expect(['/a', 'a/', 'a//b', '..', 'a/../b', './a'].some(isSharePath)).toBe(false)
    expect(shareTitle('<meta property="og:title" content="Analysis I - HS26 - MAVT - H&ouml;cker &amp; Co">')).toBe('Analysis I - HS26 - MAVT - Höcker & Co')
    expect(shareTitle('<html></html>')).toBe('')
    expect(sortFiles(ROOT).map(file => file.name)).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    expect(sortFiles(ROOT, { key: 'name', dir: 'desc' }).map(file => file.name)).toEqual(['Übungsstunden', 'Serie 10.pdf', 'Serie 2.pdf'])
    expect(sortFiles(ROOT, { key: 'size', dir: 'asc' }).map(file => file.name)).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    expect(sortFiles(ROOT, { key: 'modified', dir: 'desc' }).map(file => file.name)).toEqual(['Übungsstunden', 'Serie 10.pdf', 'Serie 2.pdf'])
    // A file without a creation date goes last whichever way the column is sorted.
    expect(sortFiles(ROOT, { key: 'created', dir: 'asc' }).map(file => file.name)).toEqual(['Übungsstunden', 'Serie 10.pdf', 'Serie 2.pdf'])
    expect(sortFiles(ROOT, { key: 'created', dir: 'desc' }).map(file => file.name)).toEqual(['Übungsstunden', 'Serie 10.pdf', 'Serie 2.pdf'])
    expect(keptPath('AbCdEf1234567', 'Übungsstunden/Lektion 01.pdf')).toBe('AbCdEf1234567/Übungsstunden/Lektion 01.pdf')
    expect(keptPath('AbCdEf1234567', '.env/a:b')).toBe('AbCdEf1234567/env/a b')
  })
})

describe('Polybox sidebar', () => {
  it('adds pasted share links, names them after the share and refuses other links', async () => {
    const { container, settings } = harness('panel')
    const input = container.querySelector('.pbx-add-bar input')!
    expect(container.querySelector('.pbx-empty')?.textContent).toContain('No subjects yet')
    paste(input, `${SHARE}\nhttps://example.com/x`)
    await settle()
    expect(settings.polyboxLinks).toEqual([{ name: 'Analysis I - HS26', url: SHARE }])
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Not a Polybox share link')
    // A link already listed is not added twice; a typed one is added with Enter.
    fireEvent.change(input, { target: { value: `${SHARE}` } })
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.change(input, { target: { value: OTHER } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await settle()
    expect((settings.polyboxLinks as { name: string }[]).map(link => link.name)).toEqual(['Analysis I - HS26', 'Physik I'])
    expect((input as HTMLInputElement).value).toBe('')
    // Compact rows: the cloud and the name only, the link in the tooltip.
    const rows = [...container.querySelectorAll('.pbx-row')]
    expect(rows.map(row => row.textContent)).toEqual(['Analysis I - HS26', 'Physik I'])
    expect(rows[0].getAttribute('title')).toBe('Analysis I - HS26 · polybox.ethz.ch/s/AbCdEf1234567')
  })

  it('opens a subject\'s page, renames it with a double click and removes it from its menu', async () => {
    const { container, settings, calls, openMainTab, open, choose } = harness('panel', { polyboxLinks: [{ name: 'Analysis I', url: SHARE }] })
    const row = () => container.querySelector('.pbx-row')!
    fireEvent.click(row())
    expect(openMainTab).toHaveBeenLastCalledWith({ instanceId: 'polybox:AbCdEf1234567', title: 'Analysis I', newTab: false })
    fireEvent.doubleClick(row())
    const field = container.querySelector('.pbx-rename') as HTMLInputElement
    fireEvent.change(field, { target: { value: 'Analysis' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await settle()
    expect(settings.polyboxLinks).toEqual([{ name: 'Analysis', url: SHARE }])
    choose('website')
    fireEvent.contextMenu(row())
    await settle()
    expect(open).toHaveBeenLastCalledWith(SHARE)
    choose('remove')
    fireEvent.contextMenu(row())
    await settle()
    expect(settings.polyboxLinks).toEqual([])
    // Its kept files go with it; on start the files of shares no longer listed were cleaned up.
    expect(calls.filter(([name]) => name === 'polybox.forget').map(([, input]) => input)).toEqual([{ keep: ['AbCdEf1234567'] }, { token: 'AbCdEf1234567' }])
  })
})

describe('Polybox page', () => {
  it('lists the share\'s folders first, opens a folder in place and a file in Valley\'s viewer', async () => {
    const { container, calls, open, openFile, system, ownData, setTitle } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE }] }, 'polybox:AbCdEf1234567')
    await settle()
    expect(setTitle).toHaveBeenCalledWith('Analysis I', 'polybox:AbCdEf1234567')
    expect(calls.at(-1)).toEqual(['polybox.list', { token: 'AbCdEf1234567', path: '', fresh: false }])
    const names = () => [...container.querySelectorAll('.pbx-file-name')].map(name => name.textContent)
    expect(names()).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    expect(container.querySelector('[data-path="Serie 10.pdf"] .pbx-file-size')?.textContent).toBe('362 KB')
    // A click selects a file for the preview and opens nothing.
    const listed = calls.length
    fireEvent.click(container.querySelector('[data-path="Serie 2.pdf"]')!)
    await settle()
    expect(container.querySelector('[data-path="Serie 2.pdf"]')?.getAttribute('aria-selected')).toBe('true')
    expect(container.querySelector('[data-path="Serie 2.pdf"]')?.className).toContain('selected')
    expect(calls).toHaveLength(listed)
    expect(ownData).not.toHaveBeenCalled()
    // A double click keeps it in Polybox's data folder and opens it read-only in Valley's own viewer.
    fireEvent.doubleClick(container.querySelector('[data-path="Serie 2.pdf"]')!)
    await settle()
    expect(calls.at(-1)).toEqual(['polybox.keep', { token: 'AbCdEf1234567', path: 'Serie 2.pdf', size: 104601, modified: '2026-09-23T16:18:49.000Z' }])
    expect(ownData).toHaveBeenLastCalledWith('polybox/AbCdEf1234567/Serie 2.pdf', { newTab: false, title: 'Serie 2.pdf', link: { instanceId: 'polybox:AbCdEf1234567', state: { page: 'polybox:AbCdEf1234567', folder: '', file: 'Serie 2.pdf' } }, crumbs: [{ label: 'Analysis I', link: { instanceId: 'polybox:AbCdEf1234567', state: { page: 'polybox:AbCdEf1234567', folder: '' } } }] })
    expect(system).not.toHaveBeenCalled()
    expect(openFile).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    fireEvent.click(container.querySelector('[data-path="Übungsstunden"]')!)
    await settle()
    expect(names()).toEqual(['Lektion 01.pdf'])
    expect([...container.querySelectorAll('.pbx-crumb')].map(crumb => crumb.textContent)).toEqual(['', 'Übungsstunden'])
    fireEvent.click(container.querySelector('.pbx-crumb')!)
    await settle()
    expect(names()).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    fireEvent.click(container.querySelector('button[aria-label="Refresh"]')!)
    await settle()
    expect(calls.at(-1)?.[1].fresh).toBe(true)
  })

  it('offers Valley, a new tab, the default app, Finder and Polybox in a file\'s menu', async () => {
    const { container, calls, menus, choose, openFile, system, finder, ownData, open } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE }] }, 'polybox:AbCdEf1234567')
    await settle()
    const row = () => container.querySelector('[data-path="Serie 2.pdf"]')!
    choose('finder')
    fireEvent.contextMenu(row())
    await settle()
    expect(menus.at(-1)?.map(item => item.label)).toEqual(['Open in Valley', 'Open in new tab', 'Open with default app', 'Show in Finder', undefined, 'Open in Polybox'])
    expect(calls.at(-1)).toEqual(['polybox.reveal', { token: 'AbCdEf1234567', path: 'Serie 2.pdf', size: 104601, modified: '2026-09-23T16:18:49.000Z' }])
    expect(finder).not.toHaveBeenCalled()
    choose('system'); fireEvent.contextMenu(row()); await settle()
    expect(system).toHaveBeenLastCalledWith('.valley/plugins/data/poly/polybox/AbCdEf1234567/Serie 2.pdf')
    choose('tab'); fireEvent.contextMenu(row()); await settle()
    expect(ownData).toHaveBeenLastCalledWith('polybox/AbCdEf1234567/Serie 2.pdf', { newTab: true, title: 'Serie 2.pdf', link: { instanceId: 'polybox:AbCdEf1234567', state: { page: 'polybox:AbCdEf1234567', folder: '', file: 'Serie 2.pdf' } }, crumbs: [{ label: 'Analysis I', link: { instanceId: 'polybox:AbCdEf1234567', state: { page: 'polybox:AbCdEf1234567', folder: '' } } }] })
    choose('website'); fireEvent.contextMenu(row()); await settle()
    expect(open).toHaveBeenLastCalledWith(SHARE)
    expect(openFile).not.toHaveBeenCalled()
    // A refusal from Valley shows in plain words.
    ownData.mockResolvedValueOnce({ status: 'refused', reason: 'missing' } as never)
    fireEvent.doubleClick(row()); await settle()
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('This share or folder no longer exists.')
  })

  it('names the subject and its folders as the opened file\'s path, each leading back to its folder', async () => {
    const { container, ownData } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE }] }, 'polybox:AbCdEf1234567')
    await settle()
    fireEvent.click(container.querySelector('[data-path="Übungsstunden"]')!)
    await settle()
    fireEvent.keyDown(container.querySelector('[data-path="Übungsstunden/Lektion 01.pdf"]')!, { key: 'Enter' })
    await settle()
    const page = 'polybox:AbCdEf1234567'
    expect(ownData).toHaveBeenLastCalledWith('polybox/AbCdEf1234567/Übungsstunden/Lektion 01.pdf', {
      newTab: false, title: 'Lektion 01.pdf', link: { instanceId: page, state: { page, folder: 'Übungsstunden', file: 'Übungsstunden/Lektion 01.pdf' } },
      crumbs: [{ label: 'Analysis I', link: { instanceId: page, state: { page, folder: '' } } }, { label: 'Übungsstunden', link: { instanceId: page, state: { page, folder: 'Übungsstunden' } } }]
    })
  })

  it('moves the selection with the arrow keys, Home and End, clears it with Escape and on a folder change', async () => {
    const { container, ownData, api } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE }] }, 'polybox:AbCdEf1234567')
    await settle()
    const chosen = () => [...container.querySelectorAll('[aria-selected="true"]')].map(element => element.getAttribute('data-path'))
    const entry = (path: string) => container.querySelector(`[data-path="${path}"]`) as HTMLElement
    expect(container.querySelector('[role="listbox"]')?.getAttribute('aria-label')).toBe('Entries of this folder')
    // The first entry takes the tab stop until something is selected.
    expect(entry('Übungsstunden').tabIndex).toBe(0)
    expect(entry('Serie 2.pdf').tabIndex).toBe(-1)
    fireEvent.click(entry('Serie 2.pdf'))
    await settle()
    // A click on a file brings up Properties on Poly's Info tab; arrows move without asking again.
    expect(api.workspace.showProperties).toHaveBeenCalledWith('polybox:AbCdEf1234567', { segmentId: 'poly.info' })
    expect(vi.mocked(api.workspace.showProperties).mock.calls.at(-1)).toEqual(['polybox:AbCdEf1234567'])
    const asked = vi.mocked(api.workspace.showProperties).mock.calls.length
    fireEvent.keyDown(entry('Serie 2.pdf'), { key: 'ArrowDown' })
    await settle()
    expect(chosen()).toEqual(['Serie 10.pdf'])
    expect(api.workspace.showProperties).toHaveBeenCalledTimes(asked)
    expect(document.activeElement).toBe(entry('Serie 10.pdf'))
    expect(entry('Serie 10.pdf').tabIndex).toBe(0)
    fireEvent.keyDown(entry('Serie 10.pdf'), { key: 'ArrowDown' })
    await settle()
    expect(chosen()).toEqual(['Serie 10.pdf'])
    fireEvent.keyDown(entry('Serie 10.pdf'), { key: 'Home' })
    await settle()
    expect(chosen()).toEqual(['Übungsstunden'])
    fireEvent.keyDown(entry('Übungsstunden'), { key: 'End' })
    await settle()
    expect(chosen()).toEqual(['Serie 10.pdf'])
    fireEvent.keyDown(entry('Serie 10.pdf'), { key: 'ArrowUp' })
    await settle()
    expect(chosen()).toEqual(['Serie 2.pdf'])
    fireEvent.keyDown(entry('Serie 2.pdf'), { key: 'Escape' })
    await settle()
    expect(chosen()).toEqual([])
    expect(ownData).not.toHaveBeenCalled()
    // Enter on a folder opens it, and the new folder starts without a selection.
    fireEvent.click(entry('Serie 2.pdf'))
    fireEvent.keyDown(entry('Serie 2.pdf'), { key: 'ArrowUp' })
    await settle()
    fireEvent.keyDown(entry('Übungsstunden'), { key: 'Enter' })
    await settle()
    expect(chosen()).toEqual([])
    expect(entry('Übungsstunden/Lektion 01.pdf')).toBeTruthy()
  })

  it('previews the selected file in Properties with Valley\'s own viewer, after the selection rests', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const { api, views, container, calls } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE }] }, 'polybox:AbCdEf1234567')
      const panel = render(api.React.createElement(views.PolyboxInfo, { instanceId: 'polybox:AbCdEf1234567' }))
      await settle()
      expect(panel.container.querySelector('[data-info="subject"]')?.textContent).toContain('Analysis I')
      fireEvent.click(container.querySelector('[data-path="Serie 2.pdf"]')!)
      fireEvent.keyDown(container.querySelector('[data-path="Serie 2.pdf"]')!, { key: 'ArrowDown' })
      await settle()
      // Moving on before the selection rests fetches nothing for the entry left behind.
      expect(panel.container.querySelector('[aria-label="Loading the preview…"]')).toBeTruthy()
      expect(calls.filter(([name]) => name === 'polybox.keep')).toEqual([])
      await act(async () => { vi.advanceTimersByTime(250) })
      await settle()
      expect(calls.filter(([name]) => name === 'polybox.keep')).toEqual([['polybox.keep', { token: 'AbCdEf1234567', path: 'Serie 10.pdf', size: 362419, modified: '2026-11-26T14:55:14.000Z' }]])
      const box = panel.container.querySelector('.pbx-preview')!
      expect(box.getAttribute('data-plugin-widget-layout')).toBe('fill')
      expect(box.querySelector('[data-own-data-preview]')?.getAttribute('data-own-data-preview')).toBe('polybox/AbCdEf1234567/Serie 10.pdf')
      expect([...panel.container.querySelectorAll('.props-info-row')].map(row => row.getAttribute('data-info'))).toEqual(['name', 'kind', 'size', 'created', 'modified', 'folder'])
      expect(panel.container.querySelector('[data-info="kind"] dd')?.textContent).toBe('PDF')
      expect(panel.container.querySelector('[data-info="size"] dd')?.textContent).toBe('362 KB')
      // A folder shows its facts without a preview; clearing the selection brings back the subject's.
      fireEvent.keyDown(container.querySelector('[data-path="Serie 10.pdf"]')!, { key: 'Home' })
      await settle()
      expect(panel.container.querySelector('.pbx-preview')).toBeNull()
      expect(panel.container.querySelector('[data-info="kind"] dd')?.textContent).toBe('Folder')
      fireEvent.keyDown(container.querySelector('[data-path="Übungsstunden"]')!, { key: 'Escape' })
      await settle()
      expect(panel.container.querySelector('[data-info="subject"]')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('asks before previewing a file above 100 MB', async () => {
    const big: PolyboxFile = { name: 'Lecture.mp4', path: 'Lecture.mp4', isFolder: false, size: 250_000_000, modified: '2026-11-26T14:55:14.000Z', type: 'video/mp4', url: dav('Lecture.mp4') }
    const { api, views, container, calls } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE, sync: true }] }, 'polybox:AbCdEf1234567', undefined, { offline: true, saved: { '': [big] } })
    const panel = render(api.React.createElement(views.PolyboxInfo, { instanceId: 'polybox:AbCdEf1234567' }))
    await settle()
    fireEvent.click(container.querySelector('[data-path="Lecture.mp4"]')!)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 260)) })
    expect(calls.some(([name]) => name === 'polybox.keep')).toBe(false)
    const load = panel.getByRole('button', { name: 'Load preview (250 MB)' })
    fireEvent.click(load)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 260)) })
    await settle()
    expect(calls.filter(([name]) => name === 'polybox.keep').map(([, input]) => input.path)).toEqual(['Lecture.mp4'])
    expect(panel.container.querySelector('[data-own-data-preview]')?.getAttribute('data-own-data-preview')).toBe('polybox/AbCdEf1234567/Lecture.mp4')
  })

  it('steps back and forward through the folders with the host\'s back and forward', async () => {
    const { container, controller, goBack } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE }] }, 'polybox:AbCdEf1234567')
    await settle()
    const names = () => [...container.querySelectorAll('.pbx-file-name')].map(name => name.textContent)
    expect(controller()).toMatchObject({ canGoBack: false, canGoForward: false })
    fireEvent.click(container.querySelector('[data-path="Übungsstunden"]')!)
    await settle()
    expect(names()).toEqual(['Lektion 01.pdf'])
    expect(controller()).toMatchObject({ canGoBack: true, canGoForward: false })
    act(() => controller()!.goBack())
    await settle()
    expect(names()).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    expect(controller()).toMatchObject({ canGoBack: false, canGoForward: true })
    act(() => controller()!.goForward())
    await settle()
    expect(names()).toEqual(['Lektion 01.pdf'])
    // A stale copy of the root controller still steps the newest trail; at the top folder the tab's own history takes over.
    act(() => controller()!.goBack())
    await settle()
    expect(names()).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    act(() => controller()!.goBack())
    expect(goBack).toHaveBeenCalledOnce()
  })

  it('names the subject with a copy-link button, shows the path from "/", titles the columns and switches between list and grid', async () => {
    const { container, settings, copy } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE }] }, 'polybox:AbCdEf1234567')
    await settle()
    expect(container.querySelector('.poly-page-title')?.textContent).toBe('Analysis I')
    expect(container.querySelector('.poly-page-head button[aria-label="Open in Polybox"]')).toBeNull()
    fireEvent.click(container.querySelector('button[aria-label="Copy link"]')!)
    await settle()
    expect(copy).toHaveBeenLastCalledWith(SHARE)
    expect(container.querySelector('button[aria-label="Link copied"]')).not.toBeNull()
    expect(container.querySelector('.pbx-crumb.root svg')).not.toBeNull()
    expect(container.querySelector('.pbx-crumb.root')?.getAttribute('aria-label')).toBe('Analysis I')
    expect([...container.querySelectorAll('.pbx-col')].map(col => col.textContent)).toEqual(['Name', 'Date created', 'Date modified', 'Size'])
    const names = () => [...container.querySelectorAll('.pbx-file-name')].map(name => name.textContent)
    expect(container.querySelector('.pbx-col.name')?.getAttribute('aria-sort')).toBe('ascending')
    fireEvent.click(container.querySelector('.pbx-col.name')!)
    await settle()
    expect(settings.polyboxSort).toEqual({ key: 'name', dir: 'desc' })
    expect(names()).toEqual(['Übungsstunden', 'Serie 10.pdf', 'Serie 2.pdf'])
    fireEvent.click(container.querySelector('.pbx-col.size')!)
    await settle()
    expect(settings.polyboxSort).toEqual({ key: 'size', dir: 'asc' })
    expect(container.querySelector('.pbx-col.size')?.getAttribute('aria-sort')).toBe('ascending')
    expect(names()).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    fireEvent.click(container.querySelector('.pbx-col.size')!)
    await settle()
    expect(names()).toEqual(['Übungsstunden', 'Serie 10.pdf', 'Serie 2.pdf'])
    fireEvent.click(container.querySelector('.pbx-col.name')!)
    await settle()
    expect(container.querySelector('[data-path="Serie 10.pdf"] .pbx-file-date.created')?.textContent).toBe('Nov 20, 2026')
    expect(container.querySelector('[data-path="Serie 10.pdf"] .pbx-file-date.modified')?.textContent).toBe('Nov 26, 2026')
    expect(container.querySelectorAll('.pbx-file')).toHaveLength(3)
    fireEvent.click(container.querySelector('button[aria-label="Show as grid"]')!)
    await settle()
    expect(settings.polyboxView).toBe('grid')
    expect(container.querySelector('.pbx-columns')).toBeNull()
    expect([...container.querySelectorAll('.pbx-grid .pbx-tile-name')].map(name => name.textContent)).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    expect(container.querySelector('[data-path="Serie 10.pdf"] .pbx-tile-meta')?.textContent).toBe('362 KB')
    expect(container.querySelector('.pbx-tile.folder svg')?.getAttribute('viewBox')).toBe('0 0 512 512')
    fireEvent.click(container.querySelector('[data-path="Übungsstunden"]')!)
    await settle()
    expect([...container.querySelectorAll('.pbx-crumbs > *')].map(crumb => crumb.textContent)).toEqual(['', 'Übungsstunden'])
    expect([...container.querySelectorAll('.pbx-tile-name')].map(name => name.textContent)).toEqual(['Lektion 01.pdf'])
    fireEvent.click(container.querySelector('button[aria-label="Show as list"]')!)
    await settle()
    expect(settings.polyboxView).toBe('list')
    expect(container.querySelectorAll('.pbx-file')).toHaveLength(1)
  })

  it('draws rows or tiles in the folder\'s shape until it is listed', async () => {
    for (const view of ['list', 'grid']) {
      const { container } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE }], polyboxView: view }, 'polybox:AbCdEf1234567')
      expect(container.querySelector('[aria-label="Loading the folder…"]')!.querySelectorAll(view === 'grid' ? '.pbx-tile' : '.pbx-file').length).toBe(view === 'grid' ? 12 : 10)
      expect(container.querySelectorAll('.pbx-columns')).toHaveLength(view === 'grid' ? 0 : 1)
      await settle()
      expect(container.querySelector('.poly-skel')).toBeNull()
      cleanup()
    }
  })

  it('asks for a password share\'s password, refuses a wrong one and lists the share once unlocked', async () => {
    const { container, calls, settings } = harness('page', { polyboxLinks: [{ name: '', url: SHARE }] }, 'polybox:AbCdEf1234567', { password: 'analysis-test' })
    await settle()
    const input = container.querySelector<HTMLInputElement>('.pbx-lock-input')!
    expect(input.type).toBe('password')
    fireEvent.change(input, { target: { value: 'nope' } })
    fireEvent.submit(container.querySelector('.pbx-lock')!)
    await settle()
    expect(container.querySelector('.pbx-lock-note')?.textContent).toBe('Polybox did not accept this password.')
    fireEvent.change(container.querySelector('.pbx-lock-input')!, { target: { value: 'analysis-test' } })
    fireEvent.submit(container.querySelector('.pbx-lock')!)
    await settle()
    expect(calls.filter(([name]) => name === 'polybox.unlock').map(([, input]) => input.password)).toEqual(['nope', 'analysis-test'])
    expect(container.querySelector('.pbx-lock')).toBeNull()
    expect(container.querySelectorAll('.pbx-file')).toHaveLength(3)
    expect(calls.filter(([name, input]) => name === 'polybox.title' && input.token === 'AbCdEf1234567').length).toBeGreaterThanOrEqual(2)
    expect(settings.polyboxLinks).toEqual([{ name: 'Analysis I - HS26', url: SHARE }])
  })

  it('keeps subjects in folders three deep, opens and closes them and reorders by dragging', async () => {
    const settings: Record<string, unknown> = { polyboxLinks: [{ name: 'Analysis I', url: SHARE }, { name: 'Physik I', url: OTHER }] }
    const { container } = harness('panel', settings)
    await settle()
    // A new folder is named in place.
    fireEvent.click(container.querySelector('button[aria-label="New folder"]')!)
    await settle()
    const field = container.querySelector('.pbx-rename') as HTMLInputElement
    fireEvent.change(field, { target: { value: 'Semester 2' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await settle()
    const folders = settings.polyboxFolders as { id: string; name: string }[]
    expect(folders.map(folder => folder.name)).toEqual(['Semester 2'])
    const folderRow = () => container.querySelector<HTMLElement>('.pbx-row.folder')!
    expect(folderRow().getAttribute('aria-expanded')).toBe('true')
    // Rows 28px apart, top to bottom: the folder, then the two subjects.
    const place = () => [...container.querySelectorAll<HTMLElement>('[data-row]')].forEach((row, index) => { row.getBoundingClientRect = () => ({ top: index * 28, bottom: index * 28 + 28, height: 28, left: 0, right: 200, width: 200, x: 0, y: index * 28, toJSON: () => ({}) }) })
    place()
    const list = container.querySelector<HTMLElement>('.pbx-list')!
    list.setPointerCapture = () => undefined
    list.releasePointerCapture = () => undefined
    const physik = container.querySelector<HTMLElement>(`[data-subject="ZyXwVu9876543"]`)!
    fireEvent.pointerDown(physik, { button: 0, pointerId: 1, clientX: 20, clientY: 70 })
    fireEvent.pointerMove(list, { pointerId: 1, clientX: 20, clientY: 40 })
    fireEvent.pointerMove(list, { pointerId: 1, clientX: 20, clientY: 14 })
    expect(folderRow().className).toContain('drop-into')
    fireEvent.pointerUp(list, { pointerId: 1, clientX: 20, clientY: 14 })
    await settle()
    expect(settings.polyboxLinks).toEqual([{ name: 'Analysis I', url: SHARE }, { name: 'Physik I', url: OTHER, folder: folders[0].id }])
    expect([...container.querySelectorAll('[data-row]')].map(row => row.textContent)).toEqual(['Semester 21', 'Physik I', 'Analysis I'])
    // The folder icon shows it open; a click closes it and hides its subject.
    fireEvent.click(folderRow())
    await settle()
    expect(settings.polyboxCollapsed).toEqual([folders[0].id])
    expect(folderRow().getAttribute('aria-expanded')).toBe('false')
    expect([...container.querySelectorAll('[data-row]')].map(row => row.textContent)).toEqual(['Semester 21', 'Analysis I'])
    fireEvent.click(folderRow())
    await settle()
    // Dropped below the last row, a subject lands at the top level.
    place()
    const analysis = container.querySelector<HTMLElement>(`[data-subject="AbCdEf1234567"]`)!
    fireEvent.pointerDown(analysis, { button: 0, pointerId: 2, clientX: 20, clientY: 70 })
    fireEvent.pointerMove(list, { pointerId: 2, clientX: 20, clientY: 80 })
    fireEvent.pointerMove(list, { pointerId: 2, clientX: 20, clientY: 120 })
    expect(list.className).toContain('drop-root')
    fireEvent.pointerUp(list, { pointerId: 2 })
    await settle()
    expect((settings.polyboxLinks as { url: string; folder?: string }[]).find(link => link.url === SHARE)?.folder).toBeUndefined()
  })

  it('nests folders at most three deep and removing one keeps its subjects', async () => {
    const settings: Record<string, unknown> = {
      polyboxLinks: [{ name: 'Analysis I', url: SHARE, folder: 'f-cccccccc' }],
      polyboxFolders: [{ id: 'f-aaaaaaaa', name: 'A' }, { id: 'f-bbbbbbbb', name: 'B', parent: 'f-aaaaaaaa' }, { id: 'f-cccccccc', name: 'C', parent: 'f-bbbbbbbb' }]
    }
    const { container, menus, choose } = harness('panel', settings)
    await settle()
    expect([...container.querySelectorAll<HTMLElement>('[data-row]')].map(row => `${row.style.getPropertyValue('--pbx-depth')}:${row.textContent}`)).toEqual(['0:A1', '1:B1', '2:C1', '3:Analysis I'])
    choose(null)
    fireEvent.contextMenu(container.querySelector('[data-id="f-cccccccc"]')!)
    await settle()
    expect(menus.at(-1)!.find(item => item.id === 'sub')).toMatchObject({ enabled: false })
    choose('delete')
    fireEvent.contextMenu(container.querySelector('[data-id="f-bbbbbbbb"]')!)
    await settle()
    expect(settings.polyboxFolders).toEqual([{ id: 'f-aaaaaaaa', name: 'A' }, { id: 'f-cccccccc', name: 'C', parent: 'f-aaaaaaaa' }])
    expect(settings.polyboxLinks).toEqual([{ name: 'Analysis I', url: SHARE, folder: 'f-cccccccc' }])
  })
})

describe('Polybox download and sync', () => {
  const SYNCED = { polyboxLinks: [{ name: 'Analysis I', url: SHARE, sync: true }] }
  const names = (container: Element) => [...container.querySelectorAll('.pbx-file-name')].map(name => name.textContent)
  const button = (container: Element) => container.querySelector<HTMLButtonElement>('.pbx-sync')!
  const asked = (calls: [string, Record<string, unknown>][], name: string) => calls.filter(([called]) => called === name).map(([, input]) => input)

  it('turns the download on with a click, shows how far it is, and offers Sync now and Stop syncing', async () => {
    const { container, settings, calls, backend, emit, menus, choose } = harness('page', { polyboxLinks: [{ name: 'Analysis I', url: SHARE, folder: 'f-aaaaaaaa' }] }, 'polybox:AbCdEf1234567')
    await settle()
    expect(asked(calls, 'polybox.sync')).toEqual([])
    expect(asked(calls, 'polybox.saved')).toEqual([])
    expect(button(container).getAttribute('aria-label')).toBe('Download and sync')
    expect([...container.querySelectorAll('.poly-page-head .poly-icon-btn')].map(element => element.className.split(' ')[1] ?? '')).toEqual(['', 'pbx-sync', 'pbx-copy', ''])
    backend.status = { ...SYNC_IDLE, state: 'running' }
    fireEvent.click(button(container))
    await settle()
    expect(settings.polyboxLinks).toEqual([{ name: 'Analysis I', url: SHARE, folder: 'f-aaaaaaaa', sync: true }])
    expect(asked(calls, 'polybox.sync')).toEqual([{ token: 'AbCdEf1234567' }])
    expect(container.querySelector('.pbx-progress')).toBeNull()
    emit({ state: 'running', done: 3, total: 12, bytes: 2_000_000, totalBytes: 8_000_000 })
    expect(container.querySelector('.pbx-progress')?.textContent).toBe('3 of 12 files, 2 MB of 8 MB')
    expect(container.querySelector<HTMLElement>('.pbx-progress-line')!.style.width).toBe('25%')
    expect(button(container).title).toBe('3 of 12 files, 2 MB of 8 MB')
    emit({ state: 'done', done: 12, total: 12, bytes: 8_000_000, totalBytes: 8_000_000, at: new Date().toISOString() })
    expect(container.querySelector('.pbx-progress')).toBeNull()
    expect(button(container).title).toMatch(/^Downloaded, synced /)
    expect(button(container).className).toContain(' on')
    choose('syncNow')
    fireEvent.click(button(container))
    await settle()
    expect(menus.at(-1)?.map(item => item.label)).toEqual(['Sync now', 'Stop syncing'])
    expect(asked(calls, 'polybox.sync')).toEqual([{ token: 'AbCdEf1234567' }, { token: 'AbCdEf1234567' }])
    choose('unsync')
    fireEvent.click(button(container))
    await settle()
    expect(settings.polyboxLinks).toEqual([{ name: 'Analysis I', url: SHARE, folder: 'f-aaaaaaaa' }])
    expect(asked(calls, 'polybox.unsync')).toEqual([{ token: 'AbCdEf1234567' }])
    expect(button(container).getAttribute('aria-label')).toBe('Download and sync')
    // What an ended download still reports changes nothing.
    emit({ state: 'running', done: 1, total: 12 })
    expect(container.querySelector('.pbx-progress')).toBeNull()
  })

  it('says what could not be downloaded and why a download stopped', async () => {
    const { container, emit } = harness('page', { ...SYNCED }, 'polybox:AbCdEf1234567')
    await settle()
    emit({ state: 'done', done: 3, total: 3, failed: 2, at: '2026-12-01T10:00:00.000Z' })
    expect(container.querySelector('.poly-note')?.textContent).toBe('Files that could not be downloaded: 2')
    emit({ state: 'error', error: 'storageError' })
    expect(container.querySelector('.poly-note')?.textContent).toBe('Not synced: The files could not be saved. Check the free space on this computer.')
    expect(button(container).className).toContain('error')
    emit({ state: 'done', at: '2026-12-01T10:00:00.000Z' })
    expect(container.querySelector('.poly-note')).toBeNull()
  })

  it('shows the saved listing while Polybox is asked, then Polybox\'s own, and the new one after a sync', async () => {
    let answer = () => undefined as void
    const hold = new Promise<void>(resolve => { answer = resolve })
    const { container, calls, backend, emit } = harness('page', { ...SYNCED }, 'polybox:AbCdEf1234567', undefined, { hold, saved: { '': [ROOT[2]] } })
    await settle()
    expect(names(container)).toEqual(['Serie 2.pdf'])
    expect(asked(calls, 'polybox.saved')).toEqual([{ token: 'AbCdEf1234567', path: '' }])
    expect(asked(calls, 'polybox.sync')).toEqual([{ token: 'AbCdEf1234567', maxAgeMs: 600_000 }])
    answer()
    await settle()
    expect(names(container)).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    emit({ state: 'done', at: '2026-12-01T10:00:00.000Z' })
    await settle()
    backend.saved[''] = [ROOT[0]]
    emit({ state: 'done', at: '2026-12-01T10:20:00.000Z' })
    await settle()
    expect(names(container)).toEqual(['Serie 10.pdf'])
    fireEvent.click(container.querySelector('button[aria-label="Refresh"]')!)
    await settle()
    expect(asked(calls, 'polybox.sync').at(-1)).toEqual({ token: 'AbCdEf1234567' })
  })

  it('lists and opens a downloaded subject offline, with the error as a note only', async () => {
    const status: SyncStatus = { ...SYNC_IDLE, state: 'error', error: 'networkError', at: '2026-12-01T10:00:00.000Z' }
    const { container, ownData, pages, calls } = harness('page', { ...SYNCED }, 'polybox:AbCdEf1234567', undefined, { offline: true, status, saved: { '': ROOT, 'Übungsstunden': LESSONS } })
    await settle()
    expect(names(container)).toEqual(['Übungsstunden', 'Serie 2.pdf', 'Serie 10.pdf'])
    // Said once, by the listing; the tick stays, since the files are there.
    expect([...container.querySelectorAll('.poly-note')].map(note => note.textContent)).toEqual(['Polybox could not be read. Check the connection; right after a Valley update, restart Valley.'])
    expect(button(container).className).not.toContain('error')
    fireEvent.doubleClick(container.querySelector('[data-path="Serie 2.pdf"]')!)
    await settle()
    expect(ownData).toHaveBeenLastCalledWith('polybox/AbCdEf1234567/Serie 2.pdf', { newTab: false, title: 'Serie 2.pdf', link: { instanceId: 'polybox:AbCdEf1234567', state: { page: 'polybox:AbCdEf1234567', folder: '', file: 'Serie 2.pdf' } }, crumbs: [{ label: 'Analysis I', link: { instanceId: 'polybox:AbCdEf1234567', state: { page: 'polybox:AbCdEf1234567', folder: '' } } }] })
    await act(() => pages.openFile('AbCdEf1234567', 'Übungsstunden/Lektion 01.pdf'))
    expect(ownData).toHaveBeenLastCalledWith('polybox/AbCdEf1234567/Übungsstunden/Lektion 01.pdf', expect.objectContaining({ newTab: false, title: 'Lektion 01.pdf' }))
    expect(asked(calls, 'polybox.keep').at(-1)).toHaveProperty('size')
    fireEvent.click(container.querySelector('[data-path="Übungsstunden"]')!)
    await settle()
    expect(names(container)).toEqual(['Lektion 01.pdf'])
  })

  it('still asks for the password of a downloaded share whose password changed, above its saved listing', async () => {
    const { container, calls } = harness('page', { ...SYNCED }, 'polybox:AbCdEf1234567', { password: 'neu' }, { saved: { '': ROOT } })
    await settle()
    expect(names(container)).toHaveLength(3)
    fireEvent.change(container.querySelector('.pbx-lock-input')!, { target: { value: 'neu' } })
    fireEvent.submit(container.querySelector('.pbx-lock')!)
    await settle()
    expect(container.querySelector('.pbx-lock')).toBeNull()
    expect(asked(calls, 'polybox.sync')).toHaveLength(2)
  })

  it('marks downloaded subjects in the sidebar, offers the same in their menu and follows only while it is shown', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const status: SyncStatus = { ...SYNC_IDLE, state: 'done', at: new Date().toISOString() }
      const { container, settings, calls, backend, emit, menus, choose, unmount } = harness('panel', { polyboxLinks: [{ name: 'Analysis I', url: SHARE, sync: true }, { name: 'Physik I', url: OTHER }] }, undefined, undefined, { status })
      await settle()
      const rows = () => [...container.querySelectorAll('.pbx-row')]
      expect(rows().map(row => row.lastElementChild?.className)).toEqual(['pbx-row-sync downloaded', 'pbx-row-name'])
      expect(rows()[0].getAttribute('title')).toContain('Downloaded, synced')
      expect(asked(calls, 'polybox.sync')).toEqual([{ token: 'AbCdEf1234567', maxAgeMs: 600_000 }])
      emit({ state: 'running', done: 1, total: 4, bytes: 10, totalBytes: 40 })
      expect(rows()[0].querySelector('.pbx-row-sync')?.textContent).toBe('25%')
      choose(null)
      fireEvent.contextMenu(rows()[0])
      await settle()
      expect(menus.at(-1)!.find(item => item.id === 'syncNow')).toMatchObject({ enabled: false })
      choose('sync')
      fireEvent.contextMenu(rows()[1])
      await settle()
      expect((settings.polyboxLinks as { sync?: boolean }[]).map(link => link.sync)).toEqual([true, true])
      choose('unsync')
      fireEvent.contextMenu(rows()[0])
      await settle()
      expect(asked(calls, 'polybox.unsync')).toEqual([{ token: 'AbCdEf1234567' }])
      const before = asked(calls, 'polybox.sync').length
      act(() => { vi.advanceTimersByTime(15 * 60_000) })
      expect(asked(calls, 'polybox.sync').slice(before)).toEqual([{ token: 'ZyXwVu9876543', maxAgeMs: 600_000 }])
      // Renaming keeps it; closing the sidebar ends the listener and the timer.
      fireEvent.doubleClick(rows()[1])
      const field = container.querySelector('.pbx-rename') as HTMLInputElement
      fireEvent.change(field, { target: { value: 'Physik' } })
      fireEvent.keyDown(field, { key: 'Enter' })
      await settle()
      expect(settings.polyboxLinks).toContainEqual({ name: 'Physik', url: OTHER, sync: true })
      expect(backend.listening).toBe(1)
      unmount()
      expect(backend.listening).toBe(0)
      act(() => { vi.advanceTimersByTime(60 * 60_000) })
      expect(asked(calls, 'polybox.sync')).toHaveLength(before + 1)
    } finally { vi.useRealTimers() }
  })
})
