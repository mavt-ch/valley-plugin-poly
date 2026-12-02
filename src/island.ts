import { api } from './city/runtime'

const islands = new WeakMap<Document, Map<string, Promise<unknown>>>()

/**
 * Loads one of the package's engine bundles (`runtime/assets/<file>`, see `build.mjs`) into `document` once and answers
 * what it set on that window under `name`; a failed load is tried again the next time.
 */
export function loadIsland<T>(document: Document, file: string, name: string): Promise<T> {
  let loaded = islands.get(document)
  if (!loaded) islands.set(document, loaded = new Map())
  const existing = loaded.get(file)
  if (existing) return existing as Promise<T>
  const pending = new Promise<T>((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => { loaded.delete(file); script.remove(); reject(new Error(`${file} could not be loaded`)) }
    script.type = 'module'
    script.src = api.assets.url(file)
    script.onload = () => {
      const island = (document.defaultView as unknown as Record<string, T | undefined> | null)?.[name]
      if (island) resolve(island)
      else fail()
    }
    script.onerror = fail
    document.head.appendChild(script)
  })
  loaded.set(file, pending)
  return pending
}
