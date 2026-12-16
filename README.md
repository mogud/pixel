# Pixel Studio · Lin 像素工作室

[打开在线工作台](https://mogud.github.io/pixel/) · [查看像素内核](engine/src/) · [Lin 问题记录](docs/lin-issues.md)

把一张照片变成像素画、掌机风格的抖动图或 ASCII 字符画，直接在浏览器里导出 PNG。编辑器由 [Lin 0.10.0](https://github.com/mogud/lin/releases/tag/0.10.0) 编译为 JavaScript，同一份图像内核可以在 WebAssembly 和 JavaScript 之间切换。

[![Pixel Studio 工作台，日落海岸、六种效果和自动提取的十六色调色板](docs/studio.png)](https://mogud.github.io/pixel/)

## 试一次双引擎对比

1. 打开网页，选一张示例或拖入本机图片。试试「像素化」，把颜色数量从 16 改成 8，点色块可手动改色。
2. 点击「对比」并拖动分隔线，或按住空格查看原图。滚轮或双指缩放，放大后可拖动画布。
3. 在右上角把 WebAssembly 换成 JavaScript。参数、图片和历史保持不变。点「性能对比」查看两种内核的实际用时、吞吐量、文件大小和输出差异。
4. 点击左上角的 **Lin** 标记查看当前滤镜的实现和编译命令。手机上打开引擎菜单，选择「查看 Lin 源码」。
5. 点击「导出 PNG」保存效果图。即使正在查看原图或局部放大，导出也会使用完整的处理结果。

[原图对比截图](docs/compare.png) · [性能面板截图](docs/benchmark.png) · [源码面板截图](docs/source.png) · [手机界面截图](docs/mobile.png)

## 哪些代码用 Lin 写

| 源码 | 目标 | 职责 |
| --- | --- | --- |
| [src/main.lin](src/main.lin) 和 [src/model/](src/model/) | `js` → `studio.mjs` | 参数约束、色板、40 步撤销重做、对比分隔线、缩放与平移 |
| [engine/src/](engine/src/) | `wasm32-none` → `kernel.wasm` 和 `js` → `kernel.mjs` | RGBA 读写、自动取色、六种滤镜、颜色调整和透明度混合 |
| [tools/art/src/](tools/art/src/) | 原生可执行文件 | 程序绘制日落海岸、星际旅人、山间缆车、霓虹夜城四幅原图 |
| [tools/showcase.lin](tools/showcase.lin) | 原生构建工具 | 从参与编译的 Lin 文件提取函数、路径和行号，生成网页源码面板 |
| [tools/serve.lin](tools/serve.lin) | 原生本地服务 | 仅在回环地址提供静态文件 |

[web/](web/) 是浏览器宿主。HTML 和 CSS 负责界面布局，手写 JavaScript 连接 DOM、Canvas、Web Worker、文件、剪贴板、计时和 IndexedDB。浏览器事件调用 Lin 的 `@Export` 函数，Lin 通过 `@Extern("pixelChanged")` 通知宿主需要更新的部分。WebAssembly 不依赖 WASI 或外部导入。浏览器无法加载 WASM 时，工作台会使用 Lin 生成的 JS 内核。

### 图像处理

- **像素化**按 Alpha 权重求色块平均色，用 4 × 4 Bayer 矩阵完成有序抖动。
- **误差扩散**按蛇形顺序扫描，使用 Floyd–Steinberg 权重把量化误差传给相邻色块。
- **ASCII 字符**将亮度映射到 5 × 7 点阵字符。**半调网点**用网点面积表现明暗。
- **CRT 屏幕**模拟 RGB 荧光条纹和扫描线。**渐变映射**按亮度查找色板。
- **自动取色**最多采样 4,096 个位置，通过最远点播种和五轮 K-means 生成 2 到 32 个色槽。另有六套固定色板和手动配色。滤镜保留各像素的原始 Alpha。

[两个内核的调用协议](web/ui/kernel.mjs)相同。每张图片的 Worker 预分配连续内存，依次存输入 RGBA8、输出 RGBA8、32 个 RGB 色值以及取色和误差扩散共用的临时区。JS 和 WASM 都按同一套整数规则计算。快速输入时只保留最新的待处理参数，一次拖动只提交一次历史。

### 如何看性能数据

底栏显示最近一帧在工作尺寸下的耗时，首次自动取色计入其中。性能面板另开 Worker，使用当前参数和同一张等比例测试图，长边最多 512 px。每个内核先取色并预热一次，再交替执行 5 轮 `Process`，取各自的中位数。计时不包括网络、编译、取色、拷贝和绘制。面板同时比较色板与输出的每个 RGBA 字节。体积只计算内核文件的未压缩字节数，不含编辑器和网页资源。

## 本地运行

需要 [just](https://github.com/casey/just)。`just setup` 会下载并校验 Lin 0.10.0，安装到项目内的 `.lin/`，不修改系统 PATH。支持 Windows x64、Linux x64 / ARM64 和 macOS ARM64。已有合适版本的 `lin` 时可以跳过 setup。

```sh
git clone https://github.com/mogud/pixel.git
cd pixel
just setup
just serve
```

浏览器打开 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。可用 `just serve 8080` 改端口。使用 HTTP 访问，以便浏览器加载 ES 模块和 Worker。

### 构建与验证

```sh
just build
just verify
```

`just build` 只需要 Lin 和 just。项目没有前端打包器，构建后的 `web/` 可以直接作为静态站点部署。主要的编译命令如下。

```sh
lin build --target js -o web/build/studio.mjs
lin build engine --target js -o web/build/kernel.mjs
lin build engine --target wasm32-none -o web/build/kernel.wasm
lin run tools/showcase.lin
```

`just verify` 另需 Node.js，CI 使用 Node.js 24。它运行格式检查、严格检查、原生 / JS / WASI 三个目标下的 Lin 测试，并用 [Node 测试](tests/parity.test.mjs)直接加载发布用的 `wasm32-none` 与 JS 模块，核对透明像素、边界尺寸、随机参数、内存复用和源码行号。

如需运行[浏览器验收](tests/browser.mjs)，在另一个终端保持 `just serve` 运行。安装仅供测试使用的 Playwright Core，使用本机 Chrome 或 Edge。可用 `CHROME` 环境变量指定浏览器路径。

```sh
npm install --prefix .lin/qa --ignore-scripts --no-audit --no-fund playwright-core@1.66.0
just browser
```

[GitHub Actions](.github/workflows/pages.yml) 在 Linux 上执行构建、跨目标检查和无头 Chrome 验收。主分支验证通过后只发布 `web/`。

### 重绘示例

`just art` 用原生 Lin 在 `.lin/tmp/` 中生成四张 1440 × 960 的 PPM。仓库已附带 WebP 版本，日常构建无需重新生成。若要更新素材，可用 FFmpeg 转换，例如 `ffmpeg -i .lin/tmp/coast.ppm -quality 95 web/assets/coast.webp`。

## 文件与本地数据

支持浏览器可解码的 PNG、JPEG、WebP、GIF、AVIF、BMP，动态图只取静态帧。单个文件上限 64 MiB。长边超过 4096 px 或面积超过 800 万像素时，会等比缩小并提示实际导出尺寸。

用户图片在浏览器内处理。自动保存默认开启，当前图片与参数存入浏览器的 IndexedDB，打开另一张图片会覆盖上一份草稿。可从引擎菜单进入「本地草稿」，关闭自动保存并清除已保存的数据。清除浏览器数据也会移除草稿，重要结果请导出 PNG。
