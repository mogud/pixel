import { $, $$, pressed } from './dom.mjs'
import { icon } from './icons.mjs'
import { studio, get, edit } from './model.mjs'

const viewport = $('#viewport')
const art = $('#art')
const source = $('#source')
const output = $('#output')
const overlay = $('#compare')
const divider = $('#divider')
const pointers = new Map()
let geometry
let held = false
let draggingDivider = false

export function resize(reset = false) {
  studio.Resize(viewport.clientWidth, viewport.clientHeight, source.width, source.height, Number(reset))
  position()
}

function position() {
  const [zoom, dx, dy] = [0, 1, 2].map(studio.Metric)
  const width = source.width * zoom
  const height = source.height * zoom
  const w = viewport.clientWidth
  const h = viewport.clientHeight
  const x = (w - width) * 0.5 + dx
  const y = (h - height) * 0.5 + dy
  geometry = { x, y, width, height, w, h }
  art.style.width = width + 'px'
  art.style.height = height + 'px'
  art.style.transform = 'translate(' + (dx - width / 2) + 'px, ' + (dy - height / 2) + 'px)'
  art.toggleAttribute('data-large', zoom > 1)
  $('#percent').textContent = (zoom < .1 ? (zoom * 100).toFixed(1) : Math.round(zoom * 100)) + '%'
  $('#minus').disabled = zoom <= Math.min(.05, studio.Metric(3)) + .000001
  $('#plus').disabled = zoom >= 32
  viewport.style.cursor = width > w + .1 || height > h + .1 ? (pointers.size ? 'grabbing' : 'grab') : 'default'
  showView()
}

export function showView() {
  if (!geometry) return
  const mode = held ? 1 : get('view')
  for (const btn of $$('[data-view]')) pressed(btn, Number(btn.dataset.view) === mode)
  source.hidden = mode === 0
  output.hidden = mode === 1
  overlay.hidden = mode !== 2
  if (mode !== 2) {
    source.style.clipPath = output.style.clipPath = ''
    return
  }
  const { x, y, width, height, w, h } = geometry
  const left = Math.max(x, 0)
  const top = Math.max(y, 0)
  const visible = Math.min(x + width, w) - left
  const split = get('split') / 1000
  const offset = left + visible * split - x
  // 两个画布互斥裁切，半透明像素不会叠加两次。
  source.style.clipPath = 'inset(0 ' + (width - offset) + 'px 0 0)'
  output.style.clipPath = 'inset(0 0 0 ' + offset + 'px)'
  Object.assign(overlay.style, {
    left: left + 'px', top: top + 'px', width: visible + 'px',
    height: Math.min(y + height, h) - top + 'px'
  })
  divider.style.left = split * 100 + '%'
  divider.setAttribute('aria-valuenow', String(Math.round(split * 100)))
  $('.before').hidden = visible * split < 88
  $('.after').hidden = visible * (1 - split) < 88
}

export function holdOriginal(value) {
  held = value
  showView()
}

export function zoom(target, x = 0, y = 0) {
  studio.Zoom(target, x, y)
  position()
}

export function magnify(factor, x = 0, y = 0) {
  zoom(studio.Metric(0) * factor, x, y)
}

export function focusMode() {
  const focused = document.body.classList.toggle('focused')
  const button = $('#focus')
  button.title = focused ? '显示侧栏 (F)' : '隐藏侧栏 (F)'
  button.setAttribute('aria-label', button.title)
  button.innerHTML = icon(focused ? 'collapse' : 'expand')
  requestAnimationFrame(() => resize())
}

function anchor(x, y) {
  const r = viewport.getBoundingClientRect()
  return [x - r.left - r.width / 2, y - r.top - r.height / 2]
}

function gesture() {
  const [a, b] = [...pointers.values()]
  if (!b) return { ...a, distance: 1 }
  return {
    x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
}

function slide(x) {
  const r = overlay.getBoundingClientRect()
  edit('split', Math.round((x - r.left) / r.width * 1000))
}

export function setupViewport() {
  for (const btn of $$('[data-view]')) btn.onclick = () => edit('view', Number(btn.dataset.view))
  $('#focus').onclick = focusMode
  $('#fit').onclick = () => zoom(0)
  $('#percent').onclick = () => zoom(1)
  $('#minus').onclick = () => magnify(.8)
  $('#plus').onclick = () => magnify(1.25)
  divider.onpointerdown = event => {
    if (event.button !== 0) return
    event.stopPropagation()
    draggingDivider = true
    divider.setPointerCapture(event.pointerId)
    slide(event.clientX)
  }
  divider.onpointermove = event => {
    if (draggingDivider && divider.hasPointerCapture(event.pointerId)) slide(event.clientX)
  }
  divider.onlostpointercapture = () => { draggingDivider = false }
  divider.onkeydown = event => {
    if (event.key === 'ArrowLeft') edit('split', get('split') - 20)
    if (event.key === 'ArrowRight') edit('split', get('split') + 20)
    if (event.key === 'Home') edit('split', 0)
    if (event.key === 'End') edit('split', 1000)
  }
  viewport.addEventListener('wheel', e => {
    e.preventDefault()
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
    magnify(Math.exp(Math.max(-1, Math.min(1, -delta * .002))), ...anchor(e.clientX, e.clientY))
  }, { passive: false })
  viewport.onpointerdown = e => {
    if (e.button !== 0 || draggingDivider) return
    viewport.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    position()
  }
  viewport.onpointermove = e => {
    if (!pointers.has(e.pointerId)) return
    const old = gesture()
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const next = gesture()
    if (pointers.size > 1) studio.Zoom(studio.Metric(0) * next.distance / old.distance, ...anchor(old.x, old.y))
    studio.Move(next.x - old.x, next.y - old.y)
    position()
  }
  viewport.onlostpointercapture = e => {
    if (pointers.delete(e.pointerId)) position()
  }
  viewport.ondblclick = e => {
    if (!overlay.contains(e.target)) zoom(Math.abs(studio.Metric(0) - 1) < .01 ? 0 : 1, ...anchor(e.clientX, e.clientY))
  }
  new ResizeObserver(() => resize()).observe(viewport)
}
