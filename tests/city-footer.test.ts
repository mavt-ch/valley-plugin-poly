import { FOOTER_ITEMS, footerItems } from '../src/city/footer'
import { buildingOf } from '../src/campus/data'
import { initRuntime } from '../src/city/runtime'
import { getState } from '../src/city/store'
import type { TileIndex } from '../src/city/tileFormat'
import type { ValleyPluginApi } from '@valley/plugin-sdk'

const index = { format: 'zurich3d-tiles', version: 1, tileSize: 500, crs: '', source: { name: '', url: '', date: '2026-11-17', licence: '' }, bounds: [0, 0, 0, 1, 1, 1], tiles: [], stats: { buildings: 59003, polygons: 1, triangles: 1, tiles: 362, bytes: 1 } } as TileIndex

describe('footer details', () => {
  beforeAll(() => initRuntime({ React: {} as never, ui: { language: () => 'en' } } as unknown as ValleyPluginApi))

  const selected = { egid: '302014272', ground: 520, roof: 547, height: 27.1, triangles: 287, center: [0, 0] as [number, number] }
  const loaded = () => ({ ...getState(), index, loadedTiles: 12, selected })
  const in3d = { building: null, level: '', view: '3d' as const }
  const in2d = { building: buildingOf('HG'), level: '', view: 'map' as const }
  const shown = (items: ReturnType<typeof footerItems>) => Object.keys(items).filter(id => items[id].available !== false)

  it('hides every item until a model is loaded', () => {
    expect(shown(footerItems(getState(), 'campus', in3d))).toEqual([])
  })

  it('names the loaded tiles and the clicked building in 3D', () => {
    const items = footerItems(loaded(), 'campus', in3d)
    expect(items.tiles.text).toBe('Tiles · 12 / 362')
    expect(items.building.text).toBe('Building · 302014272 · 27.1 m')
    expect(items.buildings.text).toBe('Buildings · 59,003')
    expect(items.date.text).toBe('Data as of · November 17, 2026')
  })

  it('shows the ETH building in 2D without the 3D model\'s facts', () => {
    const items = footerItems(loaded(), 'campus-x1', in2d)
    expect(shown(items)).toEqual(['building'])
    expect(items.building.text).toBe('Building · HG · Rämistrasse 101')
  })

  it('shows nothing on the other pages, with the same items to choose from', () => {
    for (const instance of [undefined, 'place:eth:1', 'elink', 'news', 'polybox:abc']) {
      const items = footerItems(loaded(), instance, in3d)
      expect(shown(items)).toEqual([])
      expect(Object.keys(items)).toEqual([...FOOTER_ITEMS])
    }
  })
})
