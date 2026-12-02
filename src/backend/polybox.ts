import type { PluginBackendApi } from '@valley/plugin-sdk'
import type { PluginCredentialStore, PluginFetchRequest, PluginSocketEndpoint } from '@valley/plugin-sdk/pluginNetwork'
import { WebdavError, createWebdavClient, type WebdavEntry } from '@valley/plugin-sdk/webdav'
import { textFromBase64 } from '../base64'
import { POLYBOX_DATA, SYNC_EVENT, SYNC_IDLE, type SyncStatus, isSharePath, isShareToken, keptPath, shareDavUrl, sharePageUrl, shareTitle, type PolyboxFile } from '../polybox/model'

/** A share's folders change when the teaching assistant uploads; a listing is read again after two minutes, the title after a day. */
const LIST_TTL = 2 * 60_000
const TITLE_TTL = 24 * 3_600_000
const MAX_BYTES = 4 * 1024 * 1024
/** Course files are documents and slides; a larger file is refused rather than filling the plugin data folder. */
const MAX_FILE_BYTES = 2 * 1024 ** 3
/** A password share's file comes in ranges below the host's 4 MiB response limit (`network.download` cannot carry a credential). */
const RANGE_BYTES = 3 * 1024 * 1024
/** A downloaded share: at most this many folders, files and bytes, two reads at a time; progress is reported at most this often. */
const MAX_SYNC_FOLDERS = 2000
const MAX_SYNC_FILES = 10_000
const MAX_SYNC_BYTES = 20 * 1024 ** 3
const SYNC_READS = 2
/** Shares read at once; the host allows a plugin 16 connections in all. */
const SYNC_JOBS = 2
const SYNC_REPORT = 250
/** This many files in a row that cannot be kept (a full disk, a failing server) stop a download. */
const SYNC_FAILURES = 10
/** A backend turn has a CPU limit, so a long list is gone through in pieces. */
const SYNC_CHUNK = 250
/** An automatic download that failed is not tried again sooner than this. */
const SYNC_RETRY = 60_000
/** A downloaded share's listings, beside its files; no share file can have these names (`realmSegment` drops leading dots). */
const SYNC_INDEX = '.sync.json'
/** The host writes and reads text files up to 4 MiB; names can take more than one byte per character. */
const MAX_INDEX = 3_500_000
/** Files on their way in: each one is moved to its place when it is complete, so a kept file is never half a new one. */
const PARTS = '.parts'
/**
 * Share passwords live in Valley's encrypted credential store, never in settings: one entry per share token holding
 * `anonymous:<password>` in base64, sent as HTTP Basic to Nextcloud's public WebDAV (the user name is ignored there).
 */
export const CREDENTIAL_STORE: PluginCredentialStore = { file: 'polybox-credentials.json', valueField: 'value' }
const ENDPOINTS: PluginSocketEndpoint[] = [{ host: 'polybox.ethz.ch', port: 443, security: 'tls' }]
export const credentialName = (token: string) => `polybox.${token}`
const PENDING = (token: string) => `polybox.pending.${token}`
const utf8 = new TextEncoder()
export const basicValue = (password: string) => { let binary = ''; for (const byte of utf8.encode(`anonymous:${password}`)) binary += String.fromCharCode(byte); return btoa(binary) }
const MAX_PASSWORD = 1000
const NC = 'http://nextcloud.org/ns'
/** The usual listing properties plus Nextcloud's `upload_time`, the only creation date Polybox reports (`creation_time` is 0). */
const LIST_PROPERTIES = [...['resourcetype', 'getcontentlength', 'getcontenttype', 'getlastmodified', 'getetag', 'displayname'].map(name => ({ namespace: 'DAV:', name })), { namespace: NC, name: 'upload_time' }]
const DISPLAY_NAME = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:displayname/></d:prop></d:propfind>'

/** The host names a download handle in plain ASCII only; the realm file keeps its real name, so the handle gets `polybox.<extension>`. */
export const downloadName = (name: string) => `polybox${/\.([A-Za-z0-9]{1,16})$/.exec(name)?.[0] ?? ''}`

/**
 * Polybox: public shares of polybox.ethz.ch (Nextcloud) read through the SDK's WebDAV client on Nextcloud's public
 * endpoint (`public.php/dav/files/<token>/`, no login), and each share's title from its public page.
 */
export function registerPolybox(api: PluginBackendApi): () => Promise<void> {
  const requests = new Set<string>()
  const memo = new Map<string, { at: number; ttl: number; value: Promise<unknown> }>()
  let disposed = false

  /** A share's running download; `requests` are its open requests, so stopping it does not wait for them. */
  type Job = { cancelled: boolean; requests: Set<string>; kept: Set<string>; work: Promise<void>; wake?: (granted: boolean) => void }
  const tracked = async <T>(requestId: string, job: Job | undefined, work: () => Promise<T>): Promise<T> => {
    if (disposed || job?.cancelled) throw new Error('unavailable')
    requests.add(requestId)
    job?.requests.add(requestId)
    try {
      const result = await work()
      if (job?.cancelled) throw new Error('unavailable')
      return result
    } catch (error) { throw disposed || job?.cancelled ? new Error('unavailable') : error }
    finally { requests.delete(requestId); job?.requests.delete(requestId) }
  }
  const fetch = (request: PluginFetchRequest, job?: Job) => {
    const requestId = request.requestId ?? crypto.randomUUID()
    return tracked(requestId, job, () => api.network.fetch({ ...request, requestId, timeoutMs: request.timeoutMs ?? 20_000, maxResponseBytes: Math.min(request.maxResponseBytes ?? MAX_BYTES, MAX_BYTES) }))
  }

  /** The stored password's credential handle per share, or null for an open share; dropped when the password changes. */
  const handles = new Map<string, Promise<string | null>>()
  const credentialFor = (token: string): Promise<string | null> => {
    let handle = handles.get(token)
    if (!handle) {
      handle = (async () => {
        const name = credentialName(token)
        if (await api.credentials.state(name, CREDENTIAL_STORE).catch(() => 'absent') !== 'ok') return null
        return api.credentials.handle(name, { store: CREDENTIAL_STORE, endpoints: ENDPOINTS })
      })()
      handle.catch(() => { if (handles.get(token) === handle) handles.delete(token) })
      handles.set(token, handle)
    }
    return handle
  }
  const withCredential = (request: PluginFetchRequest, handle: string | null): PluginFetchRequest =>
    handle ? { ...request, credential: { handle, placement: 'header', name: 'Authorization', prefix: 'Basic ' } } : request
  /** A WebDAV client for one share; `handle` (a stored or pending password) goes along as HTTP Basic. */
  const davFor = (token: string, handle: string | null, job?: Job) =>
    createWebdavClient({ fetch: request => fetch(withCredential(request as PluginFetchRequest, handle), job), baseUrl: shareDavUrl(token) })
  /** 401: the share wants a password, or the stored one no longer fits (the password was changed in Polybox). */
  const davProblem = (error: unknown, handle: string | null): Error =>
    error instanceof WebdavError && error.status === 401 ? new Error(handle ? 'polyboxWrongPassword' : 'polyboxPassword') : problem(error)
  const dropShare = (token: string) => {
    handles.delete(token)
    for (const key of [...memo.keys()]) if (key === `title:${token}` || key.startsWith(`list:${token}:`)) memo.delete(key)
  }

  const remember = <T>(key: string, ttl: number, fresh: boolean, load: () => Promise<T>): Promise<T> => {
    const hit = memo.get(key)
    if (!fresh && hit && Date.now() - hit.at < hit.ttl) return hit.value as Promise<T>
    const value = load()
    memo.set(key, { at: Date.now(), ttl, value })
    value.catch(() => { if (memo.get(key)?.value === value) memo.delete(key) })
    if (memo.size > 300) memo.delete(memo.keys().next().value!)
    return value
  }

  const problem = (error: unknown): Error => {
    if (error instanceof WebdavError) return new Error(error.status === 404 ? 'notFound' : error.status === 401 || error.status === 403 ? 'polyboxLocked' : 'serviceError')
    if (error instanceof Error && ['unavailable', 'notFound', 'serviceError', 'formatError', 'tooLarge', 'invalidInput', 'polyboxPassword', 'polyboxWrongPassword', 'storageError', 'shareTooLarge', 'networkError'].includes(error.message)) return error
    console.warn(`[poly] polybox.ethz.ch: ${error instanceof Error ? error.message : String(error)}`)
    return new Error('networkError')
  }

  const input = (raw: unknown) => raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}

  const createdOf = (entry: WebdavEntry) => {
    const seconds = Number(entry.props[`{${NC}}upload_time`]?.text)
    return Number.isFinite(seconds) && seconds > 0 ? { created: new Date(seconds * 1000).toISOString() } : {}
  }
  const fileOf = (entry: WebdavEntry): PolyboxFile => ({
    name: entry.name, path: entry.path, isFolder: entry.isCollection, url: entry.url, ...createdOf(entry),
    ...(entry.size !== undefined ? { size: entry.size } : {}), ...(entry.lastModified ? { modified: entry.lastModified } : {}), ...(entry.contentType ? { type: entry.contentType } : {})
  })

  const list = async (raw: unknown): Promise<PolyboxFile[]> => {
    const value = input(raw)
    if (!isShareToken(value.token) || !isSharePath(value.path ?? '')) throw new Error('invalidInput')
    const token = value.token, path = (value.path ?? '') as string
    return remember(`list:${token}:${path}`, LIST_TTL, value.fresh === true, async () => (await readFolder(token, path)).files)
  }
  /** A folder of a share as Polybox lists it now; `complete` is false for an answer that leaves out the folder itself or an entry. */
  const readFolder = async (token: string, path: string, job?: Job): Promise<{ files: PolyboxFile[]; complete: boolean }> => {
    const handle = await credentialFor(token)
    try {
      const entries = await davFor(token, handle, job).list(path ? `${path}/` : '', { properties: LIST_PROPERTIES, includeSelf: true })
      const isSelf = (entry: WebdavEntry) => entry.path.normalize('NFC') === path.normalize('NFC')
      return { files: entries.filter(entry => !isSelf(entry)).map(fileOf), complete: entries.some(isSelf) && entries.every(entry => entry.status >= 200 && entry.status < 300) }
    } catch (error) { throw davProblem(error, handle) }
  }

  const title = async (raw: unknown): Promise<string> => {
    const value = input(raw)
    if (!isShareToken(value.token)) throw new Error('invalidInput')
    const token = value.token
    return remember(`title:${token}`, TITLE_TTL, value.fresh === true, async () => {
      try {
        const result = await fetch({ url: sharePageUrl(token), method: 'GET', headers: { Accept: 'text/html' } })
        if (result.status === 404) throw new Error('notFound')
        if (result.status >= 200 && result.status < 300) {
          const title = shareTitle(textFromBase64(result.bodyBase64))
          if (title) return title
        } else if (result.status < 300 || result.status >= 400) throw new Error('serviceError')
        // A password share's page sends to its password form (303) and has no title; once unlocked, the share's root names it.
        return await rootName(token)
      } catch (error) { throw problem(error) }
    })
  }

  /** The share's own folder name (`displayname` of its WebDAV root), read with the stored password; '' when there is none. */
  const rootName = async (token: string): Promise<string> => {
    const handle = await credentialFor(token)
    if (!handle) return ''
    const result = await fetch(withCredential({ url: shareDavUrl(token), method: 'PROPFIND', headers: { Depth: '0', 'Content-Type': 'application/xml; charset=utf-8' }, bodyBase64: btoa(DISPLAY_NAME) }, handle))
    if (result.status !== 207) return ''
    const match = /<(?:[A-Za-z0-9]+:)?displayname>([^<]*)<\/(?:[A-Za-z0-9]+:)?displayname>/.exec(textFromBase64(result.bodyBase64))
    return match ? shareTitle(`<meta property="og:title" content="${match[1].replace(/"/g, '&quot;')}">`) : ''
  }

  /**
   * Unlocks a password share: the password is tried under a scratch name first, so a wrong one never replaces a stored
   * one; when Polybox accepts it, it is stored encrypted for the share and every listing reads with it.
   */
  const unlock = async (raw: unknown): Promise<{ ok: true } | { ok: false; reason: 'rejected' | 'network' }> => {
    const value = input(raw)
    if (!isShareToken(value.token) || typeof value.password !== 'string' || !value.password || value.password.length > MAX_PASSWORD) throw new Error('invalidInput')
    const token = value.token, secret = basicValue(value.password)
    await api.credentials.set(PENDING(token), secret, ENDPOINTS, CREDENTIAL_STORE)
    try {
      const handle = await api.credentials.handle(PENDING(token), { store: CREDENTIAL_STORE, endpoints: ENDPOINTS })
      await davFor(token, handle).list('')
    } catch (error) {
      return { ok: false, reason: error instanceof WebdavError && error.status === 401 ? 'rejected' : 'network' }
    } finally {
      await api.credentials.delete(PENDING(token), CREDENTIAL_STORE).catch(() => undefined)
    }
    await api.credentials.set(credentialName(token), secret, ENDPOINTS, CREDENTIAL_STORE)
    dropShare(token)
    return { ok: true }
  }

  /** A write grant on Polybox's folder in the plugin data folder; the host creates it on first use. */
  const withData = async <T>(work: (handle: string, root: string) => Promise<T>): Promise<T> => {
    const grant = await api.storage.open({ area: 'metadata', path: POLYBOX_DATA, kind: 'directory', mode: 'write' })
    try { return await work(grant.handle, grant.path) } finally { await api.storage.close(grant.handle) }
  }
  /**
   * The realm-relative path of a kept file, for the host's open-with-default-app and reveal actions: the grant's absolute
   * path ends in `<config folder>/plugins/data/poly/polybox`, so the config folder's name comes from it (no realm access needed).
   */
  const realmRelative = (grantPath: string, target: string) => {
    const root = grantPath.replace(/\/+$/, '')
    if (!root.endsWith(`/${POLYBOX_DATA}`)) throw new Error('formatError')
    const config = root.slice(0, -POLYBOX_DATA.length - 1).split('/').at(-1)
    if (!config) throw new Error('formatError')
    return `${config}/${POLYBOX_DATA}/${target}`
  }

  /**
   * A share's file kept in Polybox's own data folder (`<token>/<path>`): downloaded when missing or when the share's copy
   * is newer or of another size than the kept one, else used as it is. Returns its realm-relative path.
   */
  const keeping = new Map<string, Promise<string>>()
  /** The file as the page's listing already knows it (2 Dec: a kept file opens without asking Polybox first), null without its size. */
  const listed = (token: string, path: string, value: Record<string, unknown>): WebdavEntry | null => {
    if (typeof value.size !== 'number' || !Number.isSafeInteger(value.size) || value.size < 0) return null
    const modified = typeof value.modified === 'string' && Number.isFinite(Date.parse(value.modified)) ? value.modified : undefined
    return { url: `${shareDavUrl(token)}${path.split('/').map(encodeURIComponent).join('/')}`, isCollection: false, size: value.size, ...(modified ? { lastModified: modified } : {}) } as WebdavEntry
  }
  const keep = async (raw: unknown): Promise<string> => {
    const value = input(raw)
    if (!isShareToken(value.token) || !isSharePath(value.path) || !value.path) throw new Error('invalidInput')
    return keepFile(value.token, value.path, listed(value.token, value.path, value))
  }
  const keepFile = async (token: string, path: string, known: WebdavEntry | null, job?: Job): Promise<string> => {
    if (!known) return keepEntry(token, path, null, job)
    // A listing that is out of date (a replaced file) falls back to asking Polybox for the file as it is now.
    return keepEntry(token, path, known, job).catch(error => {
      if (job?.cancelled || disposed || error instanceof Error && ['notFound', 'polyboxPassword', 'polyboxLocked', 'tooLarge', 'storageError'].includes(error.message)) throw error
      return keepEntry(token, path, null, job)
    })
  }
  /** Work on the plugin data folder: what goes wrong there is not Polybox's doing. */
  const stored = <T>(work: Promise<T>): Promise<T> => work.catch(error => {
    console.warn(`[poly] kept files: ${error instanceof Error ? error.message : String(error)}`)
    throw new Error(disposed ? 'unavailable' : 'storageError')
  })
  const isFresh = (kept: { kind: string; size: number; mtimeMs: number } | null | undefined, size: number | undefined, modified: string | undefined) => {
    const remoteTime = modified ? Date.parse(modified) : NaN
    return Boolean(kept && kept.kind === 'file' && kept.size === size && (!Number.isFinite(remoteTime) || kept.mtimeMs >= remoteTime - 1000))
  }
  const keepEntry = async (token: string, path: string, known: WebdavEntry | null, job?: Job): Promise<string> => {
    const target = keptPath(token, path)
    const running = keeping.get(target)
    if (running) return running
    for (const other of jobs.values()) other.kept.add(target)
    const work = (async () => {
      let entry: WebdavEntry
      const credential = await credentialFor(token)
      if (known) entry = known
      else try { entry = await davFor(token, credential, job).stat(path) } catch (error) { throw davProblem(error, credential) }
      if (entry.isCollection) throw new Error('invalidInput')
      if ((entry.size ?? 0) > MAX_FILE_BYTES) throw new Error('tooLarge')
      return withData(async (handle, root) => {
        const remoteTime = entry.lastModified ? Date.parse(entry.lastModified) : NaN
        const kept = await api.storage.stat({ handle, path: target }).catch(() => null)
        if (!isFresh(kept, entry.size, entry.lastModified)) {
          const part = { handle, path: `${token}/${PARTS}/${crypto.randomUUID()}` }
          const name = target.split('/').at(-1)!
          await stored(api.storage.mkdir({ handle, path: target.slice(0, -name.length - 1) }))
          await stored(api.storage.mkdir({ handle, path: `${token}/${PARTS}` }))
          try {
            if (credential) await fetchRanges(entry, credential, part, job).catch(error => { throw davProblem(error, credential) })
            else {
              const requestId = crypto.randomUUID()
              const download = await tracked(requestId, job, async () => {
                const result = await api.network.download({ requestId, url: entry.url, name: downloadName(name), maxBytes: Math.max(1, entry.size ?? MAX_FILE_BYTES) })
                if (job?.cancelled) await api.files.release([result.handle]).catch(() => undefined)
                return result
              }).catch(error => { throw problem(error) })
              try {
                if (entry.size !== undefined && download.size !== entry.size) throw new Error('serviceError')
                await stored(api.storage.importFile(part, download.handle))
              }
              finally { await api.files.release([download.handle]).catch(() => undefined) }
            }
            if (Number.isFinite(remoteTime)) await api.storage.setTimes(part, remoteTime).catch(() => undefined)
            if (job?.cancelled) throw new Error('unavailable')
            await stored(api.storage.move(part, { handle, path: target }))
          } catch (error) {
            await api.storage.remove(part, { missingOk: true }).catch(() => undefined)
            throw error
          }
        }
        return realmRelative(root, target)
      })
    })()
    keeping.set(target, work)
    try { return await work } catch (error) { throw problem(error) } finally { keeping.delete(target) }
  }

  /** Shows a kept file in Finder through this plugin's own storage grant, so a refusal reaches the page. */
  const reveal = async (raw: unknown): Promise<null> => {
    await keep(raw)
    const value = input(raw)
    return withData(async handle => { await api.storage.reveal({ handle, path: keptPath(value.token as string, value.path as string) }); return null }).catch(error => { throw problem(error) })
  }

  /** A password share's file, written in byte ranges with the stored password (`network.download` sends no credential). */
  const fetchRanges = async (entry: WebdavEntry, credential: string, part: { handle: string; path: string }, job?: Job) => {
    const size = entry.size
    if (size === 0) { await stored(api.storage.writeBytes(part, '')); return }
    let at = 0
    do {
      const end = size === undefined ? at + RANGE_BYTES - 1 : Math.min(size, at + RANGE_BYTES) - 1
      const result = await fetch(withCredential({ url: entry.url, method: 'GET', headers: { Range: `bytes=${at}-${end}` }, maxResponseBytes: MAX_BYTES }, credential), job)
      if (result.status === 401) throw new Error('polyboxWrongPassword')
      if (result.status !== 206 && !(result.status === 200 && at === 0)) throw new Error(result.status === 404 ? 'notFound' : 'serviceError')
      const bytes = Math.floor(result.bodyBase64.length * 3 / 4) - (/=*$/.exec(result.bodyBase64.slice(-2))?.[0].length ?? 0)
      await stored(api.storage.writeBytes(part, result.bodyBase64, at > 0))
      at += bytes
      if (result.status === 200 || !bytes) break
      const total = Number(/\/(\d+)$/.exec(result.headers['content-range'] ?? result.headers['Content-Range'] ?? '')?.[1])
      if (Number.isFinite(total) && at >= total) break
    } while (size === undefined || at < size)
    if (size !== undefined && at !== size) throw new Error('serviceError')
  }

  /** What `.sync.json` holds per entry: everything the page lists except its name and address, which follow from the path. */
  type SavedFile = Omit<PolyboxFile, 'name' | 'url'>
  type SyncIndex = { version: 1; at: string; failed: number; folders: Record<string, SavedFile[]> }
  const indexes = new Map<string, Promise<SyncIndex | null>>()
  const statuses = new Map<string, SyncStatus>()
  const tried = new Map<string, number>()
  const jobs = new Map<string, Job>()
  const tokenOf = (raw: unknown): string => { const { token } = input(raw); if (!isShareToken(token)) throw new Error('invalidInput'); return token }
  const fileUrl = (token: string, path: string) => `${shareDavUrl(token)}${path.split('/').map(encodeURIComponent).join('/')}`

  /** The listings of a downloaded share as last synced, null for a share that is not downloaded. */
  const indexOf = (token: string): Promise<SyncIndex | null> => {
    let index = indexes.get(token)
    if (!index) {
      index = withData(handle => api.storage.read({ handle, path: `${token}/${SYNC_INDEX}` })).then(text => {
        const value = JSON.parse(text) as Partial<SyncIndex>
        return value.version === 1 && typeof value.at === 'string' && value.folders && typeof value.folders === 'object' ? { failed: 0, ...value } as SyncIndex : null
      }).catch(() => null)
      indexes.set(token, index)
    }
    return index
  }
  const saved = async (raw: unknown): Promise<PolyboxFile[] | null> => {
    const token = tokenOf(raw), path = input(raw).path ?? ''
    if (!isSharePath(path)) throw new Error('invalidInput')
    const folders = (await indexOf(token))?.folders
    if (!folders || !Object.hasOwn(folders, path)) return null
    return folders[path].map(file => ({ ...file, name: file.path.split('/').at(-1)!, url: fileUrl(token, file.path) }))
  }
  const statusOf = async (raw: unknown): Promise<SyncStatus> => {
    const token = tokenOf(raw)
    const known = statuses.get(token)
    if (known) return known
    const index = await indexOf(token)
    if (!index) return SYNC_IDLE
    const files = Object.values(index.folders).flat().filter(file => !file.isFolder)
    const bytes = files.reduce((sum, file) => sum + (file.size ?? 0), 0)
    return { state: 'done', done: files.length, total: files.length, bytes, totalBytes: bytes, failed: index.failed, at: index.at }
  }

  const stopped = (job: Job) => job.cancelled || disposed
  /** Runs `work` over `items`, at most `SYNC_READS` at a time; items that work adds are taken too. Settles only when nothing runs any more. */
  const pool = <T>(items: T[], job: Job, work: (item: T) => Promise<void>) => new Promise<void>((resolve, reject) => {
    let next = 0, active = 0
    let failure: { error: unknown } | null = null
    const step = () => {
      while (!failure && !stopped(job) && active < SYNC_READS && next < items.length) {
        const item = items[next++]
        active++
        work(item).catch(error => { failure ??= { error } }).then(() => { active--; step() })
      }
      if (active) return
      if (failure) reject(failure.error); else resolve()
    }
    step()
  })

  /** A path as the disk tells files apart: macOS keeps a name's first spelling and takes other cases and accents forms for the same file. */
  const onDisk = (path: string) => path.normalize('NFC').toLowerCase()
  type DiskEntry = { path: string; kind: string; size: number; mtimeMs: number }
  /** Everything kept for a share, by `onDisk` path below the data folder; the index and files on their way in are not listed. */
  const keptTree = async (handle: string, token: string, job: Job): Promise<Map<string, DiskEntry>> => {
    const tree = new Map<string, DiskEntry>()
    const folders = [token]
    for (let folder = folders.pop(); folder && !stopped(job); folder = folders.pop()) {
      for (const entry of await stored(api.storage.list({ handle, path: folder }))) {
        if (folder === token && entry.name.startsWith('.')) continue
        const path = `${folder}/${entry.name}`
        tree.set(onDisk(path), { path, kind: entry.kind, size: entry.size, mtimeMs: entry.mtimeMs })
        if (entry.kind === 'directory') folders.push(path)
      }
    }
    return tree
  }

  /** At most `SYNC_JOBS` shares are read at once, the others wait their turn. */
  const waiting: Job[] = []
  let reading = 0
  const enter = async (job: Job): Promise<boolean> => {
    if (reading < SYNC_JOBS) { reading++; return true }
    return new Promise(resolve => { job.wake = resolve; waiting.push(job) })
  }
  const leave = () => { const next = waiting.shift(); if (next) next.wake?.(true); else reading-- }
  /**
   * Downloads a whole share and keeps it in step (2 Dec, on request): every folder is listed, missing and changed files are
   * downloaded, and files the share no longer has are removed, the last only when every folder was read in full, the share is
   * not empty and nothing stopped the download. An unchanged share costs its listings only.
   */
  const runSync = async (token: string, job: Job) => {
    let last = 0
    let status: SyncStatus = { ...SYNC_IDLE, state: 'running', ...(statuses.get(token)?.at ? { at: statuses.get(token)!.at } : {}) }
    const report = (patch: Partial<SyncStatus>, always = false) => {
      status = { ...status, ...patch }
      statuses.set(token, status)
      if (disposed || !always && Date.now() - last < SYNC_REPORT) return
      last = Date.now()
      api.rpc.emit(SYNC_EVENT, { token, status })
    }
    report({}, true)
    tried.set(token, Date.now())
    const before = await indexOf(token)
    if (before) report({ at: before.at })
    if (!await enter(job)) return
    try {
      const folders = new Map<string, PolyboxFile[]>()
      const queue = [''], seen = new Set(queue)
      let complete = true
      await pool(queue, job, async path => {
        const answer = await readFolder(token, path, job)
        if (!answer.complete) complete = false
        folders.set(path, answer.files)
        memo.set(`list:${token}:${path}`, { at: Date.now(), ttl: LIST_TTL, value: Promise.resolve(answer.files) })
        for (const file of answer.files) {
          if (!file.path || !isSharePath(file.path)) { complete = false; continue }
          if (!file.isFolder || seen.has(file.path)) continue
          seen.add(file.path)
          queue.push(file.path)
        }
        if (queue.length > MAX_SYNC_FOLDERS) throw new Error('shareTooLarge')
      })
      if (stopped(job)) { report({ state: 'idle' }, true); return }
      const files = [...folders.values()].flat().filter(file => !file.isFolder && file.path && isSharePath(file.path))
      const totalBytes = files.reduce((sum, file) => sum + (file.size ?? 0), 0)
      const listings: SyncIndex['folders'] = Object.fromEntries([...folders].map(([path, entries]) => [path, entries.filter(file => file.path && isSharePath(file.path)).map(({ name: _name, url: _url, ...file }) => file)]))
      if (files.length > MAX_SYNC_FILES || totalBytes > MAX_SYNC_BYTES || JSON.stringify(listings).length > MAX_INDEX) throw new Error('shareTooLarge')
      report({ total: files.length, totalBytes }, true)
      let failed = 0, done = 0, bytes = 0, inARow = 0
      const tree = await withData(async handle => {
        await stored(api.storage.mkdir({ handle, path: token }))
        if (![...keeping.keys()].some(path => path.startsWith(`${token}/`))) await api.storage.remove({ handle, path: `${token}/${PARTS}` }, { recursive: true, missingOk: true }).catch(() => undefined)
        return keptTree(handle, token, job)
      })
      /** The kept path of every file of the share and of the folders above it; two files that would share a path keep only the first. */
      const wanted = new Map<string, string>()
      const missing: PolyboxFile[] = []
      for (let index = 0; index < files.length && !stopped(job); index++) {
        const file = files[index]
        if (index && index % SYNC_CHUNK === 0) await new Promise(resolve => setTimeout(resolve, 0))
        const parts = onDisk(keptPath(token, file.path)).split('/')
        const target = parts.join('/')
        let clash = wanted.has(target)
        for (let depth = 2; depth < parts.length && !clash; depth++) {
          const folder = parts.slice(0, depth).join('/')
          if (wanted.get(folder) === 'file') clash = true; else wanted.set(folder, 'directory')
        }
        if (clash) { failed++; done++; bytes += file.size ?? 0; continue }
        wanted.set(target, 'file')
        if (isFresh(tree.get(target), file.size, file.modified)) { done++; bytes += file.size ?? 0 } else missing.push(file)
      }
      report({ done, bytes, failed })
      // A file that became a folder, or the other way round, makes room for its successor first.
      const inTheWay = new Map([...tree].filter(([path, entry]) => wanted.has(path) && wanted.get(path) !== entry.kind))
      if (complete && inTheWay.size) {
        await withData(handle => removeExtra(handle, inTheWay, wanted, job))
        for (const path of [...tree.keys()]) if ([...inTheWay.keys()].some(gone => path === gone || path.startsWith(`${gone}/`))) tree.delete(path)
      }
      await pool(missing, job, async file => {
        try {
          await keepFile(token, file.path, listed(token, file.path, { size: file.size, modified: file.modified }), job)
          inARow = 0
        } catch (error) {
          if (stopped(job)) return
          const reason = error instanceof Error ? error.message : ''
          // A share that is locked or gone, or a Polybox that cannot be reached, stops the download; a single file that cannot be kept is counted.
          if (['unavailable', 'polyboxPassword', 'polyboxWrongPassword', 'polyboxLocked'].includes(reason) || ++inARow >= SYNC_FAILURES) throw error
          if (reason === 'networkError' || reason === 'serviceError') await readFolder(token, '', job)
          failed++
        }
        done++
        bytes += file.size ?? 0
        report({ done, bytes, failed })
      })
      if (stopped(job)) { report({ state: 'idle' }, true); return }
      const index: SyncIndex = { version: 1, at: new Date().toISOString(), failed, folders: listings }
      await withData(async handle => {
        if (complete && files.length) await removeExtra(handle, tree, wanted, job)
        if (!stopped(job)) await stored(api.storage.write({ handle, path: `${token}/${SYNC_INDEX}` }, JSON.stringify(index)))
      })
      if (stopped(job)) { report({ state: 'idle' }, true); return }
      indexes.set(token, Promise.resolve(index))
      report({ state: 'done', done, bytes, failed, at: index.at }, true)
    } catch (error) {
      if (stopped(job)) { report({ state: 'idle' }, true); return }
      report({ state: 'error', error: problem(error).message }, true)
    } finally { leave() }
  }
  /** Removes what was kept before this download and the share does not name any more; files opened meanwhile stay for the next one. */
  const removeExtra = async (handle: string, tree: Map<string, DiskEntry>, wanted: Map<string, string>, job: Job): Promise<void> => {
    const opened = [...job.kept].map(onDisk)
    for (const [path, entry] of tree) {
      if (stopped(job)) return
      if (wanted.get(path) === entry.kind) continue
      if (opened.some(kept => kept === path || kept.startsWith(`${path}/`))) continue
      await stored(api.storage.remove({ handle, path: entry.path }, { recursive: entry.kind === 'directory', missingOk: true }))
    }
  }
  /** Turning a share's download on, stopping it and removing the share happen one after another. */
  const turns = new Map<string, Promise<unknown>>()
  const inTurn = <T>(token: string, work: () => Promise<T>): Promise<T> => {
    const turn = (turns.get(token) ?? Promise.resolve()).then(work, work)
    turns.set(token, turn)
    const settled = () => { if (turns.get(token) === turn) turns.delete(token) }
    turn.then(settled, settled)
    return turn
  }
  /** Starts a share's download unless one runs; with `maxAgeMs` only when the last one is older than that. */
  const sync = (raw: unknown): Promise<SyncStatus> => {
    const token = tokenOf(raw)
    const { maxAgeMs } = input(raw)
    return inTurn(token, async () => {
      if (!jobs.has(token) && !disposed) {
        if (typeof maxAgeMs === 'number') {
          const status = await statusOf({ token })
          if (status.at && Date.now() - Date.parse(status.at) < maxAgeMs && status.state === 'done') return status
          if (status.state === 'error' && Date.now() - (tried.get(token) ?? 0) < SYNC_RETRY) return status
        }
        const job: Job = { cancelled: false, requests: new Set(), kept: new Set(), work: Promise.resolve() }
        jobs.set(token, job)
        job.work = runSync(token, job).finally(() => { if (jobs.get(token) === job) jobs.delete(token) })
      }
      return statuses.get(token) ?? SYNC_IDLE
    })
  }
  /** Stops a share's download; what was downloaded stays, its saved listings go. */
  const stopSync = async (token: string) => {
    const job = jobs.get(token)
    if (job) {
      job.cancelled = true
      const queued = waiting.indexOf(job)
      if (queued >= 0) waiting.splice(queued, 1)[0].wake?.(false)
      await Promise.all([...job.requests].map(id => api.network.cancel(id).catch(() => false)))
      await job.work.catch(() => undefined)
    }
    statuses.delete(token)
    tried.delete(token)
    indexes.set(token, Promise.resolve(null))
    api.rpc.emit(SYNC_EVENT, { token, status: SYNC_IDLE })
  }
  const unsync = (raw: unknown): Promise<null> => {
    const token = tokenOf(raw)
    return inTurn(token, async () => {
      await stopSync(token)
      await withData(handle => api.storage.remove({ handle, path: `${token}/${SYNC_INDEX}` }, { missingOk: true })).catch(() => undefined)
      return null
    })
  }

  /** Removes the kept files of shares no longer listed (`keep`: the listed tokens), or of one removed share (`token`). */
  const forget = async (raw: unknown): Promise<number> => {
    const value = input(raw)
    const keepTokens = Array.isArray(value.keep) ? value.keep.filter(isShareToken) : null
    if (!keepTokens && !isShareToken(value.token)) throw new Error('invalidInput')
    return withData(async handle => {
      const names = keepTokens
        ? (await api.storage.list({ handle, path: '' }).catch(() => [])).filter(entry => entry.kind === 'directory' && isShareToken(entry.name) && !keepTokens.includes(entry.name)).map(entry => entry.name)
        : [value.token as string]
      for (const name of names) await inTurn(name, async () => {
        await stopSync(name)
        await Promise.allSettled([...keeping].filter(([path]) => path.startsWith(`${name}/`)).map(([, work]) => work))
        await api.storage.remove({ handle, path: name }, { recursive: true, missingOk: true })
        await api.credentials.delete(credentialName(name), CREDENTIAL_STORE).catch(() => undefined)
        dropShare(name)
      })
      return names.length
    }).catch(error => { throw problem(error) })
  }

  const offs = [api.rpc.handle('polybox.list', list), api.rpc.handle('polybox.title', title), api.rpc.handle('polybox.keep', keep), api.rpc.handle('polybox.reveal', reveal), api.rpc.handle('polybox.sync', sync), api.rpc.handle('polybox.unsync', unsync), api.rpc.handle('polybox.status', statusOf), api.rpc.handle('polybox.saved', saved), api.rpc.handle('polybox.forget', forget), api.rpc.handle('polybox.unlock', unlock)]
  return async () => {
    disposed = true
    for (const job of jobs.values()) job.cancelled = true
    for (const off of offs) off()
    await Promise.all([...requests].map(id => api.network.cancel(id).catch(() => false)))
    memo.clear()
    handles.clear()
  }
}
