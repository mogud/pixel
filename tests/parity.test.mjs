// 直接加载发布到浏览器的三份二进制/模块，避免只测到宿主平台的编译结果。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as js from '../web/build/kernel.mjs'
import { Kernel, compareBytes } from '../web/ui/kernel.mjs'
import { edit, get, settings, openDocument, studio } from '../web/ui/model.mjs'

const binary = readFileSync(new URL('../web/build/kernel.wasm', import.meta.url))
const module = new WebAssembly.Module(binary)
const wasm = new WebAssembly.Instance(module).exports

function fixture(width, height, pixels) {
  return [wasm, js].map(api => new Kernel(api, width, height, pixels))
}

function processBoth(kernels, config) {
  const result = kernels.map(k => {
    k.prepare(config)
    return k.process(config)
  })
  assert.equal(compareBytes(kernels[0].palette.subarray(0, config.count),
    kernels[1].palette.subarray(0, config.count)), 0)
  assert.equal(compareBytes(...result), 0)
  return result[0]
}

function rng(seed) {
  return n => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) % n
  }
}

test('页面展示的函数和行号来自本次构建的 Lin 源码', () => {
  const snippets = JSON.parse(readFileSync(new URL('../web/build/source.json', import.meta.url), 'utf8'))
  assert.equal(snippets.length, 8)
  for (const { path, line, code } of snippets) {
    const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8')
    const start = source.indexOf(code)
    assert.notEqual(start, -1)
    assert.equal(source.slice(0, start).split('\n').length, line)
  }
})

test('wasm32-none 无导入，公开的内核接口与 JS 模块一致', () => {
  assert.deepEqual(WebAssembly.Module.imports(module), [])
  for (const api of [wasm, js]) {
    for (const name of ['Reserve', 'Process', 'ExtractPalette']) assert.equal(typeof api[name], 'function')
    assert.equal(api.Reserve(-1n), 0n)
    assert.equal(api.Process(0n, 2, 2, 0, 1, 0, 0, 0, 0, 100, 0), 1)
  }
})

test('真实导出函数保留像素布局、取色顺序与图像边界', () => {
  const pair = fixture(3, 1, Uint8Array.of(255, 0, 0, 255, 0, 0, 255, 255, 0, 255, 0, 127))
  const cfg = { ...settings(0), size: 2, strength: 0, palette: 7, count: 0 }
  assert.deepEqual([...processBoth(pair, cfg)], [128, 0, 128, 255, 128, 0, 128, 255, 0, 255, 0, 127])
  processBoth(pair, { ...settings(0), count: 3 })
  assert.deepEqual([...pair[0].palette.subarray(0, 3)], [0x0000ff, 0xff0000, 0x00ff00])
  const empty = fixture(1, 1, Uint8Array.of(7, 55, 77, 0))
  assert.deepEqual([...processBoth(empty, { ...settings(0), count: 2 })], [7, 55, 77, 0])
  assert.deepEqual([...empty[0].palette.subarray(0, 2)], [0, 0xffffff])
})

test('六种滤镜 × 多种图幅、色板和参数逐字节相同，透明度不漂移', () => {
  const rand = rng(0x399717)
  for (const [width, height] of [[1, 1], [1, 67], [131, 1], [13, 17], [111, 85], [2048, 3]]) {
    const input = Uint8Array.from({ length: width * height * 4 }, () => rand(256))
    const pair = fixture(width, height, input)
    for (let mode = 0; mode < 6; mode++) {
      const original = settings(mode)
      for (let i = 0; i < 9; i++) {
        const count = [2, 4, 32, 13][i % 4]
        const config = i === 0 ? original : {
          mode, size: [1, 2, 3, 4, 12, 21, 39, 48][i - 1],
          strength: rand(101), brightness: rand(201) - 100, contrast: rand(201) - 100,
          saturation: rand(201) - 100, opacity: i === 7 ? 0 : rand(101),
          palette: i < 5 ? 0 : 8, count, colors: Array.from({ length: count }, () => rand(0x1000000))
        }
        const result = processBoth(pair, config)
        for (let j = 3; j < input.length; j += 4) {
          assert.equal(result[j], input[j])
          if (input[j] === 0 || config.opacity === 0) {
            assert.equal(result[j - 1], input[j - 1])
            assert.equal(result[j - 2], input[j - 2])
            assert.equal(result[j - 3], input[j - 3])
          }
        }
      }
      const first = processBoth(pair, original).slice()
      processBoth(pair, settings((mode + 1) % 6))
      assert.deepEqual(processBoth(pair, original), first)
    }
  }
})

test('内存增长后反复切换效果，工作区不再扩容', () => {
  const pair = fixture(1024, 768, new Uint8Array(1024 * 768 * 4).fill(226))
  const allocated = pair.map(k => k.output.buffer)
  for (const mode of [0, 1, 0]) processBoth(pair, settings(mode))
  for (const [i, k] of pair.entries()) {
    assert.equal(k.api.memory.buffer ?? k.api.memory, allocated[i])
    assert.equal(k.output[3], 226)
  }
})

test('JS 编辑控制器触发宿主回调，自定义色板存取与历史隔离', () => {
  const flags = []
  globalThis.pixelChanged = value => flags.push(value)
  openDocument(null, 0)
  edit('size', 19, false)
  edit('size', 21, true)
  edit('engine', 1)
  edit('view', 2)
  assert.deepEqual(flags, [15, 3, 7, 7, 8])
  assert.equal(get('past'), 1)
  edit('undo')
  assert.equal(get('size'), 7)
  assert.equal(get('engine'), 1)
  edit('redo')
  assert.equal(get('size'), 21)
  edit('palette', 2)
  edit(10, 0x776699)
  edit('add', 0x123456)
  const frozen = settings()
  const before = studio.memory
  for (let i = 0; i < 900; i++) openDocument(frozen, 1)
  assert.equal(studio.memory, before)
  assert.deepEqual(settings(), frozen)
  assert.equal(get('view'), 0)
  assert.equal(get('past'), 0)
  delete globalThis.pixelChanged
})
