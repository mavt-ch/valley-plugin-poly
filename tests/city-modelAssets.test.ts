import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ValleyPluginApi } from '@valley/plugin-sdk'
// @ts-expect-error The tooling is plain JavaScript.
import { MODEL_CALLBACK as TOOLING_CALLBACK, decodeModelAsset, encodeModelAsset, packModel, readModelAsset } from '../tooling/modelAssets.mjs'
import { MODEL_CALLBACK, ModelAssetMissing, readPackagedModelFile } from '../src/city/modelAssets'
import { bytesFromBase64 } from '../src/base64'
import { initRuntime } from '../src/city/runtime'

const bytes = new Uint8Array([0, 1, 2, 250, 255, 31, 139, 8])

/** A document whose scripts "load" from a map of published assets, run in a scope where the callback is the window's. */
function fakeDocument(published: Map<string, string>) {
  const view: Record<string, unknown> = {}
  const appended: string[] = []
  const doc = {
    defaultView: view,
    head: {
      appendChild(script: { src: string; onload: () => void; onerror: () => void }) {
        appended.push(script.src)
        const text = published.get(script.src)
        queueMicrotask(() => {
          if (text === undefined) { script.onerror(); return }
          new Function(MODEL_CALLBACK, text)(view[MODEL_CALLBACK])
          script.onload()
        })
      },
    },
    createElement: () => ({ remove() {} }),
  }
  return { doc: doc as unknown as Document, appended }
}

describe('packaged model assets', () => {
  beforeAll(() => initRuntime({ React: {}, assets: { url: (path: string) => `asset:${path}` } } as unknown as ValleyPluginApi))

  it('uses one callback name in the tooling and the UI', () => {
    expect(TOOLING_CALLBACK).toBe(MODEL_CALLBACK)
  })

  it('round-trips a file through the script form', () => {
    const script = encodeModelAsset('tiles/5366_2494.bin.gz', bytes)
    expect(new Uint8Array(decodeModelAsset(script, 'tiles/5366_2494.bin.gz'))).toEqual(bytes)
    expect(() => decodeModelAsset(script, 'tiles/1_1.bin.gz')).toThrow()
    expect(bytesFromBase64(Buffer.from(bytes).toString('base64'))).toEqual(bytes)
  })

  it('escapes a letter where the encoded bytes would spell a name by chance, and hands over the same bytes', () => {
    const run = /anik/i, path = 'tiles/1_2.bin.gz', spelled = Buffer.from('AAAAaniKBBBBANIkCCCC', 'base64')
    const script = encodeModelAsset(path, spelled)
    expect(script).not.toMatch(run)
    expect(decodeModelAsset(script, path)).toEqual(spelled)
    let handed = ''
    new Function(MODEL_CALLBACK, script)((_path: string, base64: string) => { handed = base64 })
    expect(handed).toBe('AAAAaniKBBBBANIkCCCC')
    const packaged = join(process.cwd(), 'runtime', 'assets', 'model')
    const files = readdirSync(packaged, { recursive: true, encoding: 'utf8' }).filter(name => name.endsWith('.js'))
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter(name => run.test(readFileSync(join(packaged, name), 'latin1')))).toEqual([])
  })

  it('hands over the bytes of 2.15.2 from the 24 files that are written with an escape', () => {
    const packaged = join(process.cwd(), 'runtime', 'assets', 'model'), all = createHash('sha256')
    const texts = readdirSync(packaged, { recursive: true, encoding: 'utf8' }).filter(name => name.endsWith('.js')).sort().map(name => readFileSync(join(packaged, name), 'latin1')).filter(text => text.includes('\\x'))
    for (const text of texts) {
      new Function(MODEL_CALLBACK, text)((path: string, base64: string) => { all.update(`${path} ${createHash('sha256').update(Buffer.from(base64, 'base64')).digest('hex')}\n`) })
    }
    expect(texts).toHaveLength(24)
    // Taken from the files before the escape. A new city model changes it, a rebuild must not.
    expect(all.digest('hex')).toBe('63a7d26eb2b4516ce00a6b7340c3e9dc4aa9a040b888a924779856cb75f503b7')
  })

  it('packs a converted model folder file by file', () => {
    const root = mkdtempSync(join(tmpdir(), 'poly-model-'))
    mkdirSync(join(root, 'model', 'tiles'), { recursive: true })
    writeFileSync(join(root, 'model', 'index.json'), '{"format":"zurich3d-tiles"}')
    writeFileSync(join(root, 'model', 'tiles', '1_2.bin.gz'), bytes)
    expect(packModel(join(root, 'model'), join(root, 'assets'))).toBe(2)
    expect(readFileSync(join(root, 'assets', 'index.json.js'), 'utf8')).toMatch(/^valleyPolyModel\("index\.json","/)
    expect(new Uint8Array(readModelAsset(join(root, 'assets'), 'tiles/1_2.bin.gz'))).toEqual(bytes)
  })

  it('loads a file through the package assets and shares concurrent loads', async () => {
    const { doc, appended } = fakeDocument(new Map([['asset:model/tiles/1_2.bin.gz.js', encodeModelAsset('tiles/1_2.bin.gz', bytes)]]))
    const [a, b] = await Promise.all([readPackagedModelFile('tiles/1_2.bin.gz', doc), readPackagedModelFile('tiles/1_2.bin.gz', doc)])
    expect(new Uint8Array(a)).toEqual(bytes)
    expect(b).toBe(a)
    expect(appended).toEqual(['asset:model/tiles/1_2.bin.gz.js'])
  })

  it('tells a missing file from a file that hands over another path', async () => {
    const { doc } = fakeDocument(new Map([['asset:model/tiles/3_4.json.js', encodeModelAsset('tiles/9_9.json', bytes)]]))
    await expect(readPackagedModelFile('index.json', doc)).rejects.toBeInstanceOf(ModelAssetMissing)
    await expect(readPackagedModelFile('tiles/3_4.json', doc)).rejects.toThrow('not a packaged model file')
  })

  it.each(['../config.json', 'tiles/../index.json', 'notes.md'])('refuses %s', async (path) => {
    await expect(readPackagedModelFile(path, fakeDocument(new Map()).doc)).rejects.toThrow('invalidPath')
  })
})
