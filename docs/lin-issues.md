# Lin 问题记录

2026-12-16 使用 [Lin 0.10.0](https://github.com/mogud/lin/releases/tag/0.10.0) 官方发行版验证。Windows x64 的 `lin.exe` SHA-256 为 `cbf0427986ff23673efef59751ae28a10e6d7cd2ac79b4c83af221489d7c3412`。

**确认 1 项标准库问题，已有应用层绕过方案。** 本次未发现 JS 与 `wasm32-none` 后端的输出差异。没有修改 Lin 工程或本地 SDK。

## 1. std.http 的响应序列化会无条件追加 Content-Length

**状态**　0.10.0 可复现，影响开发用的本地 HTTP 预览。线上站点由 GitHub Pages 提供，浏览器的像素处理也不经过此代码。

在 Windows 上执行 `just setup` 后，从项目根目录运行以下独立样例。它只做字符串序列化，不需要联网或启动服务器。

```powershell
./.lin/bin/lin.exe run tests/repro/http_length.lin
```

[最小复现](../tests/repro/http_length.lin) 中的两次调用分别覆盖空正文和 204 响应。

```lin
let head = http.Response.Ok("")
head.headers.Set("Content-Length", "3")
Println(head.Format())
let empty = http.Response.New(204, "No Content", "")
Println(empty.Format())
```

| 场景 | 实际输出 | 期望 |
| --- | --- | --- |
| 对应 GET 内容为 3 字节，尝试用空正文构造 HEAD 响应 | 同时输出 `Content-Length: 3` 和 `Content-Length: 0` | 最多一个长度字段。如保留该字段，应为 3，且不发送正文 |
| 204 No Content | 自动写入 `Content-Length: 0` | 不带此字段 |

[RFC 9110 第 8.6 节](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.6) 规定了 HEAD 和 204 的长度语义。[0.10.0 的 Response.Format](https://github.com/mogud/lin/blob/0.10.0/std/http/http.lin#L51-L69) 先输出所有自定义首部，再按 `body.Len()` 无条件补一个长度。[http.Serve](https://github.com/mogud/lin/blob/0.10.0/std/http/http.lin#L396-L413) 直接发送完整的序列化结果，未按请求方法区分 HEAD 与 GET。

**项目中的绕过方式**　[tools/serve.lin](../tools/serve.lin) 使用 `std.net` 接收连接，交给 `std.http.ParseRequest` 解析。服务端为 GET 和 HEAD 构造相同的完整响应，让标准库只计算一次长度。HEAD 只发送截至空行的响应头。工作台没有使用 204。

**回归验证**　`just browser` 在本地预览地址下会检查 WASM、WebP 与 JSON 三种文件。HEAD 的长度必须等于文件大小，正文为空，GET 返回的每个字节必须和磁盘一致。升级 Lin 后可重跑独立样例，再判断是否能恢复使用 `http.Serve`。

## 排查中排除的项目接入问题

最初将 `@Extern("__wasm_alloc")` 无条件编进 Windows 原生测试程序，程序启动时退出 `0xC0000139`。这个符号来自 Web 目标的运行时。把分配入口限制到 `BuildTarget.ARCH == .Js || BuildTarget.ARCH == .Wasm32` 后，Windows 原生、JS 和 WASI 下的四个内核测试全部通过。参见 [engine/src/main.lin](../engine/src/main.lin)。

`lin test --target wasm32-none` 在 Windows 主机上不能直接启动。自动化测试用 `wasm32-wasi` 跑 Lin 测试框架，另外用 Node.js 和真实浏览器实例化网页实际发布的 `wasm32-none` 模块，两种验证分开执行。
