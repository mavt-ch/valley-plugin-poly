import { React, api, skeletons } from './runtime'
import { uiText } from './localization'
import { loadEngine } from './engine'
import type { CameraState, CityScene, Lv95Polygon, SceneArea } from './scene'
import { getState, loadModel, readModelFile, update, useCity } from './store'
import { MissingModel } from './MissingModel'

let activeScene: CityScene | null = null

export function clearSelection(): void {
  activeScene?.clearSelection()
}

export function zoomCity(step: number): void {
  activeScene?.zoomBy(step)
}

function savedCamera(): CameraState | null {
  const value = api.settings.get().camera as CameraState | null | undefined
  return value && Array.isArray(value.position) && Array.isArray(value.target) ? value : null
}

interface CityStageProps {
  /** The ETH building to highlight, with its floor when one is chosen. */
  area: SceneArea | null
  /** Bumped when the page should fly to `area` again; `close` comes nearer (a floor is shown). */
  focus: number
  /** The LoD2 building clicked: the clicked spot, then its footprint centre (LV95), so the page can match it to an ETH building. */
  onPick?(points: [number, number][]): void
}

/** The 3D city model of Stadt Zürich in a WebGL stage, rendered on demand (no loop while idle). */
export function CityStage({ area, focus, onPick }: CityStageProps) {
  const city = useCity()
  const stage = React.useRef<HTMLDivElement>(null)
  const scene = React.useRef<CityScene | null>(null)
  const [failure, setFailure] = React.useState<string | null>(null)
  /** True once the engine is loaded and the scene stands. */
  const [ready, setReady] = React.useState(false)
  const onPickRef = React.useRef(onPick)
  onPickRef.current = onPick

  React.useEffect(() => { void loadModel() }, [])

  React.useEffect(() => {
    const container = stage.current
    if (!container) return
    let live = true
    let instance: CityScene | null = null
    loadEngine().then(engine => {
      if (!live) return
      instance = new engine.CityScene(container, {
        read: readModelFile,
        onTiles: (loadedTiles, loadingTiles) => { const now = getState(); if (now.loadedTiles !== loadedTiles || now.loadingTiles !== loadingTiles) update({ loadedTiles, loadingTiles }) },
        onSelect: (selected, at) => { update({ selected }); onPickRef.current?.(selected ? [...(at ? [at] : []), selected.center] : []) },
        onCamera: camera => { void api.settings.set('camera', camera) },
        onError: message => setFailure(message),
        // The campus map's blank base map, draped over the ground (backend `campus.tile`, bytes).
        tile: (z, x, y, dark) => api.backend.call('campus.tile', { z, x, y, dark }, { encoding: 'bytes' }),
      }, savedCamera())
      scene.current = instance
      activeScene = instance
      setReady(true)
    }).catch(error => { if (live) setFailure(error instanceof Error ? error.message : String(error)) })
    return () => {
      live = false
      if (activeScene === instance) activeScene = null
      scene.current = null
      instance?.dispose()
    }
  }, [])

  React.useEffect(() => { scene.current?.setIndex(city.status === 'ready' ? city.index : null) }, [ready, city.status, city.index])
  React.useEffect(() => { scene.current?.setColorMode(city.colorMode) }, [ready, city.colorMode])
  React.useEffect(() => { scene.current?.setShowGround(city.showGround) }, [ready, city.showGround])
  React.useEffect(() => { scene.current?.setArea(area) }, [ready, area])
  const flown = React.useRef(0)
  React.useEffect(() => {
    if (!ready || !focus || focus === flown.current || !area || city.status !== 'ready') return
    flown.current = focus
    scene.current?.flyToArea((area.focus ?? area.polygons) as Lv95Polygon[], Boolean(area.floor))
    // `area` joins once: a selection made before the outlines arrived still flies when they do.
  }, [ready, focus, city.status, area ? 1 : 0])
  React.useEffect(() => {
    const target = getState().flyTarget
    if (city.flyRequest && target) scene.current?.flyTo(target.east, target.north, target.distance)
  }, [ready, city.flyRequest])
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && getState().selected) scene.current?.clearSelection() }
    const doc = stage.current?.ownerDocument
    doc?.addEventListener('keydown', onKey)
    return () => doc?.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="z3d-stage" ref={stage}>
      {(city.status === 'loading' || city.status === 'ready' && !ready && !failure) && skeletons().map(uiText('model.loading'))}
      {city.status === 'missing' && <div className="z3d-message"><MissingModel /></div>}
      {city.status === 'error' && <div className="z3d-message"><strong>{uiText('model.errorTitle')}</strong><span className="z3d-error">{city.error}</span></div>}
      {failure && city.status === 'ready' && city.loadedTiles === 0 && <div className="z3d-message"><strong>{uiText('view.failed')}</strong><span className="z3d-error">{failure}</span></div>}
      {city.status === 'ready' && city.loadingTiles > 0 && <div className="z3d-status" role="status">{uiText('view.loadingTiles', { count: city.loadingTiles })}</div>}
    </div>
  )
}
