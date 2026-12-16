// 可选端到端验收。启动静态站点后执行 node tests/browser.mjs [URL]。
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'

const require = createRequire(new URL('../.lin/qa/package.json', import.meta.url))
const { chromium } = require('playwright-core')
const executablePath = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'
].find(existsSync)
const url = process.argv[2] || 'http://127.0.0.1:4173/'
const local = ['127.0.0.1', 'localhost'].includes(new URL(url).hostname)
const browser = await chromium.launch({ executablePath, headless: true })
const errors = []
const shots = process.env.SHOTS
const screenshot = async (p, name) => {
  if (shots) await p.screenshot({ path: shots + '/' + name + '.png', animations: 'disabled' })
}

function listen(page) {
  // 公网验收还包含 DNS、跨区链路、TLS 和多个全新浏览器上下文的冷加载。
  page.setDefaultTimeout(local ? 15000 : 60000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
}

async function ready(p) {
  await p.locator('#export:enabled').waitFor()
}

async function hash(p) {
  await ready(p)
  return p.locator('#output').evaluate(async canvas => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data))).join('.')
  })
}

async function checkServer() {
  if (!local) return
  for (const path of ['build/kernel.wasm', 'assets/coast.webp', 'build/source.json']) {
    const address = new URL(path, url)
    const expected = readFileSync(new URL('../web/' + path, import.meta.url))
    const head = await fetch(address, { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal(head.headers.get('content-length'), String(expected.length))
    assert.equal((await head.arrayBuffer()).byteLength, 0)
    const get = await fetch(address)
    assert.equal(get.headers.get('content-length'), head.headers.get('content-length'))
    assert.deepEqual(Buffer.from(await get.arrayBuffer()), expected)
  }
  console.log('✓ 本地预览的 HEAD 长度、空响应体和 GET 逐字节校验')
}

async function checkDesktop() {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  listen(p)
  await p.goto(url)
  await ready(p)
  const initial = await hash(p)
  assert.match(await p.title(), /日落海岸/)
  assert.equal(await p.locator('#modes button').count(), 6)
  assert.equal(await p.locator('#swatches button').count(), 16)
  assert.equal(await p.locator('#engine-name').textContent(), 'WebAssembly')
  await screenshot(p, 'desktop')
  console.log('✓ 初始画布与色板')
  await p.click('.build-label')
  await p.waitForFunction(() => document.querySelector('#snippet').textContent.startsWith('fun Shade('))
  await screenshot(p, 'source')
  await p.click('#controller-code')
  await p.locator('#snippet').getByText('@Export').waitFor()
  assert.match(await p.innerText('#snippet'), /fun Edit/)
  await p.click('#kernel-code')
  assert.match(await p.innerText('#snippet'), /fun Process/)
  await p.keyboard.press('Escape')
  console.log('✓ 内置源码与两个编译目标')

  await p.click('#engine')
  await p.click('[data-engine="1"]')
  assert.equal(await hash(p), initial)
  assert.equal(await p.locator('#engine-name').textContent(), 'JavaScript')
  await p.click('#engine')
  await p.click('[data-engine="0"]')
  assert.equal(await hash(p), initial)
  assert(await p.isDisabled('#undo'))
  console.log('✓ 切换双引擎后的完整 RGBA 哈希一致')

  const box = await p.locator('#size').boundingBox()
  await p.mouse.move(box.x + box.width * .15, box.y + box.height / 2)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width * .67, box.y + box.height / 2, { steps: 12 })
  await p.mouse.up()
  const changed = await hash(p)
  assert.notEqual(changed, initial)
  await p.click('#undo')
  assert.equal(await hash(p), initial)
  assert(await p.isDisabled('#undo'))
  await p.keyboard.press('Control+Shift+z')
  assert.equal(await hash(p), changed)
  await p.click('#reset')
  assert.equal(await hash(p), initial)
  console.log('✓ 连续拖动只占一条历史，重做与重置可用')

  await p.click('[data-view="2"]')
  await p.keyboard.down('Space')
  assert.equal(await p.getAttribute('[data-view="1"]', 'aria-pressed'), 'true')
  await p.keyboard.up('Space')
  assert.equal(await p.getAttribute('[data-view="2"]', 'aria-pressed'), 'true')
  const handle = await p.locator('#divider').boundingBox()
  await p.mouse.move(handle.x + 15, handle.y + 40)
  await p.mouse.down()
  await p.mouse.move(handle.x - 135, handle.y + 40)
  await p.mouse.up()
  assert(Number(await p.getAttribute('#divider', 'aria-valuenow')) < 45)
  await screenshot(p, 'compare')
  await p.click('#plus')
  await p.click('#percent')
  assert.equal(await p.locator('#percent').textContent(), '100%')
  await p.waitForFunction(() => document.querySelector('#art').getBoundingClientRect().width === 1440)
  const pos = await p.locator('#art').evaluate(el => el.getBoundingClientRect().x)
  await p.mouse.move(610, 430)
  await p.mouse.down()
  await p.mouse.move(716, 470)
  await p.mouse.up()
  await p.waitForFunction(x => document.querySelector('#art').getBoundingClientRect().x > x + 100, pos)
  await p.click('#fit')
  await p.click('#focus')
  assert(await p.locator('.inspector').isHidden())
  await p.keyboard.press('Escape')
  assert(await p.locator('.inspector').isVisible())
  await p.click('[data-view="0"]')
  console.log('✓ 原图对比、缩放平移与专注模式')

  await p.click('.bench-button')
  await p.locator('#again:enabled').waitFor()
  assert.match(await p.innerText('#bench-check'), /逐字节一致/)
  assert.equal(await p.locator('.measure').count(), 2)
  console.log('✓ 实测', (await p.innerText('#bench-results')).replaceAll('\n', ' '))
  await screenshot(p, 'benchmark')
  await p.keyboard.press('Escape')
  const hashes = new Set([initial])
  for (let i = 1; i < 6; i++) {
    await p.click('[data-mode="' + i + '"]')
    hashes.add(await hash(p))
    await screenshot(p, 'effect' + i)
  }
  assert.equal(hashes.size, 6)
  await p.click('[data-mode="0"]')
  await ready(p)
  await p.click('#palette')
  await screenshot(p, 'palettes')
  await p.click('[data-palette="3"]')
  await ready(p)
  assert.equal(await p.locator('#swatches button').count(), 4)
  const first = await p.locator('#swatches button').first().getAttribute('title')
  await p.click('#swatches button:first-child')
  await p.fill('#hex', '#FFFF00')
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => document.querySelector('#swatches button').title !== '#FFFF00')
  assert.equal(await p.locator('#swatches button').first().getAttribute('title'), first)
  await p.click('#swatches button:first-child')
  await p.fill('#hex', '#FF8811')
  await p.click('#color-form [type=submit]')
  await p.click('#add-color')
  await p.fill('#hex', '#1C9B8A')
  await p.click('#color-form [type=submit]')
  assert.equal(await p.locator('#swatches button').count(), 5)
  await p.click('#swatches button:last-child')
  await p.click('#remove-color')
  assert.equal(await p.locator('#swatches button').count(), 4)
  await p.click('[data-sample="city"]')
  await p.waitForFunction(() => document.title.includes('霓虹夜城'))
  const custom = await hash(p)
  await p.reload()
  assert.equal(await hash(p), custom)
  assert.equal(await p.locator('#swatches button').first().getAttribute('title'), '#FF8811')
  assert(await p.isDisabled('#undo'))
  console.log('✓ 六种效果、手动配色、切换图片与草稿恢复')

  const png = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 19
    c.height = 11
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#48A6E5'
    ctx.fillRect(0, 0, 11, 11)
    ctx.fillStyle = 'rgba(212,87,220,0.5)'
    ctx.fillRect(11, 0, 4, 11)
    return c.toDataURL().split(',')[1]
  })
  await p.setInputFiles('#picker', { name: 'alpha.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await p.waitForFunction(() => document.title.startsWith('alpha.png'))
  const uploaded = await hash(p)
  await p.reload()
  assert.equal(await hash(p), uploaded)
  await p.click('[data-view="1"]')
  const download = p.waitForEvent('download')
  await p.click('#export')
  const dl = await download
  assert.equal(dl.suggestedFilename(), 'alpha-pixel.png')
  const file = await dl.createReadStream()
  const bytes = []
  for await (const chunk of file) bytes.push(chunk)
  const exported = await p.evaluate(async url => {
    const blob = await (await fetch(url)).blob()
    const img = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, img.width, img.height).data
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
    return [img.width, img.height, data[3], data[11 * 4 + 3], data[18 * 4 + 3], Array.from(digest).join('.')]
  }, 'data:image/png;base64,' + Buffer.concat(bytes).toString('base64'))
  assert.deepEqual(exported, [19, 11, 255, 128, 0, uploaded])
  await p.click('.saved')
  await p.uncheck('#autosave')
  await p.click('#storage [data-close].primary')
  await p.locator('#save-status').getByText('自动保存已关闭').waitFor()
  await p.reload()
  assert.equal(await hash(p), initial)
  console.log('✓ PNG 导入、透明度、导出逐字节回读与清除草稿')
  await p.close()
}

async function checkInputsAndFallback() {
  const p = await browser.newPage({ reducedMotion: 'reduce' })
  listen(p)
  // 模拟 WebAssembly 模块失效，不影响真实 JS 模块和用户图片。
  await p.route('**/build/kernel.wasm', route => route.fulfill({
    contentType: 'application/wasm', body: Buffer.from([1])
  }))
  await p.goto(url)
  await ready(p)
  assert.equal(await p.innerText('#engine-name'), 'JavaScript')
  assert.match(await p.innerText('#toast'), /WebAssembly/)
  for (const type of ['paste', 'drop']) {
    const name = type + '.png'
    await p.evaluate(async type => {
      const canvas = document.createElement('canvas')
      canvas.width = type === 'drop' ? 8192 : 33
      canvas.height = 64
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#FFCC33'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      const blob = await new Promise(resolve => canvas.toBlob(resolve))
      const files = new DataTransfer()
      files.items.add(new File([blob], type + '.png', { type: 'image/png' }))
      const event = type === 'paste'
        ? new ClipboardEvent('paste', { clipboardData: files, bubbles: true })
        : new DragEvent('drop', { dataTransfer: files, bubbles: true })
      document.dispatchEvent(event)
    }, type)
    await p.waitForFunction(name => document.title.startsWith(name), name)
    await ready(p)
    assert.equal(await p.innerText('#dimensions'), type === 'drop' ? '4096 × 32 px' : '33 × 64 px')
  }
  const original = await hash(p)
  await p.setInputFiles('#picker', { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from([1, 2, 3]) })
  await p.waitForFunction(() => document.querySelector('#toast').textContent.includes('无法解码'))
  assert.equal(await hash(p), original)
  console.log('✓ WebAssembly 异常回退、粘贴、拖放、超长图缩放和无效文件保护')
  await p.close()
}

async function checkMobile() {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  listen(p)
  await p.goto(url)
  await ready(p)
  await screenshot(p, 'portrait')
  await p.tap('nav [data-panel="examples"]')
  await p.tap('[data-sample="alpine"]')
  await p.waitForFunction(() => document.title.includes('山间缆车'))
  await ready(p)
  await p.tap('nav [data-panel="controls"]')
  await screenshot(p, 'adjust')
  await p.tap('#palette')
  await p.tap('[data-palette="2"]')
  await ready(p)
  assert.equal(await p.locator('#swatches button').count(), 8)
  await p.tap('nav [data-bench]')
  await p.locator('#again:enabled').waitFor()
  assert.match(await p.innerText('#bench-check'), /一致/)
  await screenshot(p, 'mobile-bench')
  await p.tap('#benchmark [data-close]')
  for (const [width, height] of [[320, 570], [768, 1024], [844, 390]]) {
    await p.setViewportSize({ width, height })
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
    assert((await p.locator('#viewport').boundingBox()).height > 90)
  }
  console.log('✓ 手机触摸界面、尺寸切换与性能对比')
  await p.close()
}

try {
  await checkServer()
  await checkDesktop()
  await checkMobile()
  await checkInputsAndFallback()
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(errors)
  for (const c of browser.contexts()) for (const p of c.pages()) await screenshot(p, 'failure')
  throw e
} finally {
  await browser.close()
}
