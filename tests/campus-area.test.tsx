import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { CampusPage } from '../src/campus/Page'
import { resetCampus, updateCampus } from '../src/campus/store'
import { initRuntime } from '../src/city/runtime'
import { update } from '../src/city/store'
import type { TileIndex } from '../src/city/tileFormat'

const setArea = vi.fn()
vi.mock('../src/city/engine', () => ({
  loadEngine: async () => ({ CityScene: class {
    setArea = setArea
    setIndex() {}
    setColorMode() {}
    setShowGround() {}
    flyToArea() {}
    flyTo() {}
    dispose() {}
  } }),
}))

afterEach(() => { cleanup(); resetCampus() })

describe('3D building match', () => {
  it('runs once for a building without floors, not again for every loaded tile', async () => {
    const { api } = createMockValleyApi()
    api.backend.call = (() => new Promise(() => {})) as unknown as typeof api.backend.call
    api.settings.get = () => ({ building: 'HG', campusView: '3d' })
    api.settings.subscribe = () => () => {}
    initRuntime(api)
    render(api.React.createElement(CampusPage))
    await act(async () => {})
    act(() => update({ status: 'ready', index: { source: {}, stats: {} } as unknown as TileIndex }))
    act(() => updateCampus({ outlines: [{ code: 'HG', polygons: [[[[8.54, 47.37], [8.55, 47.37], [8.55, 47.38], [8.54, 47.37]]]] }], outlinesStatus: 'ready' }))
    expect(setArea).toHaveBeenLastCalledWith(expect.objectContaining({ floor: null }))
    const calls = setArea.mock.calls.length
    for (let tile = 1; tile <= 20; tile++) act(() => update({ loadedTiles: tile, loadingTiles: 20 - tile }))
    act(() => updateCampus({ levelsStatus: 'loading' }))
    expect(setArea).toHaveBeenCalledTimes(calls)
  })

  it('highlights the building at its shipped centre while the outlines are unavailable', async () => {
    const { api } = createMockValleyApi()
    api.backend.call = (() => new Promise(() => {})) as unknown as typeof api.backend.call
    api.settings.get = () => ({ building: 'HG', campusView: '3d' })
    api.settings.subscribe = () => () => {}
    initRuntime(api)
    render(api.React.createElement(CampusPage))
    await act(async () => {})
    act(() => update({ status: 'ready', index: { source: {}, stats: {} } as unknown as TileIndex }))
    act(() => updateCampus({ outlinesStatus: 'error' }))
    const area = setArea.mock.calls.at(-1)?.[0]
    const [[ring]] = area.polygons
    expect(ring).toHaveLength(5)
    expect(Math.abs(ring[2][0] - ring[0][0])).toBeCloseTo(2)
    expect(ring[0][0]).toBeGreaterThan(2_683_000)
    expect(ring[0][1]).toBeGreaterThan(1_247_000)
  })
})
