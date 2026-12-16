import { $, $$, pressed, attachMenu, hex, notify } from './dom.mjs'
import { icon } from './icons.mjs'
import { studio, get, edit, fields } from './model.mjs'

export const modes = [
  ['像素化', '像素大小', '有序抖动'],
  ['误差扩散', '像素大小', '扩散强度'],
  ['ASCII 字符', '字符大小', '字符密度'],
  ['半调网点', '网点间距', '网点大小'],
  ['CRT 屏幕', '扫描线间距', '扫描强度'],
  ['渐变映射', '像素大小', '色阶偏移']
]
export const samples = {
  coast: '日落海岸', orbit: '星际旅人', alpine: '山间缆车', city: '霓虹夜城'
}
const names = ['自动取色', '暮色海岸', '极光终端', '掌机绿', '银盐灰阶', '霓虹日落', '靛蓝与金', '保留原色', '自定义']
const labels = { brightness: '亮度', contrast: '对比度', saturation: '饱和度', opacity: '不透明度', count: '颜色数量' }
const sliders = new Map()
let autoReady = false
let swatchKey = ''
let colorIndex = 0

function setupLibrary(openSample) {
  const tick = '<i>' + icon('check') + '</i>'
  for (const [id, [label]] of modes.entries()) {
    const btn = document.createElement('button')
    btn.dataset.mode = id
    btn.innerHTML = '<span class="thumb"><canvas></canvas>' + tick + '</span><span>' + label + '</span>'
    btn.onclick = () => edit('mode', id)
    $('#modes').append(btn)
  }
  for (const [name, label] of Object.entries(samples)) {
    const btn = document.createElement('button')
    btn.title = label
    btn.setAttribute('aria-label', label)
    btn.dataset.sample = name
    btn.innerHTML = '<span class="thumb"><img alt="" draggable="false" src="./assets/' + name + '.webp">' + tick + '</span>'
    btn.onclick = () => openSample(name)
    $('#samples').append(btn)
  }
  for (const tab of $$('nav [data-panel]')) {
    pressed(tab, tab.dataset.panel === 'effects')
    tab.onclick = () => {
      document.body.dataset.panel = tab.dataset.panel
      for (const other of $$('nav [data-panel]')) pressed(other, tab === other)
      $('.library').scrollLeft = 0
      $('.inspector').scrollTop = 0
    }
  }
}

function addSlider(parent, name, unit = '') {
  const row = document.createElement('div')
  row.className = 'control'
  row.innerHTML = '<label for="' + name + '"></label><div class="value"><input type="number" step="1"><span>' +
    unit + '</span></div><input type="range" step="1" id="' + name + '">'
  const label = row.querySelector('label')
  const range = row.querySelector('[type=range]')
  const number = row.querySelector('[type=number]')
  range.oninput = () => edit(name, range.valueAsNumber, false)
  range.onchange = () => edit(name, range.valueAsNumber)
  range.onpointercancel = () => edit('commit')
  range.onblur = () => edit('commit')
  number.onchange = () => {
    if (Number.isFinite(number.valueAsNumber)) edit(name, Math.round(number.valueAsNumber))
    number.value = get(name)
  }
  number.onkeydown = e => {
    if (e.key === 'Escape') number.value = get(name)
    if (e.key === 'Enter' || e.key === 'Escape') number.blur()
  }
  number.onfocus = () => number.select()
  label.title = '双击恢复默认值'
  label.ondblclick = () => edit(name, studio.DefaultValue(get('mode'), fields.indexOf(name)))
  sliders.set(name, { label, range, number })
  $(parent).append(row)
}

function setupPalettes() {
  for (let id = 0; id < names.length - 1; id++) {
    const btn = document.createElement('button')
    btn.dataset.palette = id
    const colors = Array.from({ length: studio.PaletteSize(id) }, (_, i) => studio.PresetColor(id, i))
    const strip = id === 0 || id === 7 ? '<i>' + icon(id ? 'image' : 'pipette') + '</i>' :
      colors.map(c => '<b style="background:' + hex(c) + '"></b>').join('')
    btn.innerHTML = '<span class="ribbon">' + strip + '</span>' + names[id] + '<i class="tick">' + icon('check') + '</i>'
    btn.onclick = () => edit('palette', id)
    $('#palette-list').append(btn)
  }
  attachMenu($('#palette'), $('#palette-list'))
  $('#add-color').onclick = () => openColor(get('count'), 0xb49bff, true)
  const dialog = $('#color-dialog')
  $('#hex').oninput = event => {
    const value = event.target.value.replace(/^#/, '')
    if (/^[\da-fA-F]{6}$/.test(value)) {
      $('#picker-color').value = '#' + value
      edit(10 + colorIndex, parseInt(value, 16), false)
    }
  }
  $('#picker-color').oninput = event => {
    $('#hex').value = event.target.value.toUpperCase()
    edit(10 + colorIndex, parseInt(event.target.value.slice(1), 16), false)
  }
  $('#color-form').onsubmit = event => {
    event.preventDefault()
    edit(10 + colorIndex, parseInt($('#hex').value.replace(/^#/, ''), 16))
    dialog.close('ok')
  }
  $('#remove-color').onclick = () => {
    edit('remove', colorIndex)
    dialog.close('ok')
  }
  dialog.onclose = () => {
    if (dialog.returnValue !== 'ok') edit('cancel')
    dialog.returnValue = ''
  }
}

function openColor(index, rgb, add) {
  colorIndex = index
  if (add) edit('add', rgb, false)
  $('#picker-color').value = $('#hex').value = hex(rgb)
  $('#color-title').textContent = add ? '添加颜色' : '编辑颜色'
  $('#remove-color').hidden = add || get('count') <= 2
  $('#color-dialog').showModal()
}

export function syncSwatches(colors) {
  if (colors) {
    if (get('palette') === 0) colors.forEach((c, i) => studio.SampleColor(i, c))
    autoReady = true
  }
  const count = get('count')
  const available = get('palette') !== 0 || autoReady
  const values = Array.from({ length: count }, (_, i) => studio.Read(10 + i))
  const key = [available, ...values].join('-')
  if (swatchKey === key) return
  swatchKey = key
  const grid = $('#swatches')
  grid.replaceChildren()
  grid.hidden = count === 0
  $('.no-palette').hidden = count !== 0
  $('#add-color').hidden = count === 0 || count >= 32
  $('#add-color').disabled = !available
  grid.style.setProperty('--columns', Math.min(count, 8))
  values.forEach((rgb, index) => {
    const button = document.createElement('button')
    button.title = available ? hex(rgb) : '取色中'
    button.disabled = !available
    button.setAttribute('aria-label', '编辑颜色 ' + (index + 1) + ' ' + hex(rgb))
    button.style.backgroundColor = available ? hex(rgb) : '#44444f'
    button.onclick = () => openColor(index, rgb, false)
    grid.append(button)
  })
}

let previous
export function syncControls() {
  const mode = get('mode')
  const palette = get('palette')
  const engine = get('engine')
  const count = get('count')
  if (palette === 0 && (!previous || previous.count !== count || previous.palette !== palette)) autoReady = false
  previous = { count, palette }
  for (const btn of $$('[data-mode]')) pressed(btn, Number(btn.dataset.mode) === mode)
  for (const btn of $$('[data-engine]')) pressed(btn, Number(btn.dataset.engine) === engine)
  $('#engine .led').classList.toggle('yellow', engine === 1)
  $('#engine-name').textContent = engine ? 'JavaScript' : 'WebAssembly'
  $('#undo').disabled = !get('past')
  $('#redo').disabled = !get('future')
  $('#mode-name').textContent = modes[mode][0]
  for (const [name, { label, range, number }] of sliders) {
    const id = fields.indexOf(name)
    const value = get(name)
    const min = studio.Limit(id, 0)
    const max = studio.Limit(id, 1)
    const text = labels[name] ?? modes[mode][id]
    label.textContent = text
    number.setAttribute('aria-label', text + '数值')
    for (const input of [range, number]) {
      input.min = min
      input.max = max
      input.value = value
    }
    range.style.setProperty('--fill', (value - min) / (max - min) * 100 + '%')
  }
  for (const btn of $$('[data-palette]')) {
    const id = Number(btn.dataset.palette)
    pressed(btn, id === palette)
    btn.hidden = id === 7 && (mode === 1 || mode === 5)
  }
  $('#palette-name').textContent = names[palette] + (palette && count ? ' · ' + count + ' 色' : '')
  $('#count-control').hidden = palette !== 0
  syncSwatches()
}

export function showFile({ name, sample, width, height }) {
  autoReady = false
  previous = null
  for (const btn of $$('[data-sample]')) pressed(btn, btn.dataset.sample === sample)
  $('#filename').textContent = name
  $('#filename').title = name
  $('#dimensions').textContent = width + ' × ' + height + ' px'
  $('#timing').textContent = '—'
  document.title = name + ' · Pixel Studio'
}

export function setupControls(openSample) {
  setupLibrary(openSample)
  setupPalettes()
  attachMenu($('#engine'), $('#engine-list'))
  for (const btn of $$('[data-engine]')) {
    btn.onclick = () => {
      edit('engine', Number(btn.dataset.engine))
      if (get('view') === 1) notify('已切换计算引擎，点击「效果」查看')
    }
  }
  $('#undo').onclick = () => edit('undo')
  $('#redo').onclick = () => edit('redo')
  $('#reset').onclick = () => edit('reset')
  $('#tone-reset').onclick = () => edit('resetTone')
  addSlider('#controls', 'size', 'px')
  addSlider('#controls', 'strength', '%')
  addSlider('#controls', 'opacity', '%')
  addSlider('#count-control', 'count')
  for (const name of ['brightness', 'contrast', 'saturation']) addSlider('#tone', name)
}
