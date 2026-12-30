# 版本号与发布规范

墨格 MOGE 采用 **SemVer**（`MAJOR.MINOR.PATCH`）管理版本，版本号只有一个唯一来源：仓库根目录的 [`VERSION`](../VERSION) 文件。

## 1. 版本号来源与展示

| 位置 | 来源 | 说明 |
| --- | --- | --- |
| `VERSION` | 人工维护 | 唯一版本源；内容不带 `v` 前缀，例如 `1.0.1` |
| `web/package.json` | 与 `VERSION` 同步 | 前端包元数据；发布工作流会校验一致 |
| `site-docs/package.json` | 与 `VERSION` 同步 | 文档站包元数据；发布工作流会校验一致 |
| 界面左上角版本号 | `web/vite.config.ts` 读取 `VERSION`（或 `MOGE_VERSION`）注入 `__APP_VERSION__` | 显示为 `公众号工作区 vX.Y.Z` 小字号文本，不在组件中硬编码 |
| `GET /api/health` / 系统状态 | 构建时 `-ldflags "-X main.version=X.Y.Z"` 注入 | 后端实际运行版本；`scripts/dev.sh` 也会读取 `VERSION` |
| GitHub Release Tag | `vX.Y.Z` | 必须与 `VERSION` 完全一致，否则 Release 工作流失败 |

展示规则：

- 界面统一显示 `v` + `VERSION`，例如 `v1.0.1`
- 修改前端/后端版本显示时必须继续读取上述来源，不要硬编码版本号
- 升级到新版本后，左上角版本号、`/api/health.version` 与设置页系统信息应保持一致

## 2. 版本号递增规则

- **MAJOR**（`X.0.0`）：不兼容的数据结构、接口或使用方式变更
- **MINOR**（`1.X.0`）：向后兼容的新功能、新增页面/接口/工具
- **PATCH**（`1.0.X`）：向后兼容的 Bug 修复、文档/样式/构建修正

每次**对外发布新版本**都必须递增版本号，即使只是一个小修复；不要复用已发布的版本号或覆盖已推送的 Tag。

## 3. 发布步骤

分支模型（`main` / `develop` / 短生命周期分支）见 [AGENTS.md](../AGENTS.md) 第 9.1 节：日常开发在 `develop` 及其特性分支完成，`main` 只接收发布合并，Tag 只打在 `main` 上。

以下以发布 `1.0.2` 为例：

```bash
# 1. 在 develop 上确保工作区干净且测试通过
git switch develop
git status
cd server && go test ./... && go vet ./...
cd ..
pnpm -C web typecheck && pnpm -C web build

# 2. 同步版本号（唯一版本源 + 两个包元数据）
echo "1.0.2" > VERSION
# 修改 web/package.json 和 site-docs/package.json 的 "version" 为 1.0.2

# 3. 更新受版本号影响的文档（如 docs/handover.md 当前发布版本）
#    以及本次改动的 README / docs / site-docs

# 4. 在 develop 提交版本号变更
git add VERSION web/package.json site-docs/package.json docs README.md site-docs
git commit -m "chore(release): v1.0.2"
git push origin develop

# 5. 合并到 main 并推送
git switch main
git pull --ff-only origin main
git merge --no-ff develop -m "chore(release): 合并 develop 发布 v1.0.2"
git push origin main

# 6. 在 main 打 Tag 并推送（Tag 必须与 VERSION 一致）
git tag -a v1.0.2 -m "墨格 MOGE v1.0.2"
git push origin v1.0.2
```

> 合并到 `main` 前确保 `develop` 与 `main` 测试均通过；发布后如 `develop` 落后于 `main`（例如 hotfix 合并回 main），需将 `main` 同步回 `develop`。

推送 Tag 后，[`.github/workflows/release.yml`](../.github/workflows/release.yml) 会自动执行：

1. 校验 `VERSION` = `web/package.json` 的 `version` = `site-docs/package.json` 的 `version` = Tag 版本号（`v` 后部分）
2. 注入 `MOGE_VERSION` 构建前端（写入界面版本号）
3. 将前端产物内嵌进 Go 二进制
4. 注入 `-X main.version=X.Y.Z` 构建 Windows / Linux 单二进制
5. 生成 `SHA256SUMS.txt` 并发布 GitHub Release（`moge-windows-amd64.exe`、`moge-linux-amd64`）

> 注意：`workflow_dispatch` 手动触发 Release 工作流会按 `VERSION` 构建并上传工件，但只有推送 `v*` Tag 才会创建 GitHub Release。

## 4. 本地开发与手动构建

- `scripts/dev.sh`（或 `make dev`）会自动读取 `VERSION` 并传给 Go 的 `main.version`，保证开发时 `/api/health` 与界面版本一致
- `scripts/build.sh` 默认读取 `VERSION`；如需临时调试覆盖版本，可传入参数 `bash scripts/build.sh 1.0.2-debug`，但**发布构建必须使用 `VERSION` 的值**
- Vite 在启动时读取 `VERSION`；修改 `VERSION` 后重启 Vite 开发服务器或重新构建，界面左上角版本号才会更新
- 单二进制发布前必须重新构建并内嵌 `server/internal/webapp/dist`，否则界面仍显示旧前端资源

## 5. 发布前检查清单

- [ ] `VERSION` 已递增，且与 `web/package.json`、`site-docs/package.json` 一致
- [ ] 后端 `go test ./...`、`go vet ./...` 通过
- [ ] 前端 `pnpm -C web typecheck`、`pnpm -C web build` 通过
- [ ] 更新 `docs/`、`README.md`、`site-docs/` 中受影响的行为与版本说明
- [ ] 手工/自动化验证：登录、公众号切换、文章保存、图片库、备份导入、MCP 令牌、编辑器复制到公众号
- [ ] 确认左上角显示 `vX.Y.Z`，且 `/api/health` 返回的 `version` 为 `X.Y.Z`
- [ ] Tag 格式为 `vX.Y.Z`，且与 `VERSION` 一致
