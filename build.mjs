import { constants, existsSync } from 'node:fs'
import { cp } from 'node:fs/promises'
import path from 'node:path'
import { build } from 'esbuild'

/**
 * The campus map's two engines are bundled on their own and loaded when their view opens, so the plugin's bundle stays
 * small: MapLibre (2D) into `runtime/assets/campus-map.js`, loaded into the page's document so it runs in the realm whose
 * window and document it draws in, and three.js with the 3D scene into `runtime/assets/city-scene.js`, loaded into the
 * plugin's own document.
 *
 * The 3D city model ships in the package as `runtime/assets/model/`, one script per model file (written by
 * `npm run update-model`, see `tooling/modelAssets.mjs`). The build replaces `runtime/`, so the model is carried over
 * into the new runtime (an APFS clone where possible).
 */
export default async function ({ root, outDir }) {
  const engine = (entry, file) => build({
    absWorkingDir: root, entryPoints: [path.join(root, entry)], outfile: path.join(outDir, 'assets', file),
    bundle: true, format: 'esm', platform: 'browser', target: 'es2022', conditions: ['production'], minify: true, legalComments: 'none',
    logLevel: 'silent', loader: { '.css': 'text' }
  })
  await Promise.all([engine('src/campus/mapIsland.ts', 'campus-map.js'), engine('src/city/sceneIsland.ts', 'city-scene.js')])
  const model = path.join(root, 'runtime', 'assets', 'model')
  if (existsSync(path.join(model, 'index.json.js'))) await cp(model, path.join(outDir, 'assets', 'model'), { recursive: true, mode: constants.COPYFILE_FICLONE })
  else console.warn('runtime/assets/model/ has no city model: run `npm run update-model` before publishing')
  return {}
}
