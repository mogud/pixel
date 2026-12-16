import { $, $$, pressed } from './dom.mjs'
import { get } from './model.mjs'
import { modes } from './controls.mjs'

const explain = [
  '先按色块进行透明度加权采样，再用 Bayer 矩阵扰动亮度，找出调色板中最接近的颜色。',
  '每个像素块量化后，按 7、3、5、1 的权重把误差分给相邻色块。奇偶行反向扫描。',
  '把色块亮度映射到 5 × 7 字符点阵。每个字符用一个 I64 存放，右移后取最低位决定是否着墨。',
  '把像素映射到以网点中心为原点的局部坐标。网点面积随暗度增大，比较平方距离可省去开方。',
  '红、绿、蓝三个通道轮流增强，再根据行号模拟扫描线。调整强度可以改变明暗差。',
  '按亮度从调色板中取色。滑块改变亮度偏移，移动阴影和高光的分界。',
  '浏览器调用 Lin 导出的 Edit。Lin 管理参数、草稿和撤销历史，通过 pixelChanged 回调通知页面更新。',
  '同一个 Process 分别生成 JS 和 WebAssembly。Worker 把原图、输出、色板和临时数据放在一段连续内存中。'
]
const buttons = ['#filter-code', '#controller-code', '#kernel-code']
let snippets

function highlight(code) {
  const container = $('#snippet')
  container.replaceChildren()
  const tokens = code.split(/(\b(?:var|let|fun|pub|if|else|return|for|true|false)\b|@Export|\b(?:I32|I64|U8|Frame|Bool)\b|\b(?:0x[a-f0-9]+|\d+)\b)/g)
  tokens.forEach((text, i) => {
    if (i % 2 === 0) container.append(document.createTextNode(text))
    else {
      const token = document.createElement('span')
      token.className = /^\d/.test(text) ? 'number' : /^[A-Z]/.test(text) ? 'type' : 'keyword'
      token.textContent = text
      container.append(token)
    }
  })
  container.parentElement.scrollTo(0, 0)
}

async function show(tab) {
  const mode = get('mode')
  const index = tab === 0 ? mode : tab + 5
  buttons.forEach((query, i) => pressed($(query), tab === i))
  $('#filter-code').textContent = modes[mode][0]
  $('#explain').textContent = explain[index]
  $('#module-name').textContent = tab === 1 ? 'studio.mjs' : get('engine') ? 'kernel.mjs' : 'kernel.wasm'
  $('#build-commands').textContent = tab === 1 ? 'lin build --target js -o web/build/studio.mjs' :
    'lin build engine --target js -o web/build/kernel.mjs\nlin build engine --target wasm32-none -o web/build/kernel.wasm'
  try {
    snippets ??= fetch(new URL('../build/source.json', import.meta.url)).then(res => res.json())
    const { code, path, line } = (await snippets)[index]
    $('#source-file').textContent = path + ' · L' + line
    $('#open-source').href = 'https://github.com/mogud/pixel/blob/main/' + path + '#L' + line
    highlight(code)
  } catch {
    snippets = null
    $('#snippet').textContent = '无法读取代码片段，可在 GitHub 查看源码。'
  }
}

export function setupShowcase() {
  const dialog = $('#code-dialog')
  for (const el of $$('[data-code]')) el.onclick = () => {
    show(0)
    dialog.showModal()
  }
  buttons.forEach((query, i) => { $(query).onclick = () => show(i) })
}
