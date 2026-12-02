import type { CityScene } from './scene'
import { loadIsland } from '../island'

type Engine = { CityScene: typeof CityScene }

/** The 3D engine (three.js and the scene), loaded into the plugin's own document the first time 3D opens. */
export const loadEngine = (): Promise<Engine> => loadIsland<Engine>(document, 'city-scene.js', 'valleyPolyCityScene')
