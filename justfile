set windows-shell := ["powershell.exe", "-NoLogo", "-NoProfile", "-Command"]

version := "0.11.1"
sha256 := "914693eadc460f0f035d3743c9e7adce297d5b3c123acd800d2a06ca9cbcd763"
ext := if os() == "windows" { ".exe" } else { "" }
local_lin := "./.lin/bin/lin" + ext
lin := if path_exists(local_lin) == "true" { local_lin } else { "lin" }

default:
    @just --list

# 安装官方 Windows x64 工具链到本项目，不改系统 PATH
[windows]
setup:
    @$ErrorActionPreference = 'Stop'; \
    $pkg = 'lin-{{version}}-windows-x86_64'; \
    $zip = ".lin/tmp/$pkg.zip"; $stage = ".lin/tmp/sdk/$pkg"; \
    New-Item -ItemType Directory -Force -Path .lin/bin,.lin/tmp/sdk | Out-Null; \
    $sha = [System.Security.Cryptography.SHA256]::Create(); \
    $digest = { [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $zip).Path))).Replace('-', '') }; \
    if (!(Test-Path -LiteralPath $zip) -or (& $digest) -ne '{{sha256}}') { \
        $url = "https://github.com/linlang-dev/lin/releases/download/{{version}}/$pkg.zip"; \
        curl.exe -fSL --retry 2 -o $zip $url; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } \
    }; \
    if ((& $digest) -ne '{{sha256}}') { throw 'Lin release SHA-256 mismatch' }; \
    $sha.Dispose(); tar.exe -xf $zip -C .lin/tmp/sdk; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    foreach ($dir in @('core', 'std', 'runtime')) { Copy-Item -LiteralPath "$stage/$dir" -Destination .lin -Recurse -Force }; \
    Copy-Item -LiteralPath "$stage/bin/lin.exe" -Destination .lin/bin/lin.exe -Force; \
    & './.lin/bin/lin.exe' version


[unix]
setup:
    sh scripts/setup.sh

# 界面和两种像素内核由同一个 Lin 编译器生成
build:
    {{lin}} build --target js -o web/build/studio.mjs
    {{lin}} build engine --target js -o web/build/kernel.mjs
    {{lin}} build engine --target wasm32-none -o web/build/kernel.wasm
    {{lin}} run tools/showcase.lin

check:
    {{lin}} fmt --check src engine/src tools tests/repro
    {{lin}} check --deny-warnings
    {{lin}} check engine --deny-warnings
    {{lin}} check tools/serve.lin --deny-warnings
    {{lin}} check tools/showcase.lin --deny-warnings
    {{lin}} check tests/repro/http_length.lin --deny-warnings
    {{lin}} check tools/art --deny-warnings

fmt:
    {{lin}} fmt -w src engine/src tools tests/repro

# 本地预览，无需 Node.js
serve port="4173": build
    {{lin}} run tools/serve.lin -- {{port}}

# 仅验收时使用 Node.js
test: build
    {{lin}} run tests/repro/http_length.lin
    {{lin}} test src/model --no-cache
    {{lin}} test engine --no-cache
    {{lin}} test src/model --target js --no-cache
    {{lin}} test engine --target js --no-cache
    {{lin}} test src/model --target wasm32-wasi --no-cache
    {{lin}} test engine --target wasm32-wasi --no-cache
    node --test tests/parity.test.mjs

verify: check test

# 可选浏览器测试，需要先启动本地服务器并安装 playwright-core
browser url="http://127.0.0.1:4173/":
    node tests/browser.mjs "{{url}}"

art:
    {{lin}} run tools/art
