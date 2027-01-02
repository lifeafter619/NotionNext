/**
 * @jest-environment node
 */
import path from 'path'

const { ReactLoadablePlugin } = require('next/dist/build/webpack/plugins/react-loadable-plugin')

const createManifest = layers => {
  const projectDir = path.resolve(__dirname, '../..')
  const blocks = layers.map(({ layer, id }) => {
    const dependency = {
      type: 'import()',
      request: './LayoutBase',
      origin: {
        layer,
        resource: path.join(projectDir, 'themes/themeRegistry.js')
      },
      target: { id }
    }
    const block = {
      blocks: [],
      dependencies: [dependency],
      chunkGroup: { chunks: [{ files: new Set([`static/chunks/${id}.js`]) }] }
    }
    return { blocks: [block] }
  })
  const assets = new Map()
  let onMake
  let onProcessAssets
  const compilation = {
    modules: blocks,
    moduleGraph: {
      getModule: dependency => dependency.target,
      getParentModule: dependency => dependency.origin
    },
    chunkGraph: {
      getBlockChunkGroup: block => block.chunkGroup,
      getModuleId: module => module.id
    },
    hooks: {
      processAssets: {
        tap: (_options, callback) => {
          onProcessAssets = callback
        }
      }
    },
    emitAsset: (name, source) => assets.set(name, source.source().toString())
  }
  const compiler = {
    hooks: {
      make: {
        tap: (_name, callback) => {
          onMake = callback
        }
      }
    }
  }

  new ReactLoadablePlugin({
    filename: 'react-loadable-manifest.json',
    pagesDir: path.join(projectDir, 'pages'),
    dev: false
  }).apply(compiler)
  onMake(compilation)
  onProcessAssets()

  return JSON.parse(assets.get('react-loadable-manifest.json'))
}

describe('Next loadable manifest across router layers', () => {
  const projectDir = path.resolve(__dirname, '../..')
  const key = `${path.relative(projectDir, path.join(projectDir, 'themes/themeRegistry.js'))} -> ./LayoutBase`

  it.each([
    [
      'Pages Router before App Router',
      [
        { layer: 'pages-dir-browser', id: 16690 },
        { layer: 'app-pages-browser', id: 68355 }
      ]
    ],
    [
      'App Router before Pages Router',
      [
        { layer: 'app-pages-browser', id: 68355 },
        { layer: 'pages-dir-browser', id: 16690 }
      ]
    ]
  ])('keeps the Pages Router id when %s', (_order, layers) => {
    const manifest = createManifest(layers)

    expect(manifest[key].id).toBe(16690)
    expect([...manifest[key].files].sort()).toEqual(
      ['static/chunks/16690.js', 'static/chunks/68355.js'].sort()
    )
  })
})
