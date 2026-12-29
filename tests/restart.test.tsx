import { act, cleanup, fireEvent } from '@testing-library/react'
import { createMockValleyApi, createRemountingView, createRestartingBackend } from '@valley/plugin-testkit'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { register } from '../src/backend'
import { createSettings } from '../src/settings'
import en from '../locales/en.json'
import { ARTICLE_HTML, ARTICLE_URL, FEED } from './news-fixtures'
import { HB_BOARD, HOENGG_PAGE_1, SATURDAY_BOARD, ZENTRUM_BOARD } from './elink-fixtures'

afterEach(cleanup)

const BOARDS: Record<string, unknown> = { 8591123: ZENTRUM_BOARD, 8587348: HB_BOARD, 8591122: HOENGG_PAGE_1 }
function answer(address: string): string {
  const url = new URL(address)
  if (url.host === 'transport.opendata.ch') return JSON.stringify(BOARDS[url.searchParams.get('id')!] ?? SATURDAY_BOARD)
  return url.pathname.endsWith('.feed.html') ? FEED : ARTICLE_HTML
}

it('answers every call the same on a backend started anew for it, which only reads the source again', async () => {
  const run = async (restart: boolean) => {
    const urls: string[] = []
    const backend = await createRestartingBackend({ register, restart, fetch: async ({ url }) => {
      urls.push(url)
      return { status: 200, headers: {}, bodyBase64: Buffer.from(answer(url)).toString('base64') }
    } })
    const values: unknown[] = []
    for (const [method, input] of [
      ['news.feed', { feed: 'news', language: 'en' }], ['news.article', { url: ARTICLE_URL }], ['elink.day', { date: '2026-11-26' }],
      ['news.feed', { feed: 'news', language: 'en' }], ['news.article', { url: ARTICLE_URL }], ['elink.day', { date: '2026-11-26' }]
    ] as const) values.push(await backend.invoke(method, input))
    const { restarts } = backend
    await backend.dispose()
    return { values, urls, restarts }
  }
  const plain = await run(false), restarted = await run(true)
  expect([plain.restarts, restarted.restarts]).toEqual([0, 5])
  expect(restarted.values).toEqual(plain.values)
  expect(restarted.values.slice(3)).toEqual(restarted.values.slice(0, 3))
  expect(new Set(restarted.urls)).toEqual(new Set(plain.urls))
  expect(restarted.urls).toHaveLength(2 * plain.urls.length)
})

it('keeps what Settings changed when its page starts anew after every step', async () => {
  const { api } = createMockValleyApi({ settings: { hiddenTabs: [] } })
  const Settings = createSettings(api, (key) => (en as Record<string, string>)[key] ?? key)
  const settled = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
  const view = await createRemountingView({ createRoot, render: () => <Settings /> })
  for (const selector of ['.poly-settings-news [role="switch"]', '.poly-settings-elink [role="switch"]']) await view.interact(async (container) => {
    await settled()
    fireEvent.click(container.querySelector(selector)!)
    await settled()
  })
  await settled()
  expect(view.remounts).toBe(2)
  expect(api.settings.get().hiddenTabs).toEqual(['news', 'elink'])
  expect(['menu', 'campus', 'elink', 'polybox', 'news'].filter((mode) => !view.container.querySelector<HTMLInputElement>(`.poly-settings-${mode} [role="switch"]`)!.checked)).toEqual(['elink', 'news'])
  act(() => view.unmount())
  view.container.remove()
})
