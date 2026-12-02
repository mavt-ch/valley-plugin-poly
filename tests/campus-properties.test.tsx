import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { initRuntime } from '../src/city/runtime'
import { resetCampus } from '../src/campus/store'
import { registerCampusProperties } from '../src/campus/properties'

afterEach(() => cleanup())

type Segment = { id: string; pluginSurfaces?: string[]; render(ctx: unknown): unknown }
const CTX = { relPath: '', kind: 'unsupported', tab: { pluginId: 'poly', instanceId: 'campus' } }

const settle = () => act(async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setTimeout(resolve, 0)) })

function harness(settings: Record<string, unknown>) {
  const api = createMockValleyApi().api
  const listeners = new Set<() => void>()
  const segments: Segment[] = []
  api.settings.get = () => settings
  api.settings.subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
  api.backend.call = vi.fn(async (name: string) => name === 'campus.levels' ? [] : { installed: false, folder: 'plugins/data/poly/model/' }) as unknown as typeof api.backend.call
  api.interop.extensions.provide = vi.fn((_contract: unknown, value: never) => { segments.push(value); return () => { segments.splice(segments.indexOf(value), 1) } }) as unknown as typeof api.interop.extensions.provide
  initRuntime(api)
  resetCampus()
  const off = registerCampusProperties(api)
  const set = (patch: Record<string, unknown>) => act(() => { Object.assign(settings, patch); for (const listener of [...listeners]) listener() })
  return { segments, off, set, ids: () => segments.map(item => item.id) }
}

describe('Properties tabs', () => {
  it('exist only for the feature the sidebar is on, 3D city only in 3D', () => {
    const { ids, off, set, segments } = harness({ mode: 'menu', campusView: '3d' })
    expect(ids()).toEqual([])
    set({ mode: 'campus' })
    expect(ids()).toEqual(['poly.building', 'poly.city3d'])
    expect(segments.map(item => item.pluginSurfaces)).toEqual([['main_workspace'], ['main_workspace']])
    set({ campusView: 'map' })
    expect(ids()).toEqual(['poly.building'])
    set({ campusView: '3d' })
    for (const mode of ['elink', 'news', 'polybox', 'menu']) { set({ mode }); expect(ids()).toEqual([]) }
    set({ mode: 'city' })
    expect(ids()).toEqual(['poly.building', 'poly.city3d'])
    off()
    expect(ids()).toEqual([])
  })

  it('shows the 3D facts with the clicked LoD2 building', async () => {
    const { segments } = harness({ mode: 'campus', campusView: '3d' })
    const { container } = render(segments[1].render(CTX) as never)
    // The facts read the model's status once; let that answer land.
    await settle()
    expect(container.querySelector('.z3d-options')).not.toBeNull()
    // The clicked LoD2 building is shown here, not on the page (26 Nov).
    const { update } = await import('../src/city/store')
    act(() => update({ selected: { egid: '3169989', ground: 447.3, roof: 499.7, height: 52.4, triangles: 1234, center: [2683790, 1247870] } }))
    for (const text of ['3169989', '52.4', '447.3', '499.7', '1,234']) expect(container.textContent).toContain(text)
    act(() => update({ selected: null }))
  })

  it('shows the selected building and its picked room in the Building tab', async () => {
    const settings: Record<string, unknown> = { mode: 'campus', campusView: 'map' }
    const { segments } = harness(settings)
    const building = segments[0]
    const ctx = CTX
    const empty = render(building.render(ctx) as never)
    await settle()
    expect(empty.container.textContent).toContain('Select a building')
    settings.building = 'HG'
    const { updateCampus } = await import('../src/campus/store')
    act(() => updateCampus({ room: { id: 'r1', name: 'HG F 7', number: '7', type: 'Hörsaal', use: 'Lecture Hall', kind: 'teaching', level: 'ETH.HG.F', polygons: [] } }))
    const shown = render(building.render(ctx) as never)
    await settle()
    expect(shown.container.textContent).toContain('HG')
    expect(shown.container.textContent).toContain('Rämistrasse 101')
    expect(shown.container.textContent).toContain('ETH Zentrum')
    expect(shown.container.textContent).toContain('HG F 7')
    expect(shown.container.textContent).toContain('Lecture Hall')
    expect(shown.container.textContent).toContain('Teaching')
  })
})
