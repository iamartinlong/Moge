# 工作日志与待办

> 记录近期已完成事项、验证结果和后续待办；更完整的交接信息见 [handover.md](./handover.md)，历史审计遗留项见 [audit-report.md](./audit-report.md)。

## 2027-01-02

### 已完成

- **MyGo 桌面端与启动体验专项审计**
  - 输出 `docs/audit-2026-01-02-desktop-shell.md`：未发现阻断/高危问题，修复 5 项中低风险项
  - 修复：`scripts/build-desktop.sh` 始终重新构建前端避免旧产物；`desktop.log` 超过 2MB 启动时轮转；`desktopapp.Start` 纵深拒绝 `AllowPublic` 并补单测；`mygo.config.ts` 补充 MIT license；统一 Windows 桌面数据目录文档为 `%AppData%\墨格 MOGE\data`
  - 验证：Go 全量测试/vet、desktop vet、桌面 `MOGE.exe` CDP 冒烟、`core_mvp.py`、`drawings_mvp.py`、`site-docs` 构建与 `release.yml` YAML 校验通过
- **MyGo 桌面端 MVP（Windows）**
  - 新增 `server/desktopapp`（`LoadOptions`/`Start`/`Stop`，复用 `account`/`auth`/`httpapi`，同步监听；桌面端拒绝 `-allow-public`）与单测
  - 新增 `desktop/` MyGo 工程：`mygo.config.ts` 读取根目录 `VERSION`、图标 `resources/icon.png`、单实例锁、固定回环端口、窗口位置记忆 `StateKey`、原生启动错误弹窗、日志 `%AppData%\墨格 MOGE\logs\desktop.log`、退出优雅清理
  - 新增 `scripts/build-desktop.sh`；`go tool mygo build -platform windows/amd64` 已产出 `MOGE.exe` 与 `moge-setup-1.3.0-amd64.exe`；`server/go.mod` 升至 Go 1.27.3 以匹配 MyGo `v1.0.0-beta.20`
  - `.github/workflows/release.yml` 增加桌面端构建/收集/校验和/上传（保留现有 CLI 单二进制）；更新 `.gitignore`、README、AGENTS、架构/开发文档及文档站部署说明
  - 验证：Go 单测/vet、构建 Windows 桌面可执行与 NSIS 安装包通过；Windows 11 + WebView2 实测加载登录页、`/api/health` 正常、无 CSP 错误；复制到公众号/上传下载/Excalidraw/静默安装待人工专项验证
- **MyGo 桌面壳接入研究与规划**
  - 输出 `docs/desktop-shell-mygo-research.md`：评估 [MyGo](https://github.com/egoist/mygo)（MIT，`v1.0.0-beta.20`，Go 1.27.3+，系统 WebView，无 cgo）作为墨格桌面壳
  - 对比「MyGo 壳 + 进程内墨格 HTTP 服务（固定 127.0.0.1:8199）」「自定义协议承载前端」「子进程启动器」三种方案，推荐方案 A 并保留现有 CLI 单二进制发布
  - 梳理数据目录（MyGo `PathUserData/data` vs CLI `exeDir/data`）、origin/Cookie/localStorage 持久化、单实例锁、端口冲突、CSP 与 MyGo runtime、富文本剪贴板、上传/下载/备份、Excalidraw 性能等风险与分阶段原型验证清单
- **启动体验优化：自动打开浏览器与失败提示**
  - `Config` 新增 `OpenBrowser` 与 `-open` 参数：Windows 双击启动默认自动打开默认浏览器，桌面 Linux/macOS 交互启动同样支持；服务、CI 与脚本默认关闭；显式 `-open=true/false` 可覆盖，非回环监听未显式指定时默认关闭
  - 监听端口改为同步 `net.Listen`，绑定成功后才尝试打开浏览器；`URL()` 对 `0.0.0.0`/`::` 回退 `127.0.0.1`
  - Windows 双击启动失败时通过 `internal/console` 弹出原生错误消息框，避免控制台一闪而过；命令行启动仍只输出 stderr
  - `scripts/dev.sh`、`scripts/e2e/*.py`、CI smoke 与 NSSM 文档显式使用 `-open=false`
  - 同步 `docs/development.md`、`docs/architecture.md`、`docs/handover.md`、`site-docs/guide/deploy.md`、`site-docs/guide/getting-started.md`；`go test ./...`、`go vet ./...` 覆盖 `-open` 与 `URL()` 单测
- **v1.3.0 发版**
  - 同步 `VERSION`、`web/package.json`、`site-docs/package.json` 为 `1.3.0`
  - 版本内容：方案 C「刊物便当」视觉体系与编辑器/文章/模板/绘图页布局对齐、文章库批量选中/移动分组/批量删除、模板市场、概览骨架屏；新增布局组件分类与 26 个信息/布局/日历/滚动卡片组件（50 → 76）；排版组件面板收藏/最近/搜索/预览与 Mermaid hover 实时预览；竞品借鉴 P0–P2（发布前检查、作者介绍、精选风格、图片画廊、富文本粘贴、命令面板、手动复制兜底、背景纹理）；文章标题复制与分组；文档站与设计稿同步
  - 验证：`go test ./...`、`go vet ./...`、`pnpm -C web typecheck/lint/format:check/test:editor/llms:check/build`、`pnpm -C site-docs docs:build`、`core_mvp.py` 与 `drawings_mvp.py` 通过
  - 发布流程：`develop` 合并到 `main` 并推送 Tag `v1.3.0`，由 GitHub Release 工作流构建 Windows/Linux 单二进制与校验和
- **方案 C 视觉体系与页面设计稿落地**
  - 新增 `web/src/theme-editorial.css` 并接入 `index.css`，按「刊物便当」方案重做 AppShell、登录页、概览与基础 UI 视觉；编辑器预览改为 PC / 手机设备框版式
  - 对齐编辑器、文章库、模板与绘图页布局；新增 `docs/design/` 视觉设计稿与分析脚本
  - 文章库新增复选框批量选中、全选本页、顶部选中浮动条、批量移动分组与批量移入回收站（确认弹窗）
  - 「文章模板」页面更名「模板市场」；概览页 KPI、趋势图、快捷入口与最近文章增加骨架屏占位
- **新增滚动内容卡片 `ScrollCard01`**
  - 支持标题/副标题/eyebrow、固定高度滚动正文（Markdown，80–480px）、footer 标签`tags`与说明`footer`，不渲染无功能按钮
  - 组件总数 75 → 76；`llms.txt` 自动生成；测试覆盖渲染、Markdown、标签/footer、无 `<button>` 与高度上限
- **日历节气/节日/法定假日标记实施**
  - 新增离线生成脚本 `web/scripts/generate-calendar-data.mjs` 与 `settings/calendarData.ts`（节气 2024–2035、节日 2024–2035、法定节假日休/班 2024–2027；devDependency `lunar-javascript@1.8.3` MIT）
  - `Calendar01` 支持 `show_terms`、`show_festivals`、`show_holidays`、`mark`（日期/范围）、`legend`；标签优先级为自定义 mark > 节日 > 节气，休/班以徽标展示
  - `test:editor` 覆盖标记测试；文档/文档站/研究记录同步
- **日历节气/假日标记研究**
  - 输出 `docs/editor-calendar-marks-research.md`：对比运行时库/离线静态数据表/公式方案，建议 P0 自定义标记、P1 节气与农历节日静态表、P2 法定节假日休/班（按年维护）；给出语法、优先级、东八区/布局兼容与测试要点（未实施）
- **新增日历组件 `Calendar01`**
  - 纯静态月历生成（UTC 日期计算，无外部库）：支持 `month: YYYY-MM`、`week_start: sunday/monday`、`locale: zh/en`、`highlight`/`range` 日期高亮、`show_adjacent`、`title`、`note`
  - 固定 42 格（6 行）月视图，显示相邻月日期并可关闭；组件内日期居中圆点、主题主色高亮
  - 组件总数 74 → 75；`llms.txt` 自动生成；测试覆盖闰年 2 月、周起始、英文月份、隐藏相邻月与非法月份
  - 修复：自定义 `mark` 优先于自动节日/节气标签显示（如 2027-01-15 腊八节同日自定义标记不再被遮挡），`highlight/range` 与休/班徽标保持独立
- **新增数据卡片组件 `MetricCards01`**
  - 参考数据卡片布局新增：顶部指标名 + 趋势胶囊（↗/↘）、大数值、状态说明与补充说明；`columns` 支持 1/2 列并限制一行最多 2 个
  - 组件总数 73 → 74；`llms.txt` 自动生成；文档、文档站与组件计数同步
- **新增内容互动布局组件**
  - 新增 `Steps02` 操作步骤卡片、`Chat01` 对话记录、`Profile01` 作者名片、`Cta01` 关注引导、`Alert01` 提示条（default/info/success/warning/error），归入「布局」分类
  - 组件总数 68 → 73；`llms.txt` 自动生成；文档与组件计数同步
- **新增落地页信息布局组件**
  - 新增 `Verdict01` 最终判断、`People01` 核心角色、`Cases01` 案例精选、`Pricing01` 方案组合、`Faq01` 常见问题，归入「布局」分类
  - 支持 eyebrow/title/body、姓名/职责/说明/accent、指标胶囊、价格方案、FAQ 列表；`llms.txt` 自动生成；组件总数 63 → 68
- **新增信息布局组件（参考截图）**
  - 新增 `Cards01` 模块卡片、`Metrics01` 关键指标、`Thesis01` 观点信息卡、`Audience01` 适合人群，归入「布局」分类
  - 支持标题/2–3 列卡片网格、标签/标题/说明/强调（accent）字段；`llms.txt` 自动生成 Layout 分节；组件总数 59 → 63
  - 文档与组件计数同步；`test:editor` 覆盖全部组件示例渲染
- **编辑器布局组件 P0–P2 实施**
  - 新增独立「布局」面板大类（`PackagesCategoryEnum.LAYOUT`）与 9 个布局组件：Spacer01、Divider01、Columns01、ImageText01、LayoutBox01、Callout01、Steps01、Compare01、StatGrid01
  - 新增「插入 → 图文混排」弹窗（`ImageTextInsertDialog`），从当前公众号图片库选图并填写标题/正文/位置/宽度
  - `llms.txt` 自动生成增加 Layout 分节；组件总数 50 → 59；`test:editor` 校验通过；文档/组件计数同步
  - 待真机验证：Spacer 高度、Columns/Compare/ImageText 手机端宽度与换行、Callout/Steps 样式
- **编辑器布局组件研究与规划**
  - 输出 `docs/editor-layout-components-research.md`：盘点现有组件缺口，提出独立「布局」面板大类与 P0（Spacer01、Divider01、Columns01、ImageText01）/ P1（LayoutBox01、Callout01、Steps01、Compare01）/ P2（StatGrid01、Align01）组件规格、语法、公众号兼容约束与真机验证清单（未实施）
- **竞品借鉴 P0–P2 落地**
  - P0：发布前检查（`lib/preflight.ts` + `PreflightDialog`：图片地址审计/宽表格/外链/背景图，支持复制外链地址清单与继续复制/导出）；文末作者介绍（`utils/markdown/authorIntro.ts`，StylePanel 页面页开关与文本，随 style 保存并进入预览/复制/导出）；精选风格预设（`stylePresets.ts`，StylePanel 一键应用 6 套原创风格组合）
  - P1：图片画廊围栏组件 `Gallery01`（左右滑动/竖排，插入弹窗从图片库多选）与 `llms.txt`/测试计数更新为 50；富文本粘贴转 Markdown（`lib/pasteMarkdown.ts`，MarkdownEditor paste 事件，保留纯 Markdown 粘贴）；复制失败手动复制弹窗（`ManualCopyDialog`）；快捷命令面板（`CommandPalette`，`Ctrl/⌘+Shift+P`）
  - P2：背景纹理预设（`lib/backgroundPatterns.ts`，网格/点阵/横线/纸纹/暖色/雾蓝渐变，StylePanel 页面页）；文档同步 README/architecture/frontend/editor-design/handover/site-docs 组件计数 49→50 与新功能说明
  - 测试：`test:editor` 新增 preflight 与富文本粘贴测试；`pnpm -C web typecheck/lint/format:check/test:editor/build` 通过；Playwright 验证发布前检查、快捷命令、精选风格、作者介绍、图片画廊插入
  - 真机验证：用户确认图片画廊「左右滑动」在微信公众号推文中可正常左右滑动
- **竞品研究：泽安文译（zean-wenyi）**
  - 输出 `docs/zean-wenyi-research.md`：梳理 16 套主题/18 种标题样式、多图排布、发布前检查、富文本粘贴、复制兜底、命令面板、源码映射与 AI 排版 Skill；对比墨格现状并给出 P0–P2 借鉴建议（发布前检查、作者签名、精选主题/标题预设、多图画廊、富文本粘贴、剪贴板兜底等）
  - 明确许可证边界：泽安为 AGPL-3.0，墨格为 MIT，不复制其源码/样式/文案，仅按产品思路独立实现
- **文章库：标题复制与文章分组**
  - 文章库标题右侧增加复制图标（`copyText`，成功/失败 toast）；新增「分组」列，点击分组徽标打开设置文章分组弹窗
  - 文章分组后端：`doc.Article`/`store.Meta` 增加 `group`，`articles` 表增加 `group_name` 及迁移、`article_groups` 表；支持分组列表/新建/重命名/删除与单篇移动；重命名/删除同步改写文章（含回收站文章）front matter；`Reindex()` 从 front matter 自动注册分组；分组名 1-24 字且禁止保留名 `all`/`__ungrouped__`
  - API：`GET/POST/PUT/DELETE /api/article-groups`、`PUT /api/articles/{id}/group`、`GET /api/articles?group=...`；备份通过文章 front matter 保留分组归属
  - 前端文章库：状态标签 + 分组筛选 Select + 管理分组弹窗 + 移动分组弹窗；新增 `components/articles/ArticleGroupDialogs.tsx`
  - 测试：Go store/httpapi 新增分组 CRUD/筛选/重命名/删除/Reindex 测试；Playwright 验证复制标题、新建/重命名/删除分组、按分组筛选、移动分组与编辑器保存保留分组；文档同步 `api.md`、`data-model.md`、`frontend.md`、`site-docs/guide/articles.md`
- **排版组件面板与 Mermaid 预览专项审计**
  - 输出 `docs/audit-2026-12-31-editor-panel.md`：功能/安全/性能/可访问性审计与验证记录
  - 修复：收藏空状态文案方向、星标改用 `text-warning` token 且点击区域扩大到 24px、预览切换 key 重新挂载避免闪帧、窗口 resize 关闭浮层、加载态增加 `role="status"`、同步规划文档旧描述
  - 验证通过：`go test ./...`/`go vet ./...`、前端 typecheck/lint/format:check/test:editor/build、`site-docs docs:build`、`core_mvp.py`、`drawings_mvp.py` 与面板/Mermaid 专项 Playwright 检查
- **Mermaid 组件 hover 预览实时渲染**
  - `ComponentPreview.tsx` 对 Mermaid 占位节点调用 `hydrateComponents` 实时渲染 SVG，增加加载骨架与失败回退源码，Mermaid 浮层宽度 400px
  - 新增 `lib/mermaidPreviewCache.ts`：按源码 + 主题/主色/字体/字号做 30 条 LRU 缓存；`lib/mermaidRuntime.ts` 增加全局串行渲染队列，避免文章预览/复制导出/hover 预览并发渲染冲突
  - `test-editor-components.mjs` 增加缓存 key 与 LRU 淘汰测试；Playwright 验证首次渲染约 860ms、缓存命中约 322ms、切换模板与主题重渲染正常
- **排版组件面板 P0–P2 功能扩展**
  - `ComponentPanel`：标题栏移除副标题；视图 Tab 改为「全部 / 收藏 / 最近」并显示计数；全部视图保留分类折叠并增加收起/展开全部；搜索跨全部组件、自动展开命中分组、关键词高亮与清除按钮；收藏星标、最近使用（上限 12、清空）与空状态
  - 新增 `componentPanelState.ts`（localStorage 偏好校验/去重/截断/未知 key 过滤与收藏/最近/折叠纯函数）和 `ComponentPreview.tsx`（hover/focus 延迟按需示例预览，复用当前主题样式，Mermaid 显示占位提示）
  - `test-editor-components.mjs` 增加偏好校验与收藏/最近/折叠测试；Playwright 验证视图切换、收藏/最近持久化、搜索与预览浮层；`typecheck`/`lint`/`format:check`/`test:editor`/`build` 通过
  - 同步文档：`docs/editor-component-panel-plan.md`（标记 P0–P2 完成）、`docs/frontend.md`、`docs/editor-design.md`、`site-docs/guide/templates.md`
- **排版组件面板扩展研究规划**
  - 新增 `docs/editor-component-panel-plan.md`：分析 Tab 与分类折叠重叠、状态不持久、卡片辨识度等问题，提出「全部/收藏/最近」智能视图 + 分类折叠、收藏/最近使用、localStorage 偏好与 P0–P3 分阶段方案（未实施）
- **新增编辑器组件开发指南**
  - 新增 `docs/editor-component-guide.md`：梳理围栏组件/Snippet 定义、同分类与新分类登记、测试组件总数、`llms.txt` 生成与校验、异步组件水合、样式/安全约定、文档同步与排查
  - 在 `docs/README.md`、`docs/development.md` 与 `docs/editor-component-extension-plan.md` 中添加入口
- **文档站同步更新**
  - 快速上手/公众号/排版工作台/备份/FAQ 补充绘图入口、公众号隔离范围、插入绘图、备份包含活动绘图且不含绘图回收站/历史版本/缩略图
  - 部署文档补充反代需 `-allow-public` 的说明与 IIS（URL Rewrite + ARR）反向代理 `web.config` 示例
  - 部署文档 Windows 章节补充 NSSM 注册 Windows 服务的完整命令（参数、日志轮转、崩溃重启、启停/卸载与升级流程）
  - 首页 MCP 特性描述补充图片库配图能力；README 目录树补充 `drawings.md`
  - 验证：`pnpm -C site-docs docs:build` 通过
- **v1.2.1 发版**
  - 同步 `VERSION`、`web/package.json`、`site-docs/package.json` 为 `1.2.1`
  - 版本内容：上线前最终审计修复（MCP 令牌列表补齐 image scopes、上传元数据删除错误处理）、ESLint/Prettier 与核心/绘图 E2E 接入 CI、图片库组件拆分、编辑器组件渲染缓存与预览防抖、文档口径统一
  - 发布流程：`develop` 合并到 `main` 并推送 Tag `v1.2.1`，由 GitHub Release 工作流构建 Windows/Linux 单二进制与校验和
- **最终上线审计（2026-12-31）**
  - 输出 `docs/final-audit-2026-12-31.md`：完成功能、安全、性能三维审计与部署检查清单
  - 修复 `GET /api/mcp-tokens` 返回 `scopes` 缺少 `image:read`/`image:write`（补 Go 测试）；`DELETE /api/uploads/{name}` 不再忽略元数据删除错误
  - 统一 MCP 请求体上限文档为 20MB、补齐 scope 文档、更新安全残余风险表
  - 验证通过：Go 测试/vet、前端 typecheck/lint/format:check/test:editor/llms:check/build、文档站构建、`core_mvp.py`（CORE E2E PASS）与 `drawings_mvp.py`（DRAWINGS E2E PASS）
- **编辑器组件 M3：渲染缓存与预览防抖**
  - `renderer.ts` 增加组件渲染结果 LRU 缓存（200 条）：key 为组件 key + 围栏文本 + 样式签名（含影响组件内 `parseMarkdown` 的 `legend`）；引用/脚注模式跳过缓存，避免脚注副作用丢失
  - `stores/editor.ts` 输入触发的预览刷新改为 120ms 防抖；复制/导出/样式切换等显式 `refreshPreview()` 立即刷新并取消 pending 定时器
  - `test-editor-components.mjs` 新增缓存命中、样式/文本变更失效、引用模式绕过缓存测试
  - 验证：`pnpm -C web typecheck`、`lint`、`format:check`、`test:editor`、`build` 通过，`python scripts/e2e/core_mvp.py` → `CORE E2E PASS`
- **重构：拆分图片库大组件 `ImageLibraryModal.tsx`**
  - `ImageLibraryModal.tsx` 由 1232 行收敛为薄封装（仅保留编辑器插入弹窗外壳与导出兼容）
  - 新增 `components/editor/image-library/`：`useImageLibrary` hook 管理加载/分组/搜索/选择/上传/重命名/移动/删除与分组 CRUD；独立组件 `ImageLibraryManager`、`ImageCard`、`ImageUploadCard`、`ImageSearchControl`、`ImageSelectionBar`、`ImagePreviewDialog`、`ImageEditDialog`、`MoveGroupDialog`、`NewGroupDialog`、`ManageGroupsDialog`、`ImageDeleteConfirmDialog`、`GroupSelect` 与常量
  - 保持原有 DOM 文案/aria-label/交互语义不变；同步更新 `docs/frontend.md`
  - 验证：`pnpm -C web typecheck`、`lint`、`format:check`、`test:editor`、`build` 通过，`python scripts/e2e/core_mvp.py` → `CORE E2E PASS`（覆盖图片库上传/分组/搜索/重命名/预览/批量移动删除）
- **工程化：非绘图核心 E2E 入仓并接入 CI**
  - 新增 `scripts/e2e/core_mvp.py`：覆盖首次初始化/改密/登录、公众号新建/切换/编辑/删除归档与隔离、文章自动保存/XSS 净化/Mermaid/回收站、图片库上传/分组/搜索/重命名/预览/批量移动删除、备份导入默认保留/勾选恢复全局配置、MCP 令牌创建与 `list_accounts`/`create_article` 调用、账号隔离与无 CSP/外部请求检查
  - CI 新增 `e2e` job（依赖 `package`）：下载打包 Linux 二进制，安装 Python Playwright/Chromium，依次运行 `core_mvp.py` 与 `drawings_mvp.py`（两个脚本均支持 `MOGE_BIN` 环境变量）
  - 同步更新 `AGENTS.md`、`docs/development.md`；本地两套 E2E 全部通过
- **工程化：ESLint + Prettier 接入 CI**
  - 新增 `web/eslint.config.js`（ESLint 9+ 扁平配置，typescript-eslint + react-hooks 基础规则）、`web/.prettierrc.json`、`web/.prettierignore`
  - 为兼容 TypeScript 7 项目：`typescript` 别名指向 `@typescript/typescript6`（提供 typescript-eslint 所需 TS 6 API），`@typescript/native` 别名保留 TypeScript 7 的 `tsc` 供 typecheck/build 使用
  - 新增脚本：`pnpm -C web lint`、`lint:fix`、`format`、`format:check`；`make lint` 与 CI 前端任务接入 typecheck + lint + format:check
  - 修复 `useTemplate` 命名触发的 hooks 规则、`mermaidTheme`/`editor` 无效赋值；全量按 Prettier 格式化；ESLint 0 error（剩余 31 条既有 no-unused-vars 告警）
  - 同步更新 `AGENTS.md`、`docs/development.md`

## 2026-12-30

### 已完成

- **v1.2.0 发版**
  - 同步 `VERSION`、`web/package.json`、`site-docs/package.json` 为 `1.2.0`
  - 版本内容：Excalidraw 绘图模块及二期 M1–M5（导出到图片库、文章内插入绘图、绘图回收站、绘图历史版本、6 套内置模板）；编辑器自定义组件注册表与渲染契约收敛、`llms.txt` 自动生成与组件测试；新增使用手册「绘图」章节
  - 发布流程：`develop` 合并到 `main` 并推送 Tag `v1.2.0`，由 GitHub Release 工作流构建 Windows/Linux 单二进制与校验和
- **编辑器自定义组件扩展机制评估与 M1/M2/M3 部分落地**
  - 评估输出 `docs/editor-component-extension-plan.md`：保留围栏代码块语法，收敛注册表、分发、类型契约与全局渲染状态
  - M1/M2：新增 `packages/registry.ts`（唯一注册表，`findFenceComponent` 精确查找，`packagesComponentList` 纳入 Charts）、`packages/helpers.ts`（字段解析/转义/样式合并）、`FenceComponent`/`SnippetComponent`/`FenceRenderContext` 显式类型；32 个静态组件迁移到 `render(ctx)`，`h1`–`h6` 与 Mermaid 改为仅插入片段，修复 `Card06` 正文不解析 Markdown、`Card04` 非法样式 `content: ''`
  - 渲染器移除 5 段硬编码 `startsWith` 分流，未知/小写/片段围栏回退普通代码块且保留内容；`markdownEngine` 每次渲染创建独立 `Marked` 实例并缓存 CSS 解析，修复 `marked.use(markedAlert)` 逐次累积与脚注跨渲染重复
  - `ComponentPanel`/`EditorComponentsDoc` 改读注册表计数与分类；新增 `packages/llmsExport.ts` 与 `web/scripts/generate-llms-txt.mjs`（`llms:generate`/`llms:check`），`public/llms.txt` 由注册表生成
  - 新增 `web/scripts/test-editor-components.mjs`（`pnpm -C web test:editor`，devDependency `jsdom`）覆盖注册表、全部组件示例、围栏回退、脚注稳定性、XSS 净化与 llms.txt 一致性；CI 前端任务增加该检查
  - M3 部分：新增 `web/src/lib/componentRuntime.ts` 占位水合协议，Mermaid 迁入为首个 hydrator，编辑器预览/复制/导出统一走 `hydrateComponents`；组件渲染缓存/防抖待后续性能优化
  - 验证：`pnpm -C web typecheck`、`pnpm -C web test:editor`、`pnpm -C web build` 通过
- **绘图二期 M5：绘图模板**
  - 新增 `web/src/settings/drawingTemplates/index.ts`：6 套内置静态模板（流程图、系统架构图、对比矩阵、时间线、组织架构、发布流程），全部本地场景、中文示例、无外部资源
  - 新增 `DrawingTemplateDialog`：绘图管理页「新建绘图」打开模板画廊（空白画布 + 模板缩略预览/说明/元素数），选择模板后经 `normalizeExcalidrawScene` 校验规范化并复用 `POST /api/drawings` 创建进入编辑器
  - 模板卡片使用本地 SVG 缩略预览，不加载 Excalidraw 大 chunk；新建模板绘图进入编辑器后自动生成缩略图
  - 扩展 `scripts/e2e/drawings_mvp.py`：6 套模板逐个从 UI 创建、校验中文文本与缩略图、首套模板修改并保存，列表卡片与缩略图校验
  - 验证通过：`go test ./...`、`go vet ./...`、`python scripts/e2e/drawings_mvp.py`（`DRAWINGS E2E PASS`）、`pnpm -C web typecheck`、`pnpm -C web build`、单二进制重建
- **绘图二期 M4：绘图历史版本**
  - 后端 `drawing_versions` 表与 `drawings/.history/<id>/<version>.{excalidraw,meta.json}` 存储；每次保存前归档旧版本，每个绘图保留最近 20 个版本，`Reindex()` 可按清单重建索引
  - 新增接口：`GET /api/drawings/{id}/versions`、`GET /api/drawings/{id}/versions/{version}`、`POST /api/drawings/{id}/versions/{version}/restore`（`base_version` 乐观锁，冲突 409）；移入回收站保留历史，彻底删除清理历史，历史不进入备份
  - 编辑器顶栏新增「历史版本」入口与 `DrawingVersionDialog`：版本列表、PNG 预览、下载 `.excalidraw`、二次确认恢复；恢复前先保存当前修改，冲突进入现有版本冲突提示
  - 补齐 store/httpapi 单测（归档、恢复、冲突、Reindex 重建、20 版裁剪、回收站保留与彻底删除清理、跨账号隔离）与 E2E（M4 API 全链路 + 弹窗预览/下载/恢复/外部更新 409）
  - 验证通过：`go test ./...`、`go vet ./...`、`python scripts/e2e/drawings_mvp.py`（`DRAWINGS E2E PASS`）、`pnpm -C web typecheck`、`pnpm -C web build`、单二进制重建
- **绘图二期 M3：绘图回收站**
  - 后端 `drawings_trash` 表与 `drawings-trash/<id>.{excalidraw,thumb.webp,meta.json}` 存储；`DELETE /api/drawings/{id}` 改为移入回收站（保留版本/场景/缩略图），`Reindex()` 按 `*.meta.json` 重建回收站索引
  - 新增接口：`GET /api/drawings/trash`、`POST /api/drawings/{id}/restore`、`DELETE /api/drawings/{id}/purge`、`POST /api/drawings/trash/clear`；恢复同 ID 冲突返回 409；回收站不进入备份/安全快照
  - 绘图管理页增加「全部绘图 / 回收站」标签页：搜索、分页、恢复、彻底删除、清空回收站；删除确认与文案改为「移入回收站」
  - 补齐 store/httpapi 单测（移入、列表搜索、Reindex 重建、恢复、冲突 409、彻底删除、清空、跨账号隔离、备份排除）与 E2E（回收站 API 流程、界面移入/恢复/彻底删除/清空、账号隔离）
  - 验证通过：`go test ./...`、`go vet ./...`、`python scripts/e2e/drawings_mvp.py`（`DRAWINGS E2E PASS`）、`pnpm -C web typecheck`、`pnpm -C web build`、单二进制重建
- **绘图二期 M2：文章编辑器内直接插入绘图**
  - 文章编辑器顶部「插入」菜单新增「插入绘图」，打开 `DrawingPickerModal`：按当前公众号分页/搜索展示绘图缩略图，空画布绘图给出明确失败提示
  - 新增 `lib/excalidrawSnapshot.ts`：用户选择绘图时才动态加载 `@excalidraw/excalidraw` 渲染 PNG 快照（长边 2000/1400/1000 逐级控制在 10MB 内），不进入文章编辑器首屏、不加载 Excalidraw CSS
  - 快照上传当前公众号图片库（关键字「绘图」，显式携带当前账号头）并插入 Markdown；弹窗说明快照语义（绘图后续修改需重新插入）
  - 扩展 `scripts/e2e/drawings_mvp.py`：覆盖文章内插入绘图、账号隔离、空画布拒绝、懒加载 chunk/CSS 校验、刷新后正文与预览一致；全部通过
  - 验证通过：`python scripts/e2e/drawings_mvp.py`（`DRAWINGS E2E PASS`）、`pnpm -C web typecheck`、`pnpm -C web build`、单二进制重建
- **绘图二期 M1：导出到图片库与一期验证收口**
  - 绘图编辑器「导出」菜单新增「保存到图片库」：弹窗填写名称/分组/关键字，导出 PNG 快照（按 2400/1600/1000 逐级控制在 10MB 内）并复用 `POST /api/uploads` 写入当前公众号图片库；成功后展示预览、Markdown 引用复制与跳转图片库
  - `apiUploadImage` / `apiListUploadGroups` 支持显式 `accountId`，编辑器使用进入时固定的账号 ID，跨标签切换公众号后保存与导出仍写入原账号
  - 扩展 `scripts/e2e/drawings_mvp.py`：覆盖图片插入后刷新重开、手动保存与 `Ctrl+S`、`beforeunload` 关闭标签提示、保存到图片库（分组/关键字/账号头）、双标签切换公众号隔离；全部通过
  - 验证通过：`python scripts/e2e/drawings_mvp.py`（`DRAWINGS E2E PASS`）、`pnpm -C web typecheck`、`pnpm -C web build`、单二进制重建
- **绘图模块（Excalidraw）合入 Moge 主仓**
  - 从历史仓库 `Super.Weditor.Web` 的 `feature/just-front` 迁移一期 MVP：侧边栏「绘图」入口、绘图管理页、独立全屏 Excalidraw 编辑器、自动保存/手动保存/版本冲突、缩略图、PNG/SVG/`.excalidraw` 导出与导入
  - 后端新增 `store.Drawings` 与 `/api/drawings*` 9 个接口，按公众号隔离存储 `drawings/<id>.excalidraw`，备份格式升级为 `moge/2` 并兼容 `moge/1`
  - 路由迁移到 `createBrowserRouter`，编辑器用 `useBlocker` 保障浏览器后退先保存再离开
  - 自托管 Excalidraw 字体并过滤 `FontFace` 的 esm.sh 兜底源；生产 CSP 下 SVG 导出 `skipInliningFonts` 避免 `unsafe-eval` 报错
  - 转入仓库内 E2E 脚本 `scripts/e2e/drawings_mvp.py`，补齐 32MiB/413、备份损坏/超限单测
  - 补齐方案/审计/API/数据模型/前端/架构/决策/交接/AGENTS/README 文档
  - 验证通过：`go test ./...`、`go vet ./...`、`pnpm -C web typecheck`、`pnpm -C web build`、单二进制构建、`python scripts/e2e/drawings_mvp.py`（`DRAWINGS E2E PASS`，生产 CSP 无报错、无外部网络请求）
- **本地服务**
  - 重建 `server/bin/moge.exe` 并重启 8199；后续开发统一在 `Moge` 仓库进行，`Super.Weditor.Web` 仅作历史对照
- **Git 分支规范**
  - `AGENTS.md` 第 9 节补充 `main` / `develop` / `feat|fix|refactor|perf|docs|chore|hotfix/<scope>-<summary>` 分支模型、发布与 hotfix 回流规则
  - `docs/release.md` 发布步骤改为在 `develop` 提交版本号并合并到 `main` 后打 Tag
  - CI 在 `push main/develop` 与 `pull_request` 时触发；后续从最新 `main` 创建 `develop` 分支后启用

## 2026-12-29

### 已完成

- **v1.1.0 发版**
  - 同步确认 `VERSION`、`web/package.json`、`site-docs/package.json` 为 `1.1.0`
  - 推送 `main` 与 Tag `v1.1.0`，GitHub Release 工作流执行成功
  - Release 产物：`moge-windows-amd64.exe`、`moge-linux-amd64`、`SHA256SUMS.txt`
- **MCP 图片库与 Skills**
  - 新增工具 `list_images`、`list_image_groups`、`upload_image`、`create_image_group`
  - 增加 `image:read` / `image:write` 权限，MCP 请求体上限提升至 20MB
  - MCP 接入页面拆分为「访问令牌 / MCP 接入 / Skills」标签，内置 `moge-wechat-publisher` Skill
  - 修复 MCP 令牌创建弹窗横向溢出
- **编辑器 Mermaid 优化**
  - 新增 `web/src/lib/mermaidRuntime.ts`、`web/src/lib/mermaidTheme.ts`，统一按需加载、渲染、错误处理和主题生成
  - 图表跟随右侧面板的主题风格、主题主色、字体、字号自动重绘，5 种文章主题对应不同视觉变体
  - 新增 14 种图表组件（思维导图、象限图、雷达图、泳道图、时间图、用例图、韦恩图、XY 图表、实例关系图、状态图、类图、时序图、甘特图、架构图），Mermaid 组件共 17 个
  - 组件面板支持按中文名、英文图表类型和关键字搜索；修复生产构建中的导出/复制链路，按当前主题生成完整 SVG
  - 非法 Mermaid 语法显示错误卡片，修正后可恢复
- **编辑器滚动同步**
  - 源码区滚动时按比例同步右侧预览
  - 预览区滚动时反向同步源码区，并增加防抖/防回环保护
- **文章库操作栏**
  - 「排版」「发布 / 转草稿」「删除」按钮补充图标与加载状态，并增加悬停提示
- **编辑器组件 llms.txt**
  - 新增 `web/public/llms.txt`（静态地址 `/llms.txt`），汇总 49 个编辑器组件的 Key、语法与完整示例，以及 Agent 排版规范
  - MCP 接入页面新增「编辑器组件」标签，支持在线预览、复制、下载与打开原始文件
  - 内置 Skill `moge-wechat-publisher` 引导 Agent 读取 `/llms.txt` 后使用自定义组件排版
- **文档**
  - 更新 `README.md`、`AGENTS.md`、`docs/`、`site-docs/` 中的组件数量、Mermaid 说明、样式联动与发布说明
  - 构建验证通过：`go test ./...`、`go vet ./...`、`pnpm -C web typecheck`、`pnpm -C web build`、`pnpm -C site-docs docs:build`

## 待办

### 发布与上线

- [ ] 发布 v1.3.0：`develop` 当前领先 `main`（组件面板 P0–P2、Mermaid hover 实时预览、面板专项审计修复与文档尚未发布）；按 `docs/release.md` 递增版本、合并 `main`、打 Tag 并确认 Release 产物
- [ ] 部署环境上线检查：HTTPS 反向代理与 HSTS、`-allow-public`、真实 IP 限流、数据目录权限 0700/0600、生产数据目录初始化、清理开发测试数据、目标浏览器（Chrome/Edge/Safari/Firefox）人工冒烟，详见 `docs/final-audit-2026-12-31.md` 第 5 节

### 功能待办

- [x] 文章库：标题增加复制图标
- [x] 文章增加分组能力

### 编辑器组件扩展机制改进（见 `editor-component-extension-plan.md` 第 5 节）

- [x] M1（P0）：统一围栏注册表精确分发（去除 `startsWith` 静默吞内容）、修正 `packagesComponentList` 漏 Charts、修复 `marked.use(markedAlert)` 累积与脚注重置、补组件注册/渲染/净化测试
- [x] M2（P1）：拆分 `SnippetComponent`/`FenceComponent` 去 `any` 与隐式 `this`、统一字段解析 helper、`llms.txt` 脚本生成与一致性校验、面板读注册表、清理旧字段
- [x] M3（P2）：占位水合协议（`componentRuntime.ts`，Mermaid 迁入，预览/复制/导出共用）+ 组件渲染 LRU 缓存（引用/脚注模式绕过）+ 120ms 预览防抖已完成

### 绘图二期（见 `excalidraw-drawings-plan.md` 第 11 节）

- [x] M1（P0）收口一期遗留 E2E（图片刷新重开、保存按钮/快捷键、关闭标签提示、双标签账号切换）；绘图导出到图片库
- [x] M2（P0）文章编辑器内直接插入绘图（快照图片上传图片库并插入 Markdown）
- [x] M3（P1）绘图回收站（移入回收站/恢复/彻底删除/清空，不进入备份）
- [x] M4（P1）绘图历史版本（保留最近 20 版，支持查看/下载/恢复，不进入备份）
- [x] M5（P2）绘图模板（6 套内置模板）
- [ ] M6（P2）MCP 绘图工具与 `drawing:read` / `drawing:write` 独立权限（按方案 B 暂缓，优先工程与体验项）
- [ ] 持续观察 Excalidraw 内置 Radix 依赖的 React 19 peer 警告与前端构建耗时

### 高优先级

- [x] 将绘图之外的临时 Playwright 回归脚本整理为仓库内自动化 E2E 用例并接入 CI（`scripts/e2e/core_mvp.py`，CI `e2e` job 同时运行 core 与 drawings）
- [x] 引入 ESLint / Prettier 检查并接入 CI
- [ ] 将组件面板（收藏/最近/搜索/预览）与 Mermaid hover 渲染的 Playwright 检查纳入仓库 E2E 与 CI（当前为临时脚本验证）
- [ ] 进一步适配 Mermaid SVG 粘贴到微信公众号后台的兼容性（当前优先保证预览与导出正确）
- [x] 拆分图片库大组件 `ImageLibraryModal.tsx` 为 hooks 与独立弹窗组件
- [x] ~~提供包含图片库、回收站、头像的「完整公众号备份」~~ — 2026-12-31 已确认不需要：回收站/图片库/头像不纳入备份

### 其他改进

- [ ] 清理历史遗留的 per-account `store` 中 `presets/settings` 表与旧方法（当前全局配置以 `app.db` 为准）
- [ ] 图片库全量列表增加分页或虚拟滚动，优化大图片量体验
- [ ] 编辑器长文输入性能优化：评估 Web Worker 渲染或增量 Markdown 解析（120ms 防抖与 CSS 解析缓存已完成）
- [ ] 低风险安全项整改：静态 `/uploads`、`/avatars` 访问策略、数据文件权限、登录页返回管理员用户名策略，详见 `docs/security.md` 第 9 节
- [ ] 组件数量/界面变更后重新生成文档站截图（组件面板已改为全部/收藏/最近视图与示例预览）
- [ ] 组件面板 P3 暂缓项：键盘导航、收藏拖拽排序、使用频率推荐、服务端同步、组件参数表单化（待明确需求）
- [ ] 组件面板宽度/响应式进一步优化（当前保持 246px 默认，可选）
- [ ] 其他性能债务：`Store.Reindex()` 增量/延迟重建、绘图历史版本异步归档、备份临时文件磁盘监控
