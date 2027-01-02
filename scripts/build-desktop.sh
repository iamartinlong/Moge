#!/usr/bin/env bash
# 构建 MyGo 桌面端（默认 Windows amd64）。
# 需要 Go 1.27.3+（go.mod 指定 toolchain）与 Node.js 22.6+（解析 mygo.config.ts）。
# 用法：bash scripts/build-desktop.sh [platform] [mygo build 额外参数...]
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VER="$(tr -d '\r\n' < "$ROOT/VERSION")"
PLATFORM="${1:-windows/amd64}"
if [ "$#" -gt 0 ]; then
  shift
fi

if [ ! -f "$ROOT/web/dist/index.html" ]; then
  echo "==> 构建前端 (web)，版本 $VER"
  MOGE_VERSION="$VER" pnpm -C "$ROOT/web" build
fi

echo "==> 内嵌前端产物到 server/internal/webapp/dist"
rm -rf "$ROOT/server/internal/webapp/dist"
mkdir -p "$ROOT/server/internal/webapp/dist"
cp -a "$ROOT/web/dist/." "$ROOT/server/internal/webapp/dist/"
touch "$ROOT/server/internal/webapp/dist/.gitkeep"

echo "==> 构建桌面端 ($PLATFORM)，版本 $VER"
cd "$ROOT/desktop"
go tool mygo build -platform "$PLATFORM" -version "$VER" "$@"
