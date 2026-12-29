import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { initRuntime } from '../src/city/runtime'
import { resetCampus } from '../src/campus/store'
import type { ValleyPluginManifest } from '@valley/plugin-sdk/types'
import * as plugin from '../src/index'
import manifest from '../manifest.json'
import config from '../config.json'

const { BuildingView, CityView } = plugin

afterEach(() => cleanup())

const settle = () => act(async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setTimeout(resolve, 0)) })

function harness(settings: Record<string, unknown>) {
  const api = createMockValleyApi().api
  api.settings.get = () => settings
  api.settings.subscribe = () => () => {}
  api.backend.call = vi.fn(async (name: string) => name === 'campus.levels' ? [] : { installed: false, folder: 'plugins/data/mavt.poly/model/' }) as unknown as typeof api.backend.call
  initRuntime(api)
  resetCampus()
}

it('opens the campus map when Valley runs its one command, and answers a read with the bare value', async () => {
  const { api } = createMockValleyApi({ manifest: { ...manifest, ...config } as unknown as ValleyPluginManifest, declaredCommandModules: { ui: { ...plugin } } })
  const opened = api.workspace.openMainTab = vi.fn()
  const dispose = plugin.register(api)
  const [{ id, outputSchema }, ...others] = config.ui.commands
  expect([id, others]).toEqual(['open', []])
  const answer = await api.commands.executeOwn(id, {})
  expect(answer).toEqual({ ok: true, value: { shown: true } })
  expect(Object.keys((answer as { value: object }).value)).toEqual(outputSchema.required)
  expect(opened).toHaveBeenCalledWith(expect.objectContaining({ instanceId: 'campus' }))
  dispose()
})

describe('Properties tabs', () => {
  it('exist only for the feature the sidebar is on, 3D city only in 3D', () => {
    const [info, building, city] = config.ui.propertiesSegments
    const onMap = "settings.mode in ['campus', 'city'] && !('campus' in settings.hiddenTabs)"
    expect([info, building, city].map(item => [item.id, item.view, item.when])).toEqual([
      ['poly.info', 'mavt.poly/info', undefined],
      ['poly.building', 'mavt.poly/building', onMap],
      ['poly.city3d', 'mavt.poly/city', `${onMap} && settings.campusView == '3d'`]
    ])
  })

  it('shows the 3D facts with the clicked LoD2 building', async () => {
    harness({ mode: 'campus', campusView: '3d' })
    const { container } = render(<CityView />)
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
    harness(settings)
    const empty = render(<BuildingView />)
    await settle()
    expect(empty.container.textContent).toContain('Select a building')
    settings.building = 'HG'
    const { updateCampus } = await import('../src/campus/store')
    act(() => updateCampus({ room: { id: 'r1', name: 'HG F 7', number: '7', type: 'Hörsaal', use: 'Lecture Hall', kind: 'teaching', level: 'ETH.HG.F', polygons: [] } }))
    const shown = render(<BuildingView />)
    await settle()
    expect(shown.container.textContent).toContain('HG')
    expect(shown.container.textContent).toContain('Rämistrasse 101')
    expect(shown.container.textContent).toContain('ETH Zentrum')
    expect(shown.container.textContent).toContain('HG F 7')
    expect(shown.container.textContent).toContain('Lecture Hall')
    expect(shown.container.textContent).toContain('Teaching')
  })
})
