# site-docs 文档站方案规划

> 状态：方案规划阶段（尚未安装依赖与生成站点代码）  
> 位置：`site-docs/`（独立于 `web/` 应用和 `server/` 后端）

## 1. 目标

- 为墨格 MOGE 提供独立的文档站：开发设计文档、接口/MCP 文档、安全说明、开发与交接文档统一在线阅读
- 支持站内搜索、侧边栏目录、深浅色主题、移动端阅读、代码高亮、目录锚点
- 不增加 Go 应用二进制体积，不影响 `web/` 前端构建与依赖
- 文档内容以仓库 `docs/` 为单一真相源，避免多份副本漂移
- 通过 GitHub Actions 自动构建并部署到 GitHub Pages

## 2. 技术选型建议：VitePress（推荐）

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| **VitePress** | Markdown 优先、Vite 内核构建快、内置本地搜索、默认主题完整、静态 HTML、GitHub Pages 友好、依赖较轻 | Vue 生态（仅文档站使用，与应用 React 栈独立） | **推荐** |
| Docusaurus | React 生态与主应用一致、功能齐全、插件多 | 依赖重、构建较慢、升级成本高 | 备选 |
| Astro Starlight | 默认体验好、性能好、支持多框架 | 新增 Astro 技术栈与依赖 | 备选 |
| 自研 Vite + React 文档站 | 与主应用栈一致 | 搜索、侧边栏、锚点、SEO、主题都要自行维护 | 不推荐 |

推荐版本：Node.js 20+、pnpm 9、VitePress 1.x（或当前稳定版）。`site-docs` 作为独立 pnpm 项目，不并入 `web/` 依赖。

## 3. 目录规划

```text
site-docs/
├── package.json                 # docs:dev / docs:build / docs:preview 脚本
├── pnpm-lock.yaml
├── README.md                    # 本方案与文档站使用说明
├── .vitepress/
│   ├── config.mts               # 站点标题、base、nav、sidebar、搜索、editLink
│   ├── theme/
│   │   ├── index.ts             # 自定义主题入口
│   │   └── custom.css           # 品牌色、字体、细节样式
│   └── cache/                   # 构建缓存（.gitignore）
├── public/                      # favicon、logo、截图、图片资源
└── src/ 或 ../docs/             # 文档内容源（见下文内容策略）
```

规划输出：构建产物为 `site-docs/.vitepress/dist`（不提交，GitHub Actions 构建并上传 Pages Artifact）。

## 4. 内容策略（单一真相源）

### 推荐方案：`docs/` 作为内容源

- 仓库根 `docs/*.md` 继续作为开发/设计文档唯一来源
- `site-docs/.vitepress/config.mts` 使用 `srcDir` 指向 `../docs`（或构建脚本同步到临时目录，二选一在 Phase 1 实测 VitePress 对站外 `srcDir` 的兼容性后确定）
- 需要处理的基础差异：
  - `docs/README.md` 映射为站点首页 `/`（VitePress `rewrites` 或补充 `docs/index.md`）
  - 文档间相对 Markdown 链接 `./architecture.md` 由 VitePress 转为 clean URL；如出现死链在 Phase 2 用 link checker 修复
  - 站点专用 frontmatter（`layout: home`、`hero`、`features`）放到首页 docs/index.md 或通过配置生成
- 不复制文档内容，文档修改自动反映到文档站

### 若站外 `srcDir` 不可用：同步脚本方案

`site-docs/scripts/sync-docs.mjs` 在 dev/build 前把 `docs/*.md` 复制到 `site-docs/.content/`（`.content/` 加入 `.gitignore`），保证仍只有一份源文档；缺点是本地编辑需重跑 dev/watch。

### 内容分组建议

```text
首页
├── 开始使用
│   ├── 项目介绍（README）
│   └── 开发与构建（development）
├── 架构与设计
│   ├── 总体架构（architecture）
│   ├── 数据模型（data-model）
│   ├── 前端设计（frontend）
│   ├── 编辑器设计（editor-design）
│   └── 设计决策（decisions）
├── 接口与集成
│   ├── REST API（api）
│   └── MCP 服务（mcp）
├── 安全与质量
│   ├── 安全设计（security）
│   └── 审计报告（audit-report）
└── 运维与交接
    └── 项目交接（handover）
```

公开范围建议：`handover.md`、`audit-report.md` 含内部运维信息，可先作为内部文档不放入公开导航（或通过 `srcExclude` 排除）；`AGENTS.md` 保持仓库根目录，不发布到文档站。

## 5. 站点配置规划

- `title`: 墨格 MOGE 文档，`description`: 微信公众号文章排版与管理平台
- `base`: `/Moge/`（GitHub Pages 项目站点默认地址 `https://iamartinlong.github.io/Moge/`；如绑定自定义域名再改 `/`）
- `cleanUrls: true`、`lastUpdated: true`
- 本地搜索：VitePress 内置 `localSearch`（中文分词能力有限，Phase 2 可评估 Algolia DocSearch 或插件）
- 主题：品牌主色 `#0f766e` 对齐应用主题，支持浅色/深色
- 导航：`首页 / 架构设计 / API 与 MCP / 安全与质量 / 开发与运维`；文档页显示 GitHub 编辑链接（`editLink` 指向 `docs/`）
- 代码块：Shiki 高亮（VitePress 默认）；如后续文档加入 Mermaid 图，再引入 Mermaid 插件或改用静态图

## 6. 本地开发与构建脚本规划

```json
{
  "scripts": {
    "docs:dev": "vitepress dev --port 5175",
    "docs:build": "vitepress build",
    "docs:preview": "vitepress preview --port 4175"
  }
}
```

- 端口 5175 避开主应用 Vite 的 5174
- 可在根 `Makefile` 增加 `docs-dev` / `docs-build` 目标
- `.gitignore` 增加：`site-docs/node_modules/`、`site-docs/.vitepress/cache/`、`site-docs/.vitepress/dist/`、`site-docs/.content/`

## 7. CI/CD 部署规划

新增 `.github/workflows/docs.yml`：

- 触发：
  - `push` main（路径过滤：`docs/**`、`site-docs/**`、workflow 自身）
  - `pull_request`（仅构建验证，不部署）
  - `workflow_dispatch`
- 权限：`contents: read`、`pages: write`、`id-token: write`
- 步骤：
  1. checkout
  2. setup pnpm 9 + Node 22 + 缓存 `site-docs/pnpm-lock.yaml`
  3. `pnpm --dir site-docs install --frozen-lockfile`
  4. `pnpm --dir site-docs docs:build`
  5. `actions/configure-pages` / `actions/upload-pages-artifact@v3`（path: `site-docs/.vitepress/dist`）
  6. `actions/deploy-pages@v4`（仅 main 分支 / 手动触发）
- 并发控制：`group: pages`，`cancel-in-progress: false`
- 仓库一次性前置设置：GitHub → Settings → Pages → Build and deployment → Source 选择 **GitHub Actions**

## 8. 实施阶段与验收

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| Phase 0（当前） | 创建 `site-docs/` 目录与方案文档 | 方案评审通过 |
| Phase 1 | 初始化 VitePress 工程、主题、导航/侧边栏、搜索、内容接入 | `pnpm --dir site-docs docs:dev` 可访问；`docs:build` 成功生成静态站 |
| Phase 2 | 首页视觉、文档分组、内部文档筛选、死链检查、移动端截图/图表 | 导航无死链；核心页面渲染正常 |
| Phase 3 | 新增 `.github/workflows/docs.yml` 并推送，开启 GitHub Pages | Actions 构建部署成功，`https://iamartinlong.github.io/Moge/` 可访问 |
| Phase 4 | 搜索调优、版本化/更新日志、可选自定义域名与访问统计 | 迭代计划确认 |

## 9. 待确认事项

1. 部署目标：默认 **GitHub Pages**（项目站点 `/Moge/`），是否需要自定义域名或 Cloudflare Pages？
2. 公开范围：`handover.md`、`audit-report.md` 是否对外公开？建议默认仅在仓库保留、不放进公开站导航。
3. 技术选型确认：采用 **VitePress**（推荐），还是希望用 React 生态的 Docusaurus？
4. 是否需要后续增加面向终端用户的「使用教程 / 常见问题」栏目（当前 `docs/` 以开发设计文档为主）？
