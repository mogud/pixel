import { $, $$ } from './dom.mjs'
import { modes } from './controls.mjs'
import { settings } from './model.mjs'
import { scaledCanvas, imageWorker } from './render.mjs'
import { icon } from './icons.mjs'

let test
const dialog = $('#benchmark')
const panel = $('#bench-results')
const status = $('#bench-check')
const speed = $('#bench-speed')

function done(error, message) {
  test?.terminate()
  $('#again').disabled = false
  status.classList.toggle('error', error)
  status.textContent = message
  if (!error) status.insertAdjacentHTML('afterbegin', icon('check'))
}

function show({ results, different, paletteDiff, bytes }, area) {
  const [wasm, js] = results
  const max = Math.max(wasm.ms, js.ms, .01)
  const min = Math.min(wasm.ms, js.ms)
  const winner = wasm.ms < js.ms ? 'WASM' : 'JS'
  speed.textContent = min < .01 ? '低于计时精度' :
    (max / min < 1.02 ? '用时接近' : winner + ' 快 ' + (max / min).toFixed(1) + '×')
  panel.replaceChildren()
  for (const { name, size, ms } of results) {
    const row = document.createElement('div')
    const label = name === 'wasm' ? 'WebAssembly' : 'JavaScript'
    const throughput = ms > 0 ? (area / (ms * 1000)).toFixed(1) + ' MP/s' : '—'
    row.className = 'measure'
    row.innerHTML = '<strong>' + label + '</strong><small>' + (size / 1024).toFixed(1) +
      ' KiB · ' + throughput + '</small><strong>' + ms.toFixed(2) + ' ms</strong>' +
      '<div class="bar"><b style="--width:' + Math.max(.5, ms / max * 100) + '%"></b></div>'
    panel.append(row)
  }
  if (different || paletteDiff) done(true, '差异 ' + different + ' 字节，调色板有 ' + paletteDiff + ' 个色值不同')
  else done(false, '输出逐字节一致，共 ' + bytes.toLocaleString() + ' 字节')
}

function run() {
  test?.terminate()
  $('#again').disabled = true
  const config = settings()
  const mini = scaledCanvas(512)
  const { width, height } = mini
  const preview = $('#bench-preview')
  preview.width = width
  preview.height = height
  preview.getContext('2d').drawImage(mini, 0, 0)
  $('#bench-mode').textContent = modes[config.mode][0] + (config.count ? ' · ' + config.count + ' 色' : '')
  $('#bench-size').textContent = width + ' × ' + height + ' px · 5 轮'
  panel.innerHTML = '<progress max="1" aria-label="测试进度"></progress>'
  speed.textContent = ''
  status.classList.remove('error')
  status.textContent = '正在预热两个内核…'
  test = imageWorker(mini, data => {
    if (data.type === 'progress') {
      $('progress').value = data.value
      status.textContent = '正在测试，第 ' + Math.round(data.value * 5) + ' 轮已完成'
    }
    if (data.type === 'compare') show(data, width * height)
  }, message => {
    panel.replaceChildren()
    done(true, '无法完成两个内核的测试 · ' + message)
  })
  test.postMessage({ type: 'compare', config })
}

export function setupBenchmark() {
  for (const btn of $$('[data-bench]')) btn.onclick = () => {
    dialog.showModal()
    run()
  }
  $('#again').onclick = run
  dialog.onclose = () => test?.terminate()
}
