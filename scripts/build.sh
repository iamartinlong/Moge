#!/usr/bin/env bash
# 一键构建：前端产物内嵌进 Go 单二进制。
# 用法：bash scripts/build.sh [版本标记]
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VER="${1:-$(date +%Y%m%d%H%M)}"

echo "==> 1/3 构建前端 (web)"
pnpm -C "$ROOT/web" install --prefer-offline
pnpm -C "$ROOT/web" build

echo "==> 2/3 内嵌前端产物"
rm -rf "$ROOT/server/internal/webapp/dist"
mkdir -p "$ROOT/server/internal/webapp/dist"
cp -a "$ROOT/web/dist/." "$ROOT/server/internal/webapp/dist/"

echo "==> 3/3 构建单二进制 (server)"
cd "$ROOT/server"
CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X main.version=$VER" -o bin/weditor.exe ./cmd/weditor

echo "完成：server/bin/weditor.exe（版本 $VER），双击运行后打开 http://127.0.0.1:8199"
