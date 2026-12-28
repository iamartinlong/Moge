.PHONY: dev build api-run test lint clean

# 本机没有 make 时，直接跑等价脚本：bash scripts/build.sh / bash scripts/dev.sh

dev: ## 前后端分离开发（Go API:8080 + Vite）
	@bash scripts/dev.sh

build: ## 前端产物内嵌进单二进制 server/bin/weditor.exe
	@bash scripts/build.sh

api-run: ## 只起后端（数据目录 server/bin/data）
	@cd server && go run ./cmd/weditor

test: ## Go 单元测试 + 接口冒烟
	@cd server && go test ./... && go build -o bin/weditor.exe ./cmd/weditor && bash scripts/smoke.sh

lint: ## 前端 TypeScript 检查
	@pnpm -C web typecheck

clean: ## 清掉构建产物
	@rm -rf web/dist web/dist server/internal/webapp/dist/* server/bin
	@touch server/internal/webapp/dist/.gitkeep
