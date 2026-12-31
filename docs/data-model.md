# 数据模型与存储设计

## 1. 数据目录布局

```text
data/
├── auth.db                     # 全局管理员、JWT 密钥、MCP 访问令牌（WAL）
├── app.db                      # 公众号注册表、全局样式方案、全局设置（WAL）
├── accounts/
│   └── <account_id>/
│       ├── articles/           # 文章 Markdown 文件（唯一真相源）
│       ├── trash/              # 回收站文章文件
│       ├── uploads/            # 图片素材原文件
│       ├── drawings/           # Excalidraw 场景文件 *.excalidraw 与可重建缩略图 *.thumb.webp
│       │   └── .history/<id>/  # 绘图历史版本：<version>.excalidraw 与 <version>.meta.json（最多 20 版）
│       ├── drawings-trash/     # 绘图回收站：*.excalidraw、*.thumb.webp、*.meta.json
│       └── index.db            # 该公众号可重建索引（WAL）
├── avatars/                    # 公众号头像文件
├── archived-accounts/          # 归档删除的公众号目录（含 account.json 快照）
├── .safety-*.zip               # 导入前自动安全快照（最多保留最近 20 份）
└── .backup-*.zip / .upload-*   # 临时打包/上传文件（请求结束即清理）
```

### 1.1 默认公众号与旧版迁移

- 全新数据目录首次启动创建 `default` 公众号「我的公众号」
- 检测到旧版单库结构（`data/articles`、`data/trash`、`data/uploads`、`data/index.db`）时：
  1. 将旧 `index.db` 中 `presets`/`settings` 以事务方式迁入 `app.db`（`INSERT OR IGNORE`）
  2. 将旧目录与索引文件移动到 `accounts/default/`
  3. 全部完成后再写入 `accounts` 记录（避免半迁移状态）
- 存量 MCP 令牌 `account_ids_json` 默认迁移为 `["default"]`

## 2. `data/auth.db`

```sql
CREATE TABLE auth_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- keys: jwt_secret (base64 raw), token_version (int)

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE access_tokens (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  token_hash       TEXT NOT NULL UNIQUE,       -- SHA-256(raw token)
  token_prefix     TEXT NOT NULL,              -- 仅展示前缀
  scopes_json      TEXT NOT NULL DEFAULT '[]', -- ["article:write","article:read","image:read","image:write"]
  account_ids_json TEXT NOT NULL DEFAULT '["default"]', -- ["*"] 或账号 ID 列表
  created_at       TEXT NOT NULL,
  last_used_at     TEXT NOT NULL DEFAULT '',
  expires_at       TEXT NOT NULL DEFAULT ''
);
```

## 3. `data/app.db`

```sql
CREATE TABLE accounts (
  id          TEXT PRIMARY KEY,                -- "default" 或 store.NewID()
  name        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  color       TEXT NOT NULL DEFAULT '#0f766e',
  avatar      TEXT NOT NULL DEFAULT '',        -- /avatars/<file> 或空
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE presets (                         -- 全局共享样式方案
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  css         TEXT NOT NULL DEFAULT '',
  style_json  TEXT NOT NULL DEFAULT '{}',
  built_in    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE settings (                        -- 全局设置键值（JSON）
  key         TEXT PRIMARY KEY,
  value_json  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
```

约定：

- 样式方案为**全局共享**，所有公众号共用；`built_in` 仅服务端维护（创建/编辑接口不信任客户端字段）
- 账号名 1-32 字；描述最多 200 字（超长截断）；样式方案名 1-100 字
- 归档删除时把 `Account` 信息写成 `account.json` 保存

## 4. 每公众号 `index.db`

```sql
CREATE TABLE articles (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL DEFAULT '',
  summary     TEXT NOT NULL DEFAULT '',
  author      TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'draft',   -- draft | published
  group_name  TEXT NOT NULL DEFAULT '',        -- 文章分组名（空=未分组）
  preset_id   TEXT NOT NULL DEFAULT '',
  style_json  TEXT NOT NULL DEFAULT '{}',
  body        TEXT NOT NULL DEFAULT '',        -- 冗余正文，用于 1-2 字短词 LIKE 搜索
  file        TEXT NOT NULL,                   -- 相对文件名 <id>.md
  word_count  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX idx_articles_updated ON articles(updated_at DESC);
CREATE INDEX idx_articles_group ON articles(group_name);

CREATE TABLE article_groups (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,           -- 1-24 字，不能为 all / __ungrouped__
  created_at  TEXT NOT NULL
);

CREATE VIRTUAL TABLE articles_fts USING fts5(
  id UNINDEXED, title, body, tokenize='trigram'
);

CREATE TABLE upload_groups (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  created_at  TEXT NOT NULL
);

CREATE TABLE upload_meta (
  name         TEXT PRIMARY KEY,               -- 物理文件名
  display_name TEXT NOT NULL DEFAULT '',       -- 展示/重命名名称
  group_id     TEXT NOT NULL DEFAULT '',       -- upload_groups.id 或空（未分组）
  keywords     TEXT NOT NULL DEFAULT '',       -- 搜索关键字（逗号/空格分隔）
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE drawings (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL DEFAULT '',
  version       INTEGER NOT NULL DEFAULT 1,     -- 乐观锁版本号
  element_count INTEGER NOT NULL DEFAULT 0,
  size_bytes    INTEGER NOT NULL DEFAULT 0,
  has_thumbnail INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX idx_drawings_updated ON drawings(updated_at DESC);

CREATE TABLE drawings_trash (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL DEFAULT '',
  version       INTEGER NOT NULL DEFAULT 1,
  element_count INTEGER NOT NULL DEFAULT 0,
  size_bytes    INTEGER NOT NULL DEFAULT 0,
  has_thumbnail INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  deleted_at    TEXT NOT NULL
);
CREATE INDEX idx_drawings_trash_deleted ON drawings_trash(deleted_at DESC);

CREATE TABLE drawing_versions (
  drawing_id    TEXT NOT NULL,
  version       INTEGER NOT NULL,               -- 该历史场景对应的绘图版本
  title         TEXT NOT NULL DEFAULT '',
  saved_at      TEXT NOT NULL,
  size_bytes    INTEGER NOT NULL DEFAULT 0,
  element_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (drawing_id, version)
);
CREATE INDEX idx_drawing_versions_saved ON drawing_versions(drawing_id, saved_at DESC);
```

> 说明：绘图场景文件 `drawings/<id>.excalidraw` 是内容真相源，`drawings` 表保存标题、乐观锁版本、统计与缩略图标记；缩略图是派生数据，备份不包含，恢复后在编辑器打开或备份页后台重建。移入回收站时场景、缩略图与 `<id>.meta.json` 移入 `drawings-trash/`，并从 `drawings` 表转入 `drawings_trash` 表；`Reindex()` 会扫描 `drawings-trash/*.meta.json` 校验场景并重建回收站索引。回收站不进入备份与安全快照。保存绘图前会把旧场景归档到 `drawings/.history/<id>/<version>.excalidraw` 与 `<version>.meta.json`（最多保留最近 20 版，超出清理最旧版本），`drawing_versions` 表可由 `Reindex()` 按 `*.meta.json` 重建；历史版本不进入备份，彻底删除绘图时同步清理历史目录与索引。

> 说明：`store` 包历史上还保留 `presets`/`settings` 表与方法用于兼容旧测试/旧索引结构；当前运行时全局样式方案与设置以 `app.db` 为准。新增功能不要向每账号 `index.db` 写这两张表。

### 4.1 启动迁移

`Store.Open()` 执行：

1. `CREATE TABLE IF NOT EXISTS` 初始化 schema
2. `ALTER TABLE articles ADD COLUMN author ...`（历史兼容）
3. `ALTER TABLE articles ADD COLUMN body ...`
4. `ALTER TABLE articles ADD COLUMN group_name ...`
5. `ALTER TABLE upload_meta ADD COLUMN keywords ...`
6. 检测/创建 FTS5 trigram 虚拟表
7. `Reindex()` 以 `articles/*.md` 重建索引（缺失补建、孤儿清理、字段回写；文章 front matter 中出现的分组名会自动注册到 `article_groups`）

### 4.2 文章文件格式

```markdown
---
id: 20261228120000-abcd1234
title: 文章标题
summary: 摘要
author: 作者
status: draft
group: 技术
preset_id: preset-id
style:
  color: "#0f766e"
---

正文 Markdown 内容
```

- 文件名为 `<id>.md`，`id` 必须匹配 `^[0-9A-Za-z_-]{6,64}$`
- `Store.Save()` 先写临时文件 + `Sync()` + `Rename()` 原子替换文件，再更新 SQLite 索引；索引可由 `Reindex()` 重建
- 状态仅允许 `draft` / `published`
- `group` 为文章分组名（可省略/空=未分组，最多 24 字）；分组归属保存在 front matter 中，随文章备份/导入一起迁移；重命名/删除分组会同步改写组内文章文件（含回收站中的文章）
- 标题最多 64 字、摘要 120 字、作者 8 字（超出截断，空标题归一化为「未命名文章」）

## 5. 图片库模型

- 物理文件由服务端生成 `<16位十六进制>.<ext>`，扩展名仅 `png/jpg/jpeg/gif/webp`，文件大小 ≤ 10MB，按内容 MIME 检测类型
- `UploadItem` 返回：`name`（物理名，不可变）、`url`（`/uploads/<account_id>/<name>`）、`display_name`、`group_id`、`keywords`、`size`、`created_at`
- **重命名只改 `display_name`**，物理文件名与 URL 不变，避免正文已引用图片失效
- 上传时可选 `group_id` 与 `keywords`，默认归属当前选中分组 / 未分组
- 删除图片同时删除文件与 `upload_meta`；删除分组只清空组内图片的 `group_id`，不删除图片
- 旧地址 `/uploads/<name>` 兼容回落默认公众号

## 6. 备份包格式（`moge/2`）

ZIP 内容：

```text
articles/<id>.md                    # 当前公众号全部文章
drawings/<id>.excalidraw            # 当前公众号全部绘图场景（标准 Excalidraw JSON）
drawings/index.json                 # 绘图元数据清单（DrawingMeta[]）
snapshot.json                       # { format:"moge/2", version, exported_at, presets, settings }
```

- 不包含：图片库、文章回收站、绘图回收站、头像、账号列表、`auth.db`、访问令牌、绘图缩略图（可重建派生数据）
- 导入语义：
  - 文章与绘图：同名覆盖、包外保留；无 `drawings/index.json` 的旧包/手工包仍可按 `.excalidraw` 文件恢复
  - 导入同时兼容旧版 `moge/1` 备份（无绘图条目）
  - 恢复后的绘图 `has_thumbnail=false`，导入响应返回 `imported_drawing_ids` 供前端后台重建缩略图
  - 全局 `presets`/`settings`：**默认不覆盖**；仅当请求携带 `restore_config=1` 时事务化整体替换
  - 导入前自动生成 `.safety-<timestamp>-*.zip` 安全快照，最多保留 20 份
- 导入限制：zip 压缩态 ≤ 512MB、解压后总大小 ≤ 512MB、条目 ≤ 5000、单条目 ≤ 64MB；文件名需通过 `ValidID`
- 导入完成后调用 `Reindex()` 重建当前账号索引

## 7. 数据一致性约定

- 文章 Markdown 是真相源，SQLite 可删除重建
- 写文章/导入文章使用原子替换，避免半截文件
- 样式方案替换、设置替换、旧版迁移关键步骤使用事务
- 账号删除采用归档；DB 删除失败时尝试回滚已移动目录
- 账号 Store 使用每账号打开锁；账号文章数直接统计 md 文件，不依赖打开所有账号索引
