# 排版组件面板与 Mermaid 预览审计报告

> 日期：2026-12-31
> 范围：`v1.2.1..develop` 期间新增的排版组件面板（P0–P2）与 Mermaid hover 实时预览（`web/src/components/editor/ComponentPanel.tsx`、`ComponentPreview.tsx`、`componentPanelState.ts`、`web/src/lib/mermaidPreviewCache.ts`、`mermaidRuntime.ts` 及相关文档/测试）。
> 结论：**通过，无阻断项**；审计中发现 6 项低风险问题与 1 项文档不一致，均已修复并复测。

## 1. 审计范围与基线

- 基线 Tag：`v1.2.1`（`b4b9a51`）
- 审计提交：`develop` 上 `253d3bb`（组件面板 P0–P2）与 `89a9425`（Mermaid 实时预览）
- 未改动：Go 后端、数据库 schema、REST/MCP 接口、组件注册契约、`llms.txt` 生成逻辑、CSP 配置

## 2. 功能与交互审计

| 检查项 | 结果 | 说明 |
| --- | --- | --- |
| 视图导航 | 通过 | 分类 Tab 与折叠分组重复已消除；`全部 / 收藏 / 最近` 计数正确；搜索跨全部组件并忽略折叠 |
| 收藏 | 通过 | 星标按钮独立于插入按钮，不触发插入；收藏顺序最新在前；未知 key 加载时过滤 |
| 最近使用 | 通过 | 插入时记录、按 key 去重、上限 12、可清空；记录包含 `h1`–`h6` 与 Mermaid 模板 |
| 持久化 | 通过 | localStorage `moge-editor-component-panel-v1` 校验类型/未知 key/重复/损坏 JSON；搜索词不持久化；支持多标签页 `storage` 同步 |
| 空状态 | 通过 | 收藏/最近/无搜索结果文案与当前交互一致 |
| 预览浮层 | 通过 | hover/focus 180ms 延迟；离开/滚动/窗口 resize/插入时关闭；切换卡片重新挂载避免旧内容闪帧 |
| Mermaid 预览 | 通过 | 实时水合 SVG；加载骨架、失败回退源码；400px 宽浮层；主题/主色/字体/字号变化重新渲染 |
| 键盘与可访问性 | 通过 | 按钮均为原生 `button`；星标 `aria-label`/`aria-pressed`/`title`；Tab `aria-pressed`；折叠 `aria-expanded`；加载态 `role="status"` |

## 3. 安全审计

| 检查项 | 结果 | 说明 |
| --- | --- | --- |
| HTML 注入 | 通过 | `ComponentPreview` 的 `dangerouslySetInnerHTML` 仅使用 `renderMarkdown()` 净化后的 HTML 与 Mermaid 严格模式输出；失败回退同样是已净化的 `baseHtml` |
| Mermaid 安全配置 | 通过 | 复用 `securityLevel: 'strict'`、`suppressErrorRendering: true`；未引入外部请求或内联脚本 |
| CSP | 通过 | 未修改 `index.html`/CSP；E2E 确认无外部请求与 CSP/控制台错误 |
| localStorage 数据 | 通过 | 仅保存组件 key/视图/折叠布尔值，不保存敏感数据；读取严格校验并限制长度 |
| 渲染并发 | 通过 | `mermaidRuntime` 全局串行队列避免文章预览/复制导出/hover 预览并发渲染冲突；`AbortSignal` 取消过期任务 |

## 4. 性能审计

| 检查项 | 结果 | 说明 |
| --- | --- | --- |
| 静态组件预览 | 通过 | 仅 hover 延迟后同步渲染单个组件，不渲染全部 49 个 |
| Mermaid 首次渲染 | 可接受 | 实测首次约 0.9s（含动态加载/初始化），期间显示加载骨架；后续命中缓存约 0.32s |
| 缓存 | 通过 | `mermaidPreviewCache` 30 条 LRU，key 含源码 + 主题/主色/字体/字号，避免主题串色 |
| 并发控制 | 通过 | 全局队列串行化 `mermaid.render`，已取消任务在排队时直接跳过 |
| 渲染缓存/防抖 | 通过 | 未触碰既有 `renderer.ts` 200 条组件缓存与 120ms 预览防抖；`test:editor` 回归通过 |
| 包体 | 通过 | 未新增依赖；Mermaid 保持懒加载 chunk |

## 5. 发现与修复

| 编号 | 级别 | 问题 | 处理 |
| --- | --- | --- | --- |
| A-01 | 低 | 收藏空状态文案写「右上角星标」，实际星标在卡片右下角 | 已改为「右下角星标」 |
| A-02 | 低 | 收藏星标使用硬编码 `amber` 颜色，与主题 token 规范不一致 | 已改为 `text-warning` / `hover:bg-warning/10` |
| A-03 | 低 | 星标点击区域 20px，小于规划中 24px 目标 | 已改为 `size-6`（24px），卡片最小高度 52px、副信息 `pr-7` 避免遮挡 |
| A-04 | 低 | 预览在卡片间切换时可能短暂显示上一张卡片的预览内容 | `ComponentPanel` 以 `item.key` 作为 `ComponentPreview` 的 key，切换即重新挂载 |
| A-05 | 低 | 窗口 resize 后浮层位置可能过期 | 增加 `resize` 监听，清空定时器并关闭浮层 |
| A-06 | 低 | Mermaid 加载态缺少读屏提示 | 加载容器增加 `role="status"` 与 `aria-live="polite"` |
| A-07 | 文档 | `editor-component-panel-plan.md` 中仍保留「右上角星标 / amber / pr-5」的旧设计描述 | 已同步为最终实现（右下角、`text-warning`、`size-6`、`pr-7`） |

## 6. 验证记录

- 后端：`go test ./...`、`go vet ./...` 通过
- 前端：`pnpm -C web typecheck`、`lint`（0 errors，31 条既有 warning）、`format:check`、`test:editor`（新增偏好校验/收藏最近/缓存 key 与 LRU 测试）、`build` 通过
- 文档站：`pnpm -C site-docs docs:build` 通过
- E2E：
  - `python scripts/e2e/core_mvp.py` → `CORE E2E PASS`
  - `python scripts/e2e/drawings_mvp.py` → `DRAWINGS E2E PASS`
- 浏览器专项（Playwright，临时脚本）：
  - 面板视图切换、收藏/最近持久化、跨分类搜索、预览浮层、折叠/展开全部通过，无页面错误
  - Mermaid 首次渲染约 0.90s、缓存命中约 0.32s；切换模板与主题重渲染通过

## 7. 残余风险与后续建议

1. **组件面板与 Mermaid 预览的 Playwright 检查尚未纳入仓库 E2E**：当前使用临时脚本验证；建议后续把收藏/最近持久化、跨分类搜索、Mermaid hover 渲染加入 `scripts/e2e/core_mvp.py` 或新增 `scripts/e2e/editor_panel_mvp.py` 并接入 CI。
2. **首次 Mermaid hover 延迟**：首次约 0.9s 属于动态加载与初始化的预期成本；已有骨架与缓存，若后续觉得慢可在空闲时预加载 Mermaid 模块，但会增加未使用图表场景的流量，暂不建议。
3. **全局串行队列**：长文章多图表渲染期间 hover 预览需要排队；当前场景可接受，若后续出现卡顿可按 `AbortSignal` 优先级调度或限制文章预览并发。
4. **本地偏好不跨设备**：收藏/最近保存在浏览器 localStorage，符合本地优先与无新增接口的取舍；如需跨设备同步再迁移到全局设置。
5. **预览浮层不可交互**：`pointer-events-none` 设计用于避免抢占 hover；超长图表会按高度裁剪，不影响点击插入。
