// 每份工作区有独立的 Worker，切换图片时一起释放其线性内存。
import { Kernel, compareBytes } from './ui/kernel.mjs'

const paths = {
  wasm: new URL('./build/kernel.wasm', import.meta.url),
  js: new URL('./build/kernel.mjs', import.meta.url)
}
let documentPixels
const kernels = new Map()

async function download(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('内核加载失败 HTTP ' + response.status)
  return response.arrayBuffer()
}

async function kernel(engine) {
  if (!kernels.has(engine)) {
    const api = engine === 'wasm'
      ? (await WebAssembly.instantiate(await download(paths.wasm), {})).instance.exports
      : await import(paths.js.href)
    const { width, height, pixels } = documentPixels
    kernels.set(engine, new Kernel(api, width, height, new Uint8ClampedArray(pixels)))
  }
  return kernels.get(engine)
}

async function render({ id, engine, config }) {
  const k = await kernel(engine)
  const start = performance.now()
  k.prepare(config)
  const output = k.process(config)
  const elapsed = performance.now() - start
  const pixels = output.slice().buffer
  const colors = Array.from(k.palette.subarray(0, config.count))
  self.postMessage({ type: 'render', id, engine, mode: config.mode, elapsed, colors, pixels }, [pixels])
}

async function thumbnails({ presets, engine }) {
  const k = await kernel(engine)
  for (const config of presets) {
    k.prepare(config)
    const pixels = k.process(config).slice().buffer
    self.postMessage({ type: 'thumb', id: config.mode, pixels }, [pixels])
  }
  self.postMessage({ type: 'done' })
}

async function compare({ config }) {
  const names = ['wasm', 'js']
  const times = { wasm: [], js: [] }
  const engines = await Promise.all(names.map(kernel))
  const sizes = await Promise.all(names.map(async name => (await download(paths[name])).byteLength))
  for (const k of engines) {
    k.prepare(config)
    k.process(config)
  }
  // 交替顺序减少先后偏差，计时区间只包含 Lin Process 调用。
  const rounds = 5
  for (let i = 0; i < rounds; i++) {
    for (const index of i % 2 === 0 ? [0, 1] : [1, 0]) {
      const start = performance.now()
      engines[index].process(config)
      times[names[index]].push(performance.now() - start)
    }
    self.postMessage({ type: 'progress', value: (i + 1) / rounds })
  }
  const results = names.map((name, i) => ({
    name, size: sizes[i], ms: times[name].sort((a, b) => a - b)[Math.floor(rounds / 2)]
  }))
  const different = compareBytes(engines[0].output, engines[1].output)
  const paletteDiff = compareBytes(engines[0].palette.subarray(0, config.count),
    engines[1].palette.subarray(0, config.count))
  self.postMessage({ type: 'compare', results, different, paletteDiff, bytes: engines[0].output.length })
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') documentPixels = data
    if (data.type === 'render') await render(data)
    if (data.type === 'thumbs') await thumbnails(data)
    if (data.type === 'compare') await compare(data)
  } catch (err) {
    self.postMessage({ type: 'error', id: data.id, engine: data.engine, message: err.message })
  }
}
