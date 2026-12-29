# 墨格 MOGE 使用手册（site-docs）

本目录是面向终端用户的 **VitePress 文档站**，与根目录 `docs/` 下的开发/架构/安全设计文档相互独立：

| 目录 | 面向对象 | 内容 |
| --- | --- | --- |
| `site-docs/` | 产品使用者 / 运营 / 编辑 | 安装启动、登录、公众号、文章、排版、图片库、备份、MCP 接入、FAQ |
| `docs/` | 开发者 / 维护者 | 架构、数据模型、REST API、MCP 协议、安全设计、开发与审计 |

## 本地开发

```bash
cd site-docs
pnpm install
pnpm docs:dev        # http://localhost:5175/Moge/
pnpm docs:build      # 输出 .vitepress/dist
pnpm docs:preview    # http://localhost:4175/Moge/
```

> 站点 `base` 为 `/Moge/`（对应 GitHub Pages 项目站点 `https://iamartinlong.github.io/Moge/`）。

## 目录结构

```text
site-docs/
├── .vitepress/
│   ├── config.mts           # 站点配置：导航、侧边栏、本地搜索、编辑链接
│   └── theme/
│       ├── index.ts
│       └── custom.css       # 品牌色 #0f766e 主题
├── public/
│   ├── favicon.svg
│   └── logo.svg
├── index.md                 # 首页
├── guide/                   # 使用手册内容
│   ├── getting-started.md
│   ├── login.md
│   ├── accounts.md
│   ├── dashboard.md
│   ├── articles.md
│   ├── editor.md
│   ├── styles.md
│   ├── templates.md
│   ├── images.md
│   ├── publish.md
│   ├── backup.md
│   ├── mcp.md
│   ├── settings.md
│   └── faq.md
└── README.md
```

## 发布

推送到 `main` 分支且 `site-docs/**` 变化时，由 `.github/workflows/docs.yml` 自动构建并部署到 GitHub Pages。首次使用需在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
