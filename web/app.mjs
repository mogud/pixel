import { $, setupDialogs, closeMenu } from './ui/dom.mjs'
import { loadIcons } from './ui/icons.mjs'
import { edit, get, settings, openDocument } from './ui/model.mjs'
import { setupControls, showFile, syncControls } from './ui/controls.mjs'
import { setupViewport, resize, showView, holdOriginal, magnify, zoom, focusMode } from './ui/viewport.mjs'
import { setupFiles, loadFile, exportPng } from './ui/files.mjs'
import { requestFrame, resetRenderer } from './ui/render.mjs'
import { save, recover, setupStorage } from './ui/storage.mjs'
import { setupBenchmark } from './ui/benchmark.mjs'
import { setupShowcase } from './ui/showcase.mjs'

let file
let userOpening = false
let keyboardFocus = false

// @Extern("pixelChanged") 由 Lin 在提交、预览、撤销和视图变化后回调。
globalThis.pixelChanged = flags => {
  if (!file) return
  if (flags & 1) syncControls()
  if (flags & 2) requestFrame()
  if (flags & 4) save(file, settings(), get('engine'))
  if (flags & 8) showView()
}

function opened(image, config, engine = 0) {
  file = image
  if (typeof WebAssembly !== 'object') engine = 1
  showFile(image)
  resetRenderer(engine)
  openDocument(config, engine)
  resize(true)
}

function pick(next) {
  userOpening = true
  closeMenu()
  return loadFile({ ...next, config: file ? settings() : null, engine: file ? get('engine') : 0 })
}

function keyboard(event) {
  if ($('dialog[open]') || event.isComposing) return
  if (event.key === 'Tab') keyboardFocus = true
  const key = event.key.toLowerCase()
  const modifier = event.ctrlKey || event.metaKey
  if (key === 'escape') {
    if (!closeMenu(true) && document.body.classList.contains('focused')) focusMode()
    return
  }
  if (event.target.matches('input[type=number], input[type=text]') || event.altKey) return
  if (modifier && key === 'o') $('#open').click()
  else if (modifier && key === 's') exportPng()
  else if (modifier && key === 'z') edit(event.shiftKey ? 'redo' : 'undo')
  else if (modifier && key === 'y') edit('redo')
  else if (modifier) return
  else if (key === ' ') {
    if (event.target.closest('.menu') || (keyboardFocus && event.target.matches('button, a'))) return
    holdOriginal(true)
  } else if (key === '+' || key === '=') magnify(1.25)
  else if (key === '-') magnify(.8)
  else if (key === '0') zoom(0)
  else if (key === '1') zoom(1)
  else if (key === 'c' && !event.repeat) edit('view', get('view') === 2 ? 0 : 2)
  else if (key === 'f' && !event.repeat) focusMode()
  else if (key === '?') $('#shortcuts').showModal()
  else return
  event.preventDefault()
}

loadIcons()
setupDialogs()
setupControls(sample => pick({ sample }))
setupFiles(opened, pick)
setupViewport()
setupStorage()
setupBenchmark()
setupShowcase()
window.addEventListener('pointerdown', () => { keyboardFocus = false }, true)
window.addEventListener('keydown', keyboard)
window.addEventListener('keyup', e => { if (e.key === ' ') holdOriginal(false) })
window.addEventListener('blur', () => holdOriginal(false))

const draft = await recover()
if (!userOpening) {
  const ok = draft && await loadFile(draft)
  if (!ok && !userOpening && !await loadFile({ sample: 'coast' })) {
    $('#waiting').textContent = '示例加载失败，请打开本机图片'
  }
}
