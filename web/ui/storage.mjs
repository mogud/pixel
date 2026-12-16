// IndexedDB 只留一个本地文档。原始 Blob 只在换图时写入，滑块操作只保存小型设置。
import { $, notify } from './dom.mjs'

const preference = 'lin-pixel-autosave-v1'
let database
let generation = 0
let asset
let last
let enabled = true
try { enabled = localStorage.getItem(preference) !== 'off' } catch {}

function connect() {
  if (database) return database
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('lin-pixel-studio', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('draft')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('无法访问草稿'))
  })
  return database
}

async function access(mode, work) {
  const db = await connect()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('draft', mode)
    const result = work(tx.objectStore('draft'))
    tx.oncomplete = () => resolve(result?.result)
    tx.onabort = () => reject(tx.error)
    tx.onerror = () => reject(tx.error)
  })
}

function status(message, off = false) {
  $('#save-status').textContent = message
  $('.saved').toggleAttribute('data-off', off)
}

export async function recover() {
  if (!enabled) return
  try {
    const doc = await access('readonly', store => store.get('document'))
    if (!doc || doc.version !== 1) return
    const blob = doc.sample ? undefined : await access('readonly', store => store.get('blob'))
    if (doc.sample || blob instanceof Blob) return { ...doc, blob }
  } catch {
    status('草稿不可用', true)
  }
}

export async function save(file, config, engine) {
  last = { file, config, engine }
  if (!enabled) { status('自动保存已关闭', true); return }
  const revision = ++generation
  try {
    await access('readwrite', store => {
      if (file.sample) store.delete('blob')
      else if (asset !== file.blob) store.put(file.blob, 'blob')
      store.put({ version: 1, name: file.name, sample: file.sample, config, engine }, 'document')
    })
    if (revision !== generation) return
    asset = file.blob
    status('草稿已保存至本地')
  } catch {
    if (revision === generation) status('草稿保存失败', true)
  }
}

export function setupStorage() {
  const toggle = $('#autosave')
  toggle.checked = enabled
  toggle.onchange = async () => {
    enabled = toggle.checked
    try { localStorage.setItem(preference, enabled ? 'on' : 'off') } catch {}
    if (enabled) {
      if (last) await save(last.file, last.config, last.engine)
      return
    }
    ++generation
    asset = null
    try {
      await access('readwrite', store => store.clear())
      if (!enabled) status('自动保存已关闭', true)
    } catch {
      status('草稿不可用', true)
      $('#storage p').textContent = '浏览器拒绝访问草稿，无法确认是否已清除。可通过浏览器的站点设置删除数据。'
      notify('浏览器无法访问草稿')
    }
  }
}
