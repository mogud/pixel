import { $, $$, notify } from './dom.mjs'
import { get, edit, settings } from './model.mjs'
import { syncSwatches } from './controls.mjs'

const source = $('#source')
const output = $('#output')
let worker
let thumbs
let activeEngine
let inFlight = false
let queued
let revision = 0

export function scaledCanvas(maxSide) {
  const mini = document.createElement('canvas')
  const factor = Math.min(1, maxSide / Math.max(source.width, source.height))
  mini.width = Math.max(1, Math.round(source.width * factor))
  mini.height = Math.max(1, Math.round(source.height * factor))
  const ctx = mini.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, mini.width, mini.height)
  return mini
}

export function imageWorker(canvas, receive, failure) {
  const task = new Worker(new URL('../worker.mjs', import.meta.url), { type: 'module' })
  task.onmessage = event => {
    if (event.data.type === 'error') failure(event.data.message)
    else receive(event.data)
  }
  task.onerror = event => failure(event.message || '浏览器无法启动 Worker')
  const { width, height } = canvas
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data.buffer
  task.postMessage({ type: 'load', width, height, pixels }, [pixels])
  return task
}

function paint(canvas, pixels) {
  const data = new ImageData(new Uint8ClampedArray(pixels), canvas.width, canvas.height)
  canvas.getContext('2d').putImageData(data, 0, 0)
}

function startThumbnails(engine) {
  thumbs?.terminate()
  const sample = scaledCanvas(240)
  const targets = $$('#modes canvas')
  for (const target of targets) {
    target.width = sample.width
    target.height = sample.height
    target.getContext('2d').drawImage(sample, 0, 0)
  }
  const presets = targets.map((_, i) => {
    const config = settings(i)
    config.size = [4, 2, 8, 6, 3, 2][i]
    return config
  })
  thumbs = imageWorker(sample, data => {
    if (data.type === 'thumb') paint(targets[data.id], data.pixels)
    if (data.type === 'done') thumbs.terminate()
  }, message => {
    thumbs.terminate()
    if (engine === 'wasm') startThumbnails('js')
    else console.warn('滤镜缩略图', message)
  })
  thumbs.postMessage({ type: 'thumbs', presets, engine })
}

function fail(message) {
  worker?.terminate()
  worker = undefined
  inFlight = false
  queued = null
  if (activeEngine === 'wasm') {
    notify('WebAssembly 不可用，已改用 Lin 的 JavaScript 内核。')
    edit('engine', 1)
  } else {
    $('.work').hidden = true
    $('#waiting').hidden = false
    $('#waiting').textContent = '处理失败，请重新打开图片'
    $('#timing').textContent = '未完成'
    notify('处理失败 · ' + message, 5500)
  }
}

function receive(data) {
  inFlight = false
  if (queued) {
    // 单个 Worker 按顺序完成。拖动时展示已算出的最近一帧，导出只在最终帧开放。
    if (data.mode === queued.config.mode) paint(output, data.pixels)
    pump()
    return
  }
  if (data.id !== revision) return
  paint(output, data.pixels)
  $('#art').toggleAttribute('data-smooth', [2, 3, 4].includes(get('mode')))
  syncSwatches(data.colors)
  $('#timing').textContent = data.elapsed.toFixed(1) + ' ms'
  $('#timing').title = '最近一帧的内核耗时，包含首次自动取色，不含绘制与传输'
  $('#waiting').hidden = true
  if ($('#art').hidden) {
    $('#art').hidden = false
    $('#art').classList.add('enter')
  }
  $('.work').hidden = true
  $('#export').disabled = false
  $('#viewport').setAttribute('aria-busy', 'false')
}

function pump() {
  if (!queued || inFlight) return
  inFlight = true
  worker.postMessage(queued)
  queued = null
}

export function requestFrame() {
  const engine = get('engine') ? 'js' : 'wasm'
  $('#export').disabled = true
  $('.work').hidden = false
  $('#viewport').setAttribute('aria-busy', 'true')
  if (!worker || engine !== activeEngine) {
    worker?.terminate()
    inFlight = false
    activeEngine = engine
    worker = imageWorker(source, receive, fail)
  }
  // 一次只发一个任务。连续输入时只保留最后一组待计算的参数。
  queued = { type: 'render', engine, id: ++revision, config: settings() }
  pump()
}

export function resetRenderer(engine) {
  worker?.terminate()
  worker = null
  inFlight = false
  queued = null
  $('#art').hidden = true
  $('#art').classList.remove('enter')
  output.width = source.width
  output.height = source.height
  startThumbnails(engine ? 'js' : 'wasm')
}
