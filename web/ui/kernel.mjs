// Lin 的两个输出共用这份内存协议。每个实例只处理一张源图。
const MAX_COLORS = 32
const PALETTE_BYTES = MAX_COLORS * Int32Array.BYTES_PER_ELEMENT
const CLUSTER_BYTES = (4096 * 2 + MAX_COLORS * 4) * Int32Array.BYTES_PER_ELEMENT

export class Kernel {
  constructor(api, width, height, source) {
    const bytes = width * height * 4
    if (source.byteLength !== bytes || width < 1 || height < 1 ||
        width > 8192 || height > 8192 || width * height > 16777216) {
      throw new RangeError('无效的 RGBA 图像尺寸')
    }
    this.api = api
    this.width = width
    this.height = height
    const scratch = Math.max(CLUSTER_BYTES, (width + 2) * 24)
    this.base = api.Reserve(BigInt(bytes * 2 + PALETTE_BYTES + scratch))
    if (!this.base) throw new RangeError('无法分配像素工作区')

    // 分配可能触发内存扩容，所有视图都在分配后创建。
    const memory = api.memory.buffer ?? api.memory
    const offset = Number(this.base)
    new Uint8Array(memory, offset, bytes).set(source)
    this.output = new Uint8ClampedArray(memory, offset + bytes, bytes)
    this.palette = new Int32Array(memory, offset + bytes * 2, MAX_COLORS)
    this.extracted = new Map()
  }

  prepare({ palette, count, colors }) {
    if (count < 0 || count === 1 || count > MAX_COLORS) throw new RangeError('无效的颜色数量')
    if (palette !== 0) {
      if (colors.length !== count) throw new RangeError('色板长度不匹配')
      this.palette.set(colors)
      return
    }
    if (!this.extracted.has(count)) {
      if (this.api.ExtractPalette(this.base, this.width, this.height, count)) {
        throw new Error('Lin 自动取色失败')
      }
      this.extracted.set(count, this.palette.slice(0, count))
    }
    this.palette.set(this.extracted.get(count))
  }

  process({ mode, size, strength, brightness, contrast, saturation, opacity, count }) {
    const status = this.api.Process(this.base, this.width, this.height, mode, size, strength,
      brightness, contrast, saturation, opacity, count)
    if (status !== 0) throw new Error('Lin 像素内核返回错误 ' + status)
    return this.output
  }
}

export function compareBytes(a, b) {
  if (a.length !== b.length) throw new RangeError('输出长度不匹配')
  let different = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) different++
  }
  return different
}
