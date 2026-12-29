import { describe, expect, it, vi } from 'vitest'
import type { PluginBackendApi } from '@valley/plugin-sdk'
import { basicValue, downloadName, registerPolybox } from '../src/backend/polybox'
import { shareDavUrl, type PolyboxFile, type SyncStatus } from '../src/polybox/model'

const base64 = (text: string) => Buffer.from(text, 'utf-8').toString('base64')
const TOKEN = 'AbCdEf1234567'
/** A trimmed Nextcloud 31 answer to PROPFIND on a public share (invented names). */
const MULTISTATUS = `<?xml version="1.0"?>
<d:multistatus xmlns:d="DAV:" xmlns:s="http://sabredav.org/ns" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns">
 <d:response><d:href>/public.php/dav/files/${TOKEN}/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype><d:getlastmodified>Fri, 27 Nov 2026 13:02:21 GMT</d:getlastmodified></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>
 <d:response><d:href>/public.php/dav/files/${TOKEN}/%c3%9cbungsstunden/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype><d:getlastmodified>Fri, 27 Nov 2026 13:02:21 GMT</d:getlastmodified></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>
 <d:response><d:href>/public.php/dav/files/${TOKEN}/Serie%201.pdf</d:href><d:propstat><d:prop><d:resourcetype/><d:getcontentlength>80490</d:getcontentlength><d:getcontenttype>application/pdf</d:getcontenttype><d:getlastmodified>Thu, 17 Sep 2026 18:45:41 GMT</d:getlastmodified><nc:upload_time>1789670741</nc:upload_time></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>
</d:multistatus>`

type Request = { url: string; method?: string; headers?: Record<string, string>; credential?: { handle: string; placement: string; name: string; prefix?: string }; auth?: string }
function backend(answer: (request: Request) => { status: number; body: string; headers?: Record<string, string> }) {
  const handlers = new Map<string, (payload: unknown) => unknown>()
  const requests: Request[] = []
  /** The host's credential store: values by name, handles resolving to the value they were made for. */
  const secrets = new Map<string, string>()
  const handles = new Map<string, string>()
  const credentials = {
    state: vi.fn(async (name: string) => secrets.has(name) ? 'ok' : 'absent'),
    set: vi.fn(async (name: string, value: string) => { secrets.set(name, value) }),
    delete: vi.fn(async (name: string) => { secrets.delete(name) }),
    handle: vi.fn(async (name: string) => { const id = `h${handles.size}`; handles.set(id, secrets.get(name)!); return id })
  }
  const fetch = vi.fn(async (request: Request & { maxResponseBytes?: number }) => {
    if (request.maxResponseBytes === undefined || request.maxResponseBytes > 4 * 1024 * 1024) throw new Error('maxResponseBytes too large')
    const sent = { ...request, ...(request.credential ? { auth: `${request.credential.prefix ?? ''}${handles.get(request.credential.handle)}` } : {}) }
    requests.push(sent)
    const { status, body, headers } = answer(sent)
    return { status, headers: { 'Content-Type': 'application/xml', ...headers }, bodyBase64: base64(body) }
  })
  const realm = new Map<string, { size: number; mtimeMs: number }>()
  const writes: string[] = []
  const texts = new Map<string, string>()
  const events: { token: string; status: SyncStatus }[] = []
  const sizes = new Map<string, number>()
  const sizeOf = (url: string) => sizes.get(decodeURIComponent(url)) ?? 80490
  const download = vi.fn(async (request: { url: string; maxBytes: number; requestId: string }) => ({ handle: `dl:${request.url}`, name: 'x', size: sizeOf(request.url), sha256: '' }))
  const storage = {
    open: vi.fn(async (_input: { area: string; path: string }) => ({ handle: 'g1', path: '/realm/.valley/plugins/data/mavt.poly/polybox', kind: 'directory', mode: 'write' })),
    list: vi.fn(async ({ path }: { path: string }) => {
      const below = path ? `${path}/` : ''
      const entries = new Map<string, { name: string; kind: string; size: number; mtimeMs: number }>()
      for (const [key, value] of realm) if (key.startsWith(below)) {
        const [name, ...rest] = key.slice(below.length).split('/')
        entries.set(name, rest.length ? { name, kind: 'directory', size: 0, mtimeMs: 0 } : { name, kind: 'file', ...value })
      }
      if (!path) entries.set('notes.txt', { name: 'notes.txt', kind: 'file', size: 1, mtimeMs: 0 })
      return [...entries.values()]
    }),
    read: vi.fn(async ({ path }: { path: string }) => { if (!texts.has(path) || !realm.has(path)) throw new Error('ENOENT'); return texts.get(path)! }),
    write: vi.fn(async ({ path }: { path: string }, text: string) => { texts.set(path, text); realm.set(path, { size: text.length, mtimeMs: 0 }) }),
    move: vi.fn(async ({ path: from }: { path: string }, { path: to }: { path: string }) => { realm.set(to, realm.get(from)!); realm.delete(from); for (let i = 0; i < writes.length; i++) if (writes[i].startsWith(`${from} `)) writes[i] = to + writes[i].slice(from.length) }),
    remove: vi.fn(async ({ path }: { path: string }) => { for (const key of [...realm.keys()]) if (key === path || key.startsWith(`${path}/`)) realm.delete(key) }),
    close: vi.fn(async () => undefined),
    stat: vi.fn(async ({ path }: { path: string }) => realm.has(path) ? { name: path, kind: 'file', ...realm.get(path)! } : null),
    mkdir: vi.fn(async () => undefined),
    importFile: vi.fn(async ({ path }: { path: string }, handle: string) => { writes.push(`${path} <- ${handle}`); realm.set(path, { size: sizeOf(handle.slice(3)), mtimeMs: 0 }) }),
    writeBytes: vi.fn(async ({ path }: { path: string }, data: string, append?: boolean) => { const size = Buffer.from(data, 'base64').length; writes.push(`${path} ${append ? '+=' : '='} ${size}`); realm.set(path, { size: (append ? realm.get(path)?.size ?? 0 : 0) + size, mtimeMs: 0 }) }),
    reveal: vi.fn(async (_location: { handle: string; path: string }) => undefined),
    setTimes: vi.fn(async ({ path }: { path: string }, modifiedAt: number) => { realm.get(path)!.mtimeMs = modifiedAt })
  }
  const files = { release: vi.fn(async () => undefined) }
  const cancel = vi.fn(async (_requestId: string) => true)
  const api = { rpc: { handle: (name: string, fn: (payload: unknown) => unknown) => { handlers.set(name, fn); return () => handlers.delete(name) }, emit: (_event: string, payload: { token: string; status: SyncStatus }) => { events.push(payload) } }, network: { fetch, download, cancel }, credentials, storage, files, realm: { info: vi.fn(async () => { throw new Error('Realm access is not declared') }) } }
  const dispose = registerPolybox(api as unknown as PluginBackendApi)
  const call = <T>(name: string, payload: unknown) => handlers.get(name)!(payload) as Promise<T>
  return { call, requests, dispose, writes, realm, download, files, storage, secrets, texts, events, sizes, cancel, fetch }
}

describe('Polybox backend', () => {
  it('lists a public share through WebDAV without a login, keeps it two minutes and reads again on Refresh', async () => {
    const { call, requests } = backend(() => ({ status: 207, body: MULTISTATUS }))
    const files = await call<PolyboxFile[]>('polybox.list', { token: TOKEN, path: '' })
    expect(requests[0]).toMatchObject({ method: 'PROPFIND', url: `https://polybox.ethz.ch/public.php/dav/files/${TOKEN}/` })
    expect(requests[0].headers?.Depth).toBe('1')
    expect(Buffer.from((requests[0] as { bodyBase64?: string }).bodyBase64 ?? '', 'base64').toString()).toContain('upload_time')
    expect(Object.keys(requests[0].headers ?? {}).some(name => name.toLowerCase() === 'authorization')).toBe(false)
    expect(files).toEqual([
      { name: 'Übungsstunden', path: 'Übungsstunden', isFolder: true, modified: '2026-11-27T13:02:21.000Z', url: `https://polybox.ethz.ch/public.php/dav/files/${TOKEN}/%c3%9cbungsstunden/` },
      { name: 'Serie 1.pdf', path: 'Serie 1.pdf', isFolder: false, size: 80490, created: '2026-09-17T18:45:41.000Z', modified: '2026-09-17T18:45:41.000Z', type: 'application/pdf', url: `https://polybox.ethz.ch/public.php/dav/files/${TOKEN}/Serie%201.pdf` }
    ])
    await call('polybox.list', { token: TOKEN, path: '' })
    expect(requests).toHaveLength(1)
    await call('polybox.list', { token: TOKEN, path: '', fresh: true })
    expect(requests).toHaveLength(2)
    await call('polybox.list', { token: TOKEN, path: 'Übungsstunden' })
    expect(requests[2].url).toBe(`https://polybox.ethz.ch/public.php/dav/files/${TOKEN}/%C3%9Cbungsstunden/`)
  })

  it('refuses bad tokens and paths, and names a locked or missing share', async () => {
    const { call } = backend(request => ({ status: request.url.includes('Gone') ? 404 : request.url.includes('Closed') ? 403 : 401, body: '' }))
    await expect(call('polybox.list', { token: 'x', path: '' })).rejects.toThrow('invalidInput')
    await expect(call('polybox.list', { token: TOKEN, path: '../x' })).rejects.toThrow('invalidInput')
    await expect(call('polybox.list', { token: TOKEN, path: '' })).rejects.toThrow('polyboxPassword')
    await expect(call('polybox.list', { token: TOKEN, path: 'Closed' })).rejects.toThrow('polyboxLocked')
    await expect(call('polybox.list', { token: TOKEN, path: 'Gone' })).rejects.toThrow('notFound')
  })

  it('reads the share title from its public page', async () => {
    const { call, requests } = backend(() => ({ status: 200, body: '<head><meta property="og:title" content="Analysis I - HS26 - MAVT - H&ouml;cker"></head>' }))
    expect(await call('polybox.title', { token: TOKEN })).toBe('Analysis I - HS26 - MAVT - Höcker')
    expect(requests[0]).toMatchObject({ method: 'GET', url: `https://polybox.ethz.ch/index.php/s/${TOKEN}` })
  })

  it('keeps a file in Polybox\'s data folder, downloading it again only when the share\'s copy changed, and forgets removed shares', async () => {
    const one = `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:"><d:response><d:href>/public.php/dav/files/${TOKEN}/%c3%9cbungen/Serie%201.pdf</d:href><d:propstat><d:prop><d:resourcetype/><d:getcontentlength>80490</d:getcontentlength><d:getlastmodified>Thu, 17 Sep 2026 18:45:41 GMT</d:getlastmodified></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>`
    const { call, requests, writes, realm, download, files, storage } = backend(() => ({ status: 207, body: one }))
    const path = await call<string>('polybox.keep', { token: TOKEN, path: 'Übungen/Serie 1.pdf' })
    expect(path).toBe(`.valley/plugins/data/mavt.poly/polybox/${TOKEN}/Übungen/Serie 1.pdf`)
    expect(storage.open).toHaveBeenCalledWith({ area: 'metadata', path: 'plugins/data/mavt.poly/polybox', kind: 'directory', mode: 'write' })
    expect(requests[0]).toMatchObject({ method: 'PROPFIND', url: `https://polybox.ethz.ch/public.php/dav/files/${TOKEN}/%C3%9Cbungen/Serie%201.pdf` })
    expect(download).toHaveBeenCalledWith(expect.objectContaining({ url: `https://polybox.ethz.ch/public.php/dav/files/${TOKEN}/%c3%9cbungen/Serie%201.pdf`, maxBytes: 80490, name: 'polybox.pdf' }))
    expect(['Wie füge ich eine Polybox hinzu?.pdf', 'Links (Kahoot, etc.).md', 'README', 'a.tar.gz'].map(downloadName)).toEqual(['polybox.pdf', 'polybox.md', 'polybox', 'polybox.gz'])
    expect(writes).toEqual([`${TOKEN}/Übungen/Serie 1.pdf <- dl:https://polybox.ethz.ch/public.php/dav/files/${TOKEN}/%c3%9cbungen/Serie%201.pdf`])
    expect(realm.get(`${TOKEN}/Übungen/Serie 1.pdf`)?.mtimeMs).toBe(Date.parse('2026-09-17T18:45:41Z'))
    expect(files.release).toHaveBeenCalledTimes(1)
    // Unchanged on the share: the kept copy opens without a second download; a newer copy replaces it.
    await call('polybox.keep', { token: TOKEN, path: 'Übungen/Serie 1.pdf' })
    expect(download).toHaveBeenCalledTimes(1)
    realm.get(`${TOKEN}/Übungen/Serie 1.pdf`)!.mtimeMs = 0
    await call('polybox.keep', { token: TOKEN, path: 'Übungen/Serie 1.pdf' })
    expect(download).toHaveBeenCalledTimes(2)
    await expect(call('polybox.keep', { token: TOKEN, path: '' })).rejects.toThrow('invalidInput')
    // Removing the share removes its folder; a prune keeps only listed shares and never touches other files.
    realm.set('ZyXwVu9876543/a.pdf', { size: 1, mtimeMs: 0 })
    expect(await call('polybox.forget', { keep: ['ZyXwVu9876543'] })).toBe(1)
    expect([...realm.keys()]).toEqual(['ZyXwVu9876543/a.pdf'])
    expect(await call('polybox.forget', { token: 'ZyXwVu9876543' })).toBe(1)
    expect(realm.size).toBe(0)
    await expect(call('polybox.forget', { token: '../x' })).rejects.toThrow('invalidInput')
  })

  it('opens a listed file without asking Polybox first, asks again when the listing is out of date, and shows it in Finder', async () => {
    const one = `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:"><d:response><d:href>/public.php/dav/files/${TOKEN}/Serie%201.pdf</d:href><d:propstat><d:prop><d:resourcetype/><d:getcontentlength>80490</d:getcontentlength><d:getlastmodified>Thu, 17 Sep 2026 18:45:41 GMT</d:getlastmodified></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>`
    const { call, requests, realm, download, storage } = backend(() => ({ status: 207, body: one }))
    const known = { token: TOKEN, path: 'Serie 1.pdf', size: 80490, modified: '2026-09-17T18:45:41.000Z' }
    await call('polybox.keep', known)
    expect(requests).toHaveLength(0)
    expect(download).toHaveBeenLastCalledWith(expect.objectContaining({ url: `https://polybox.ethz.ch/public.php/dav/files/${TOKEN}/Serie%201.pdf`, maxBytes: 80490 }))
    expect(realm.get(`${TOKEN}/Serie 1.pdf`)?.mtimeMs).toBe(Date.parse('2026-09-17T18:45:41Z'))
    await call('polybox.keep', known)
    expect(requests).toHaveLength(0)
    expect(download).toHaveBeenCalledTimes(1)
    await call('polybox.reveal', known)
    expect(storage.reveal).toHaveBeenLastCalledWith({ handle: 'g1', path: `${TOKEN}/Serie 1.pdf` })
    // The share's copy grew since the listing: the download is refused, so the file is asked for as it is now.
    realm.clear()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    download.mockRejectedValueOnce(new Error('Download exceeds its limit'))
    await call('polybox.keep', { ...known, size: 10 })
    expect(requests.map(request => request.method)).toEqual(['PROPFIND'])
    expect(download).toHaveBeenLastCalledWith(expect.objectContaining({ maxBytes: 80490 }))
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('unlocks a password share: a rejected password is never stored, an accepted one lists, names and downloads the share', async () => {
    const auth = `Basic ${basicValue('Gr\u00fcn 7')}`
    const pdf = 'x'.repeat(7 * 1024 * 1024 + 5)
    const stat = `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:"><d:response><d:href>/public.php/dav/files/${TOKEN}/Serie%201.pdf</d:href><d:propstat><d:prop><d:resourcetype/><d:getcontentlength>${pdf.length}</d:getcontentlength><d:getlastmodified>Thu, 17 Sep 2026 18:45:41 GMT</d:getlastmodified></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>`
    const { call, requests, secrets, writes, realm, download } = backend(request => {
      if (request.url.startsWith('https://polybox.ethz.ch/index.php/s/')) return { status: 303, body: '' }
      if (request.auth !== auth) return { status: 401, body: '' }
      if (request.method === 'GET') {
        const [, from, to] = /bytes=(\d+)-(\d+)/.exec(request.headers?.Range ?? '')!.map(Number)
        return { status: 206, body: pdf.slice(from, to + 1), headers: { 'Content-Range': `bytes ${from}-${Math.min(to, pdf.length - 1)}/${pdf.length}` } }
      }
      if (request.headers?.Depth === '0' && request.url.endsWith(`${TOKEN}/`)) return { status: 207, body: `<d:multistatus xmlns:d="DAV:"><d:response><d:href>/public.php/dav/files/${TOKEN}/</d:href><d:propstat><d:prop><d:displayname>Analysis I &amp; II</d:displayname></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>` }
      return { status: 207, body: request.url.endsWith('.pdf') ? stat : MULTISTATUS }
    })
    await expect(call('polybox.list', { token: TOKEN, path: '' })).rejects.toThrow('polyboxPassword')
    expect(await call('polybox.title', { token: TOKEN })).toBe('')
    expect(await call('polybox.unlock', { token: TOKEN, password: 'wrong' })).toEqual({ ok: false, reason: 'rejected' })
    expect([...secrets.keys()]).toEqual([])
    expect(await call('polybox.unlock', { token: TOKEN, password: 'Gr\u00fcn 7' })).toEqual({ ok: true })
    expect([...secrets.keys()]).toEqual([`polybox.${TOKEN}`])
    expect(await call<PolyboxFile[]>('polybox.list', { token: TOKEN, path: '' })).toHaveLength(2)
    expect(requests.at(-1)!.credential).toMatchObject({ placement: 'header', name: 'Authorization', prefix: 'Basic ' })
    expect(await call('polybox.title', { token: TOKEN })).toBe('Analysis I & II')
    // Downloads cannot carry a credential, so a password share's file arrives in byte ranges under the host's response limit.
    expect(await call<string>('polybox.keep', { token: TOKEN, path: 'Serie 1.pdf' })).toBe(`.valley/plugins/data/mavt.poly/polybox/${TOKEN}/Serie 1.pdf`)
    expect(download).not.toHaveBeenCalled()
    expect(writes).toEqual([`${TOKEN}/Serie 1.pdf = ${3 * 1024 * 1024}`, `${TOKEN}/Serie 1.pdf += ${3 * 1024 * 1024}`, `${TOKEN}/Serie 1.pdf += ${1024 * 1024 + 5}`])
    expect(realm.get(`${TOKEN}/Serie 1.pdf`)).toEqual({ size: pdf.length, mtimeMs: Date.parse('2026-09-17T18:45:41Z') })
    // Removing the share forgets its password too.
    await call('polybox.forget', { token: TOKEN })
    expect(secrets.size).toBe(0)
    await expect(call('polybox.unlock', { token: TOKEN, password: '' })).rejects.toThrow('invalidInput')
  })
})

const FOLDER = 'application/folder'
type Remote = Record<string, { size: number; modified?: string } | typeof FOLDER>
const DAY = 'Thu, 17 Sep 2026 18:45:41 GMT'
const encode = (path: string) => path.split('/').map(encodeURIComponent).join('/')
/** A whole invented share: files with their size, folders, and what the network does. */
function share(remote: Remote, options: { password?: string } = {}) {
  const state = { offline: false, failing: new Set<string>(), odd: new Set<string>() }
  const entry = (path: string) => {
    const value = remote[path]
    const folder = path === '' || value === FOLDER
    return `<d:response><d:href>/public.php/dav/files/${TOKEN}/${encode(path)}${folder && path ? '/' : ''}</d:href><d:propstat><d:prop>${folder ? '<d:resourcetype><d:collection/></d:resourcetype>' : `<d:resourcetype/><d:getcontentlength>${(value as { size: number }).size}</d:getcontentlength><d:getlastmodified>${(value as { modified?: string }).modified ?? DAY}</d:getlastmodified>`}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`
  }
  const host = backend(request => {
    if (state.offline) throw new Error('net::ERR_INTERNET_DISCONNECTED')
    if (options.password && request.auth !== `Basic ${basicValue(options.password)}`) return { status: 401, body: '' }
    const path = decodeURIComponent(request.url.slice(shareDavUrl(TOKEN).length)).replace(/\/$/, '')
    if (state.failing.has(path)) return { status: 503, body: '' }
    if (request.method === 'GET') {
      const [, from, to] = /bytes=(\d+)-(\d+)/.exec(request.headers?.Range ?? '')!.map(Number)
      const { size } = remote[path] as { size: number }
      return { status: 206, body: 'x'.repeat(to - from + 1), headers: { 'Content-Range': `bytes ${from}-${to}/${size}` } }
    }
    if (path && !remote[path]) return { status: 404, body: '' }
    const children = Object.keys(remote).filter(key => key !== path && key.startsWith(path ? `${path}/` : '') && !key.slice(path ? path.length + 1 : 0).includes('/'))
    const shown = request.headers?.Depth === '0' ? [path] : state.odd.has(path) ? children : [path, ...children]
    return { status: 207, body: `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${shown.map(entry).join('')}</d:multistatus>` }
  })
  const sizes = () => { host.sizes.clear(); for (const [path, value] of Object.entries(remote)) if (value !== FOLDER) host.sizes.set(`${shareDavUrl(TOKEN)}${path}`, value.size) }
  sizes()
  const settled = async () => { for (let i = 0; i < 400; i++) { await new Promise(resolve => setTimeout(resolve, 0)); if ((await host.call<SyncStatus>('polybox.status', { token: TOKEN })).state !== 'running') break } return host.call<SyncStatus>('polybox.status', { token: TOKEN }) }
  const sync = async (extra: object = {}) => { sizes(); await host.call('polybox.sync', { token: TOKEN, ...extra }); return settled() }
  const kept = () => [...host.realm.keys()].filter(path => !path.includes('/.')).map(path => path.slice(TOKEN.length + 1)).sort()
  return { ...host, remote, state, sync, settled, kept }
}
const COURSE = (): Remote => ({ 'Skript.pdf': { size: 900 }, 'Serien': FOLDER, 'Serien/Serie 1.pdf': { size: 100 }, 'Serien/Serie 2.pdf': { size: 200 }, 'Serien/constructor': FOLDER, 'Serien/constructor/L\u00f6sung.pdf': { size: 50 } })
const ALL = ['Serien/Serie 1.pdf', 'Serien/Serie 2.pdf', 'Serien/constructor/L\u00f6sung.pdf', 'Skript.pdf']

describe('Polybox download and sync', () => {
  it('downloads every file of the share, reports progress, and keeps the listing for the next start', async () => {
    const { sync, kept, download, events, call, realm, requests } = share(COURSE())
    expect(await call('polybox.status', { token: TOKEN })).toMatchObject({ state: 'idle' })
    expect(await call('polybox.saved', { token: TOKEN, path: '' })).toBeNull()
    const status = await sync()
    expect(status).toMatchObject({ state: 'done', done: 4, total: 4, bytes: 1250, totalBytes: 1250, failed: 0 })
    expect(Number.isFinite(Date.parse(status.at!))).toBe(true)
    expect(kept()).toEqual(ALL)
    expect(download).toHaveBeenCalledTimes(4)
    expect(events[0].status).toMatchObject({ state: 'running', done: 0 })
    expect(events.at(-1)).toEqual({ token: TOKEN, status })
    expect(realm.get(`${TOKEN}/Skript.pdf`)).toEqual({ size: 900, mtimeMs: Date.parse(DAY) })
    expect([...realm.keys()].some(path => path.includes('/.parts/'))).toBe(false)
    // The saved listing is the page's own, name and address included, also for a folder named like an object's own property.
    const saved = await call<PolyboxFile[]>('polybox.saved', { token: TOKEN, path: 'Serien/constructor' })
    expect(saved).toEqual(await call('polybox.list', { token: TOKEN, path: 'Serien/constructor' }))
    expect(await call('polybox.saved', { token: TOKEN, path: 'toString' })).toBeNull()
    await expect(call('polybox.saved', { token: TOKEN, path: '../x' })).rejects.toThrow('invalidInput')
    // A file opens without a request, and the page's listing comes from the walk.
    const before = requests.length
    await call('polybox.keep', { token: TOKEN, path: 'Skript.pdf', size: 900, modified: new Date(DAY).toISOString() })
    await call('polybox.list', { token: TOKEN, path: 'Serien' })
    expect(requests).toHaveLength(before)
  })

  it('downloads nothing again when nothing changed, replaces a changed file and removes a deleted one', async () => {
    const course = share(COURSE())
    await course.sync()
    const opens = course.storage.open.mock.calls.length
    expect(await course.sync()).toMatchObject({ state: 'done', done: 4, total: 4 })
    expect(course.download).toHaveBeenCalledTimes(4)
    // An unchanged share is compared folder by folder, never file by file.
    expect(course.storage.open.mock.calls.length - opens).toBeLessThanOrEqual(2)
    course.remote['Skript.pdf'] = { size: 950, modified: 'Fri, 18 Sep 2026 08:00:00 GMT' }
    delete course.remote['Serien/Serie 2.pdf']
    delete course.remote['Serien/constructor']
    delete course.remote['Serien/constructor/L\u00f6sung.pdf']
    expect(await course.sync()).toMatchObject({ state: 'done', done: 2, total: 2 })
    expect(course.download).toHaveBeenCalledTimes(5)
    expect(course.kept()).toEqual(['Serien/Serie 1.pdf', 'Skript.pdf'])
    expect(course.realm.get(`${TOKEN}/Skript.pdf`)).toEqual({ size: 950, mtimeMs: Date.parse('2026-09-18T08:00:00Z') })
    expect((await course.call<PolyboxFile[]>('polybox.saved', { token: TOKEN, path: 'Serien' })).map(file => file.name)).toEqual(['Serie 1.pdf'])
  })

  it('keeps a file the disk knows under another spelling, and replaces a file by a folder of its name', async () => {
    const course = share({ 'Serie 1.pdf': { size: 10 }, 'U\u0308bung.pdf': { size: 20 }, 'Notizen': { size: 30 } })
    await course.sync()
    delete course.remote['Serie 1.pdf']
    delete course.remote['U\u0308bung.pdf']
    delete course.remote.Notizen
    course.remote['serie 1.pdf'] = { size: 10 }
    course.remote['\u00dcbung.pdf'] = { size: 20 }
    course.remote.Notizen = FOLDER
    course.remote['Notizen/a.md'] = { size: 5 }
    await course.sync()
    expect(course.kept()).toContain('Serie 1.pdf')
    expect(course.kept()).toContain('U\u0308bung.pdf')
    expect(course.kept()).not.toContain('Notizen')
    expect(course.kept()).toContain('Notizen/a.md')
  })

  it('counts files that share a kept name instead of downloading them in turn', async () => {
    const course = share({ 'a:b.pdf': { size: 10 }, 'a b.pdf': { size: 20 } })
    expect(await course.sync()).toMatchObject({ state: 'done', done: 2, total: 2, failed: 1 })
    expect(await course.sync()).toMatchObject({ failed: 1 })
    expect(course.download).toHaveBeenCalledTimes(1)
  })

  it('removes nothing after a failed or incomplete walk, and nothing for an empty share', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const course = share(COURSE())
    const first = await course.sync()
    delete course.remote['Skript.pdf']
    course.state.failing.add('Serien/constructor')
    expect(await course.sync()).toMatchObject({ state: 'error', error: 'serviceError', at: first.at })
    expect(course.kept()).toEqual(ALL)
    // A folder's answer without the folder itself is not trusted: listed, but nothing is removed.
    course.state.failing.clear()
    course.state.odd.add('Serien')
    expect(await course.sync()).toMatchObject({ state: 'done' })
    expect(course.kept()).toEqual(ALL)
    course.state.odd.clear()
    for (const path of Object.keys(course.remote)) delete course.remote[path]
    expect(await course.sync()).toMatchObject({ state: 'done', total: 0 })
    expect(course.kept()).toEqual(ALL)
    warn.mockRestore()
  })

  it('stops after one failed listing offline, keeps the files and the saved listing, and waits before trying again by itself', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const course = share(COURSE())
    const first = await course.sync()
    course.state.offline = true
    const before = course.requests.length
    expect(await course.sync()).toMatchObject({ state: 'error', error: 'networkError', at: first.at })
    expect(course.requests.length - before).toBe(1)
    expect(course.kept()).toEqual(ALL)
    expect(await course.call('polybox.saved', { token: TOKEN, path: 'Serien' })).toHaveLength(3)
    expect(await course.call('polybox.keep', { token: TOKEN, path: 'Serien/Serie 1.pdf', size: 100, modified: new Date(DAY).toISOString() })).toBe(`.valley/plugins/data/mavt.poly/polybox/${TOKEN}/Serien/Serie 1.pdf`)
    await course.sync({ maxAgeMs: 600_000 })
    expect(course.requests.length - before).toBe(1)
    warn.mockRestore()
  })

  it('stops a download that loses the connection on the way instead of trying every file', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const remote: Remote = {}
    for (let i = 0; i < 40; i++) remote[`Serie ${i}.pdf`] = { size: 100 + i }
    const course = share(remote)
    course.download.mockImplementation(async () => { course.state.offline = true; throw new Error('net::ERR_INTERNET_DISCONNECTED') })
    expect(await course.sync()).toMatchObject({ state: 'error', error: 'networkError' })
    expect(course.download.mock.calls.length).toBeLessThanOrEqual(2)
    // Polybox still answers: one file that cannot be read is counted, the rest is downloaded.
    course.state.offline = false
    course.download.mockImplementation(async request => { if (request.url.includes('Serie%203.pdf')) throw new Error('Download failed (500)'); return { handle: `dl:${request.url}`, name: 'x', size: course.sizes.get(decodeURIComponent(request.url))!, sha256: '' } })
    expect(await course.sync()).toMatchObject({ state: 'done', done: 40, failed: 1 })
    expect(course.kept()).toHaveLength(39)
    // A full disk stops it after a few files.
    const full = share(remote)
    full.storage.importFile.mockRejectedValue(new Error('ENOSPC'))
    expect(await full.sync()).toMatchObject({ state: 'error', error: 'storageError' })
    expect(full.download.mock.calls.length).toBeLessThanOrEqual(12)
    warn.mockRestore()
  })

  it('syncs by itself only when the last one is older, and never twice at once', async () => {
    const course = share(COURSE())
    await Promise.all([course.call('polybox.sync', { token: TOKEN }), course.call('polybox.sync', { token: TOKEN })])
    await course.settled()
    expect(course.requests).toHaveLength(3)
    await course.sync({ maxAgeMs: 600_000 })
    expect(course.requests).toHaveLength(3)
    await course.sync({ maxAgeMs: 0 })
    expect(course.requests).toHaveLength(6)
  })

  it('stops at once, keeps what was downloaded, forgets the saved listing, and can be turned on again', async () => {
    const course = share(COURSE())
    await course.sync()
    const held = new Map<string, () => void>()
    course.remote['Skript.pdf'] = { size: 1000, modified: 'Fri, 18 Sep 2026 08:00:00 GMT' }
    delete course.remote['Serien/Serie 2.pdf']
    course.download.mockImplementationOnce(request => new Promise((_resolve, reject) => { held.set(request.requestId, () => reject(new Error('cancelled'))) }))
    course.cancel.mockImplementation(async id => { held.get(id)?.(); return true })
    await course.call('polybox.sync', { token: TOKEN })
    for (let i = 0; i < 200 && !held.size; i++) await new Promise(resolve => setTimeout(resolve, 0))
    expect(held.size).toBe(1)
    const stopped = course.call('polybox.unsync', { token: TOKEN })
    const again = course.call('polybox.sync', { token: TOKEN })
    await stopped
    expect(course.cancel).toHaveBeenCalledWith([...held.keys()][0])
    expect(course.kept()).toEqual(ALL)
    expect(course.texts.has(`${TOKEN}/.sync.json`) && course.realm.has(`${TOKEN}/.sync.json`)).toBe(false)
    await again
    expect(await course.settled()).toMatchObject({ state: 'done', done: 3 })
    expect(course.kept()).toEqual(['Serien/Serie 1.pdf', 'Serien/constructor/L\u00f6sung.pdf', 'Skript.pdf'])
    await course.call('polybox.unsync', { token: TOKEN })
    expect(await course.call('polybox.status', { token: TOKEN })).toMatchObject({ state: 'idle' })
    expect(await course.call('polybox.saved', { token: TOKEN, path: '' })).toBeNull()
    expect(course.events.at(-1)).toMatchObject({ status: { state: 'idle' } })
    expect(course.kept()).toHaveLength(3)
  })

  it('removes a subject in the middle of its download without leaving anything behind', async () => {
    const course = share(COURSE())
    let release = () => undefined as void
    course.download.mockImplementationOnce(request => new Promise(resolve => { release = () => resolve({ handle: `dl:${request.url}`, name: 'x', size: 900, sha256: '' }) }))
    course.cancel.mockImplementation(async () => { release(); return true })
    await course.call('polybox.sync', { token: TOKEN })
    for (let i = 0; i < 200 && !course.download.mock.calls.length; i++) await new Promise(resolve => setTimeout(resolve, 0))
    await course.call('polybox.forget', { token: TOKEN })
    await new Promise(resolve => setTimeout(resolve, 20))
    expect([...course.realm.keys()]).toEqual([])
    expect(course.storage.importFile.mock.calls.map(([, handle]) => handle).filter(handle => handle.endsWith(String(course.download.mock.calls[0][0].url)))).toEqual([])
  })

  it('keeps a file that was opened while the share was being read', async () => {
    const course = share({ ...COURSE() })
    await course.sync()
    course.realm.set(`${TOKEN}/Neu.pdf`, { size: 70, mtimeMs: 0 })
    await course.call('polybox.sync', { token: TOKEN })
    await course.call('polybox.keep', { token: TOKEN, path: 'Neu.pdf', size: 70 })
    await course.settled()
    expect(course.kept()).toContain('Neu.pdf')
    await course.sync()
    expect(course.kept()).not.toContain('Neu.pdf')
  })

  it('reads two shares at once; a waiting one can be stopped, and the next one follows', async () => {
    const { call, requests, fetch, events, dispose } = backend(() => ({ status: 207, body: MULTISTATUS }))
    const answers: ((value: never) => void)[] = []
    fetch.mockImplementation(async request => { requests.push(request); return new Promise<never>(resolve => answers.push(resolve)) })
    const tokens = ['AaAaAa111111', 'BbBbBb222222', 'CcCcCc333333', 'DdDdDd444444']
    for (const token of tokens) await call('polybox.sync', { token })
    const idle = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setTimeout(resolve, 0)) }
    await idle()
    expect(requests.map(request => request.url.split('/').at(-2))).toEqual(tokens.slice(0, 2))
    await call('polybox.unsync', { token: tokens[2] })
    expect(events.filter(event => event.token === tokens[2]).at(-1)?.status.state).toBe('idle')
    answers[0]({ status: 404, headers: {}, bodyBase64: '' } as never)
    await idle()
    expect(requests.map(request => request.url.split('/').at(-2))).toEqual([tokens[0], tokens[1], tokens[3]])
    await dispose()
  })

  it('reads a password share with its stored password and stops when it no longer fits', async () => {
    const options = { password: 'Gr\u00fcn 7' }
    const course = share({ 'Skript.pdf': { size: 900 }, 'Leer.txt': { size: 0 } }, options)
    expect(await course.sync()).toMatchObject({ state: 'error', error: 'polyboxPassword' })
    await course.call('polybox.unlock', { token: TOKEN, password: 'Gr\u00fcn 7' })
    expect(await course.sync()).toMatchObject({ state: 'done', done: 2, failed: 0 })
    expect(course.download).not.toHaveBeenCalled()
    expect(course.kept()).toEqual(['Leer.txt', 'Skript.pdf'])
    const reads = course.requests.filter(request => request.method === 'GET').length
    expect(await course.sync()).toMatchObject({ state: 'done' })
    expect(course.requests.filter(request => request.method === 'GET')).toHaveLength(reads)
    options.password = 'other'
    expect(await course.sync()).toMatchObject({ state: 'error', error: 'polyboxWrongPassword' })
    expect(course.kept()).toEqual(['Leer.txt', 'Skript.pdf'])
  })
})
