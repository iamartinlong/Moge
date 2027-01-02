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
│   ├── logo.svg
│   └── screenshots/         # 由脚本驱动的真实界面截图
├── index.md                 # 首页
├── guide/                   # 使用手册内容
│   ├── getting-started.md
│   ├── login.md
│   ├── deploy.md
│   ├── accounts.md
│   ├── dashboard.md
│   ├── articles.md
│   ├── editor.md
│   ├── styles.md
│   ├── templates.md
│   ├── drawings.md
│   ├── images.md
│   ├── publish.md
│   ├── backup.md
│   ├── mcp.md
│   ├── settings.md
│   └── faq.md
├── scripts/
│   └── capture_screenshots.py   # 驱动真实页面生成界面截图
└── README.md
```

## 界面截图

`guide/` 中的界面截图保存在 `site-docs/public/screenshots/`，由 `scripts/capture_screenshots.py` 通过 Playwright 驱动真实页面生成（不是手绘或静态拼图）：

```bash
# 1. 准备一个演示数据目录并启动二进制（示例端口 18200）
./server/bin/moge-demo.exe -addr 127.0.0.1:18200 -data /tmp/moge-docs-demo-data

# 2. 运行截图脚本（默认连接 http://127.0.0.1:18200）
python site-docs/scripts/capture_screenshots.py
```

- 脚本依赖 Python 3、`playwright`（Chromium）与 `pillow`
- 可用环境变量 `MOGE_DEMO_URL` 指定演示服务地址
- 脚本会创建演示公众号「有颜设计」、示例文章、图片分组、样式方案与 MCP 示例令牌，并在可重复运行时清理旧素材
- 截图文件为 JPEG，VitePress 页面中以 `/screenshots/<name>.jpg?v=1.3.0` 引用；界面更新后重新生成截图并同步递增查询参数，绕过浏览器对同名图片的缓存

## 发布

推送到 `main` 分支且 `site-docs/**` 变化时，由 `.github/workflows/docs.yml` 自动构建并部署到 GitHub Pages。首次使用需在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
