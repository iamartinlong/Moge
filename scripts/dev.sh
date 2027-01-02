#!/usr/bin/env bash
# 开发模式：后台起 Go API（127.0.0.1:8199，数据目录 data/dev），前台跑 Vite。
# Vite 已把 /api 代理到 8199，所以前端代码里只写相对路径。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "$ROOT/data/dev"

VER="$(tr -d '\r\n' < "$ROOT/VERSION")"
cd "$ROOT/server"
go run -ldflags "-s -w -X main.version=$VER" ./cmd/moge -addr 127.0.0.1:8199 -data "$ROOT/data/dev" -open=false &
API=$!
trap 'kill $API 2>/dev/null || true' EXIT

for i in $(seq 1 40); do
  curl -s -m 2 http://127.0.0.1:8199/api/health >/dev/null 2>&1 && break
  sleep 1
done

cd "$ROOT/web"
pnpm dev
