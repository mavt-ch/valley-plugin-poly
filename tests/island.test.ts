import { describe, expect, it } from 'vitest'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { initRuntime } from '../src/city/runtime'
import { loadIsland } from '../src/island'

describe('engine bundles', () => {
  it('load once per document and again after a failure', async () => {
    const { api } = createMockValleyApi()
    api.assets.url = ((file: string) => `asset:${file}`) as typeof api.assets.url
    initRuntime(api)
    const doc = document
    const scripts = () => [...doc.head.querySelectorAll<HTMLScriptElement>('script[src="asset:engine.js"]')]
    const failed = loadIsland(doc, 'engine.js', 'testEngine')
    scripts()[0].dispatchEvent(new Event('error'))
    await expect(failed).rejects.toThrow('engine.js could not be loaded')
    expect(scripts()).toHaveLength(0)

    const empty = loadIsland(doc, 'engine.js', 'testEngine')
    scripts()[0].dispatchEvent(new Event('load'))
    await expect(empty).rejects.toThrow('engine.js could not be loaded')

    const first = loadIsland(doc, 'engine.js', 'testEngine')
    expect(loadIsland(doc, 'engine.js', 'testEngine')).toBe(first)
    expect(scripts()).toHaveLength(1)
    const engine = {}
    Object.assign(window, { testEngine: engine })
    scripts()[0].dispatchEvent(new Event('load'))
    expect(await first).toBe(engine)
  })
})
