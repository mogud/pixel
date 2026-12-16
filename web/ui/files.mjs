import { $, notify } from './dom.mjs'
import { samples } from './controls.mjs'

const supported = /^image\/(?:png|jpeg|webp|avif|gif|bmp|x-ms-bmp)$/i
let ticket = 0
let afterOpen

async function decode(blob) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(blob) } catch {}
  }
  const url = URL.createObjectURL(blob)
  const img = new Image()
  try {
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function loadFile(doc) {
  const job = ++ticket
  const { sample, blob } = doc
  let bitmap
  try {
    let image = blob
    if (sample) {
      if (!Object.hasOwn(samples, sample)) throw new Error('示例不存在')
      const response = await fetch(new URL('../assets/' + sample + '.webp', import.meta.url))
      if (!response.ok) throw new Error('无法加载示例')
      image = await response.blob()
    }
    if (!image || !supported.test(image.type)) throw new Error('请使用 PNG、JPEG、WebP、GIF、AVIF 或 BMP 图片')
    if (image.size > 64 * 1024 * 1024) throw new Error('图片文件请控制在 64 MiB 以内')
    bitmap = await decode(image)
    if (job !== ticket) return false
    const w = bitmap.width
    const h = bitmap.height
    const scale = Math.min(1, 4096 / Math.max(w, h), Math.sqrt(8000000 / (w * h)))
    const width = Math.max(1, Math.floor(w * scale))
    const height = Math.max(1, Math.floor(h * scale))
    const canvas = $('#source')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)
    const name = sample ? samples[sample] + '.webp' : doc.name || '粘贴的图片.png'
    afterOpen({ name, sample, blob, width, height }, doc.config, doc.engine)
    if (scale < 1) notify('原图较大，已等比缩至 ' + width + ' × ' + height + ' px。导出将使用此尺寸。', 5500)
    return true
  } catch (error) {
    if (job !== ticket) return false
    const reason = error.name === 'EncodingError' ? '图片无法解码，请检查文件或更换格式' : error.message
    notify(reason, 4500)
    return false
  } finally {
    bitmap?.close?.()
  }
}

export function exportPng() {
  if ($('#export').disabled) { notify('正在处理，完成后即可导出'); return }
  const name = $('#filename').textContent.replace(/\.[a-z0-9]+$/i, '').replace(/[\\/:*?"<>|]/g, '_')
  $('#output').toBlob(blob => {
    if (!blob) { notify('PNG 编码失败，请重试'); return }
    const link = document.createElement('a')
    link.download = (name || 'pixel') + '-pixel.png'
    link.href = URL.createObjectURL(blob)
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }, 'image/png')
}

export function setupFiles(loaded, pick) {
  afterOpen = loaded
  const input = $('#picker')
  const accept = file => { if (file) pick({ name: file.name, blob: file }) }
  $('#open').onclick = $('#file-hint').onclick = () => input.click()
  $('#export').onclick = exportPng
  input.onchange = () => {
    accept(input.files[0])
    input.value = ''
  }
  window.addEventListener('paste', e => {
    if ($('dialog[open]')) return
    const file = Array.from(e.clipboardData?.files ?? []).find(f => f.type.startsWith('image/'))
    if (file) { e.preventDefault(); accept(file) }
  })
  const drop = $('#drop')
  window.addEventListener('dragover', e => {
    e.preventDefault()
    if (!$('dialog[open]') && e.dataTransfer.types.includes('Files')) {
      e.dataTransfer.dropEffect = 'copy'
      drop.hidden = false
    }
  })
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) drop.hidden = true })
  window.addEventListener('drop', e => {
    e.preventDefault()
    drop.hidden = true
    if (!$('dialog[open]')) accept(e.dataTransfer.files[0])
  })
  window.addEventListener('blur', () => { drop.hidden = true })
}
