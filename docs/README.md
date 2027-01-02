# 墨格 MOGE 开发与设计文档

本目录收录墨格 MOGE 的架构设计、数据模型、接口契约、前端/编辑器设计、安全设计与开发规范。

| 文档 | 内容 |
| --- | --- |
| [architecture.md](./architecture.md) | 总体架构、模块职责、请求链路、账号上下文与部署方式 |
| [data-model.md](./data-model.md) | 目录布局、SQLite 表结构、文件真相源、迁移与备份格式 |
| [api.md](./api.md) | REST API 接口清单、请求头、错误模型与请求示例 |
| [mcp.md](./mcp.md) | MCP 服务、访问令牌授权模型、工具参数与调用示例 |
| [frontend.md](./frontend.md) | 前端技术栈、路由、状态管理、UI 组件与交互设计 |
| [editor-design.md](./editor-design.md) | 排版工作台设计：Markdown 渲染、样式方案、自动保存、复制/导出 |
| [editor-component-extension-plan.md](./editor-component-extension-plan.md) | 编辑器自定义组件扩展机制评估、问题清单与 M1–M3 改进方案 |
| [editor-component-guide.md](./editor-component-guide.md) | 编辑器新组件开发步骤：围栏组件/Snippet、分类登记、测试与 `llms.txt` 同步、异步水合、安全与样式约定 |
| [editor-component-panel-plan.md](./editor-component-panel-plan.md) | 排版组件面板功能扩展研究规划：导航收敛、收藏/最近使用、状态持久化、分阶段实施与验证 |
| [editor-layout-components-research.md](./editor-layout-components-research.md) | 编辑器布局组件研究与规划：Spacer/Divider/Columns/ImageText 等布局原语、公众号兼容约束与实施顺序 |
| [editor-calendar-marks-research.md](./editor-calendar-marks-research.md) | 日历组件节气/节日/法定假日标记研究：数据方案、语法、渲染兼容与实施顺序 |
| [editor-scroll-card-research.md](./editor-scroll-card-research.md) | 可滚动内容卡片研究：固定高度滚动正文、标签/footer 替代按钮、公众号兼容约束 |
| [desktop-shell-mygo-research.md](./desktop-shell-mygo-research.md) | MyGo 桌面壳接入研究：架构对比、固定端口 origin、数据目录、打包发布与分阶段验证方案 |
| [excalidraw-drawings-plan.md](./excalidraw-drawings-plan.md) | 绘图模块（Excalidraw）方案、接口、存储、实施清单与验收标准 |
| [excalidraw-drawings-audit.md](./excalidraw-drawings-audit.md) | 绘图一期 MVP 审计报告、复审结论与自动化回归证据 |
| [security.md](./security.md) | 安全威胁模型、现有防护、审计修复与残余风险 |
| [development.md](./development.md) | 本地开发、测试、构建、单二进制发布与排障 |
| [release.md](./release.md) | 版本号规则、唯一版本源、发布流程与版本校验 |
| [audit-report.md](./audit-report.md) | 2026-12-28 全量审计发现、整改记录与遗留项 |
| [final-audit-2026-12-31.md](./final-audit-2026-12-31.md) | 2026-12-31 上线前最终功能/安全/性能审计报告、修复项与部署检查清单 |
| [audit-2026-12-31-editor-panel.md](./audit-2026-12-31-editor-panel.md) | 2026-12-31 排版组件面板与 Mermaid hover 预览专项审计：发现项、修复、验证与残余风险 |
| [audit-2026-01-02-desktop-shell.md](./audit-2026-01-02-desktop-shell.md) | 2027-01-02 MyGo 桌面端与启动体验专项审计：构建脚本、日志、边界校验、验证记录与残余事项 |
| [zean-wenyi-research.md](./zean-wenyi-research.md) | 竞品泽安文译（zean-wenyi）功能研究、与墨格对比、可借鉴方向与许可证边界 |
| [decisions.md](./decisions.md) | 关键设计决策记录（ADR 摘要） |
| [handover.md](./handover.md) | 项目交接文档：当前状态、入口、运维、验证与遗留项 |
| [worklog.md](./worklog.md) | 近期工作日志、发布记录与待办清单 |
| [design/](./design/) | 方案 C「刊物便当」高保真视觉设计稿、设计变量与生成/校验脚本（HTML/CSS，不属于运行时构建） |

项目开发规范见仓库根目录 [AGENTS.md](../AGENTS.md)。

> 面向产品使用者的操作手册在独立目录 `site-docs/`（VitePress 文档站），与本目录的开发/设计文档相互独立。
