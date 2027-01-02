# REST API 契约

## 1. 通用约定

- Base URL：`http://127.0.0.1:8199`（Vite 开发代理同源 `/api`）
- 请求/响应体：JSON（文件上传为 `multipart/form-data`；备份下载为 `application/zip`）
- 认证：浏览器登录后使用 HttpOnly Cookie `moge_token`；脚本可传 `Authorization: Bearer <JWT>`
- 公众号上下文：需要访问业务数据的请求传 `X-Account-Id: <account_id>`；省略时回落到默认公众号；未知 ID 返回 404
  - 不注入该头的路径：`/api/auth/*`、`/api/accounts*`、`/api/health`
- 错误格式：`{"error": "中文错误信息"}`；5xx 仅返回「服务器内部错误」，详细错误写服务端日志
- 未知 `/api/*` 路径返回 JSON 404；不支持的方法返回 JSON 405
- 响应支持 gzip（`Accept-Encoding: gzip`）
- 所有响应带安全头（CSP、nosniff、X-Frame-Options 等）

## 2. 认证接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查：`{status,version,articles,fts,spa_served}`（公开） |
| GET | `/api/auth/status` | `{initialized, username?}`（公开） |
| POST | `/api/auth/setup` | 首次初始化管理员：`{username,password}`；成功 201 返回 `{user,token,expires_at}` 并写 Cookie；仅未初始化时允许，有独立限流 |
| POST | `/api/auth/login` | `{username,password}` → 200 `{user,token,expires_at}` + Cookie；失败限流 10 次/5 分钟 |
| POST | `/api/auth/logout` | 清除 Cookie，204 |
| GET | `/api/auth/me` | 当前用户 `{user}`（需登录） |
| POST | `/api/auth/change-password` | `{current_password,new_password}` → 新会话；旧 JWT 全部失效 |

密码要求：8-128 字符；用户名 1-32 非空白字符，默认 `admin`。

## 3. 公众号接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/accounts` | `{items: Account[]}`，含 `article_count`（统计 md 文件） |
| POST | `/api/accounts` | `AccountInput {name,description,color,avatar}` → 201 Account |
| PUT | `/api/accounts/{id}` | 更新名称/简介/颜色/头像 |
| DELETE | `/api/accounts/{id}` | 归档删除，204；最后一个账号 409；同时清理令牌授权 |
| POST | `/api/accounts/{id}/avatar` | multipart 字段 `file`（PNG/JPG/GIF/WEBP，≤5MB）→ 更新后 Account；返回 `/avatars/<file>` |

`Account` 字段：`id,name,description,color,avatar,created_at,updated_at,article_count`。
名称唯一（重名 409），1-32 字符；颜色默认 `#0f766e`。

## 4. 文章与概览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/dashboard` | 当前公众号概览：`total,drafts,published,updated_last_7d,presets,recent,trend`（`presets` 为全局方案数） |
| GET | `/api/articles?q=&status=&group=&limit=&offset=` | 列表与搜索；`status=draft/published` 可选；`group` 可选（省略/`all`=全部，`__ungrouped__`=未分组，其他=分组名）；`limit` 0 或 >200 时回退 50；返回 `{items,total}` |
| POST | `/api/articles` | `{title,body}` 创建草稿 → 201 Detail |
| GET | `/api/articles/{id}` | 读取 Detail（含 `body`） |
| PUT | `/api/articles/{id}` | 保存完整 Detail（`title,summary,author,status,group,preset_id,style,body`）；状态仅 `draft/published`，非法返回 400 |
| DELETE | `/api/articles/{id}` | 移入回收站，204 |
| PUT | `/api/articles/{id}/group` | `{group}` 设置单篇文章分组（空串=未分组，非空必须已存在）→ 200 Detail |
| GET | `/api/article-groups` | `{items: ArticleGroup[]}`（`id,name,created_at,count`，计数来自 `articles.group_name`） |
| POST | `/api/article-groups` | `{name}` → 201；重名 409，1-24 字，保留名称 `all`/`__ungrouped__` 不可用 |
| PUT | `/api/article-groups/{id}` | `{name}` 重命名分组，同步更新组内文章 front matter 与索引 |
| DELETE | `/api/article-groups/{id}` | 删除分组，组内文章回到未分组，204 |

`ArticleMeta`/`Detail` 字段：`id,title,summary,author,status,group,preset_id,style,word_count,created_at,updated_at`（Detail 另含 `body`）。

搜索规则：

- 查询长度 ≥3 字符：FTS5 trigram，`bm25` 相关性排序
- 查询 1-2 字符：`LIKE` 回退，匹配标题、摘要、ID 与正文
- 状态过滤、分组过滤可与搜索组合

## 5. 回收站

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/trash` | `{items: TrashItem[]}`（`id,title,summary,author,status,word_count,deleted_at`） |
| POST | `/api/trash/{id}/restore` | 恢复到文章库并重建索引；同名存在返回 409 |
| DELETE | `/api/trash/{id}` | 彻底删除，204 |

## 6. 图片库与分组

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/uploads` | 当前公众号图片：`{items: UploadItem[]}`，按上传时间倒序 |
| POST | `/api/uploads` | multipart：`file`（≤10MB）、可选 `group_id`、`keywords` → 201 UploadItem |
| PUT | `/api/uploads/{name}` | 修改可选字段：`display_name`（1-100 字）、`group_id`（空串取消分组）、`keywords`（≤200 字）；物理 URL 不变 |
| DELETE | `/api/uploads/{name}` | 删除文件与元数据，204 |
| POST | `/api/uploads/batch-delete` | `{names: string[]}`（自动去重，≤10000）→ `{deleted}` |
| POST | `/api/uploads/move` | `{names: string[], group_id}` → `{moved}`（不存在的文件忽略） |
| GET | `/api/upload-groups` | `{items: UploadGroup[]}`（`id,name,created_at,count`，计数来自 `upload_meta`） |
| POST | `/api/upload-groups` | `{name}` → 201；重名 409，1-24 字 |
| PUT | `/api/upload-groups/{id}` | `{name}` 重命名 |
| DELETE | `/api/upload-groups/{id}` | 删除分组，组内图片回到未分组，204 |

`UploadItem`：`name,url,display_name,group_id,keywords,size,created_at`。

静态访问（无需登录、GET/HEAD、不可变缓存）：

- `GET /uploads/<account_id>/<name>`，兼容旧地址 `/uploads/<name>`（回落默认公众号）
- `GET /avatars/<name>`

## 7. 样式方案（全局共享）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/presets` | `{items: Preset[]}` |
| POST | `/api/presets` | `{name,css,style}` → 201；`built_in` 始终由服务端设为 false |
| PUT | `/api/presets/{id}` | 更新；不存在 404；保留原 `built_in` 值 |
| DELETE | `/api/presets/{id}` | 内置方案不可删除（400） |

`Preset`：`id,name,css,style,built_in,created_at,updated_at`。

## 8. 全局设置

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/settings` | `Record<string, JSON>`（全局共享） |
| PUT | `/api/settings` | 合并写入：`{key: value}`，key 1-64 字符 |

## 9. 备份、导入与索引

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/backup` | 下载当前公众号备份 zip（流式、含 Content-Length；含文章与绘图，格式 `moge/2`） |
| POST | `/api/import` | 导入备份 zip；支持 multipart 字段 `archive` 或请求体直传 zip；可选 `restore_config=1`（表单字段或 query）才会用包内 `presets/settings` 替换全局配置，默认保持不变 |
| POST | `/api/reindex` | 重建当前公众号索引：`{articles,fts}` |

导入响应：`{imported_articles, article_total, imported_drawings, imported_drawing_ids, drawing_total, safety_backup, config_restored}`。

限制：压缩包 ≤512MB、解压总大小 ≤512MB、条目 ≤5000、单条目 ≤64MB；请求体在解析 multipart 前即受 `MaxBytesReader` 限制。

## 10. MCP 访问令牌

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/mcp-tokens` | `{items: Token[], scopes}` |
| POST | `/api/mcp-tokens` | `{name,scopes,account_ids,expires_in_days}` → 201 `{token,item}`；`token` 仅此一次返回；`account_ids` 省略/空默认 `["default"]`，`["*"]` 表示全部；请求中的公众号必须存在 |
| DELETE | `/api/mcp-tokens/{id}` | 吊销，204 |

`Token`：`id,name,prefix,scopes,account_ids,created_at,last_used_at?,expires_at?`。
`scopes`：`article:write`、`article:read`、`image:read`、`image:write`；`expires_in_days`：0（永不过期）或 1-3650。

## 11. 请求体大小参考

| 接口 | 上限 |
| --- | --- |
| JSON 接口（`decode`） | 32MB（`io.LimitReader`） |
| 图片上传 | 10MB（multipart 总请求额外 +2MB） |
| 头像上传 | 5MB（multipart 总请求额外 +1MB） |
| 备份导入 | 512MB zip（请求体额外 +16MB 边界） |
| MCP `/mcp` | 20MB |
| 绘图保存/创建 | 场景 JSON ≤32MB（请求体额外 +1MB 边界）；超限返回 413 |
| 绘图缩略图 | 8MB（PNG/WebP/JPEG） |

## 12. 绘图（Excalidraw）

全部接口位于登录后的 `requireAuth + withAccount` 分组，按 `X-Account-Id` 隔离公众号：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/drawings?q=&limit=&offset=` | 标题搜索分页列表，返回 `{items: DrawingMeta[], total}` |
| POST | `/api/drawings` | `{title?, scene?}` → 201 创建空白或导入绘图（场景可选，缺省为空画布） |
| GET | `/api/drawings/{id}` | `DrawingMeta + scene` |
| PUT | `/api/drawings/{id}` | `{title, scene, base_version}` 保存；版本不一致返回 409，成功后 `version+1` |
| PATCH | `/api/drawings/{id}` | `{title}` 仅重命名并递增版本，不读取/重写场景文件 |
| DELETE | `/api/drawings/{id}` | 移入回收站（场景/缩略图/元数据清单移入 `drawings-trash/`），204 |
| POST | `/api/drawings/{id}/duplicate` | 复制绘图（标题追加「副本」，缩略图一并复制），201 |
| GET | `/api/drawings/{id}/thumbnail` | 认证后读取缩略图（PNG/WebP/JPEG，`Cache-Control: private, no-store`） |
| PUT | `/api/drawings/{id}/thumbnail` | 上传缩略图字节，204 |
| GET | `/api/drawings/trash?q=&limit=&offset=` | 回收站列表，返回 `{items: DrawingTrashItem[], total}`；`DrawingTrashItem = DrawingMeta + deleted_at` |
| POST | `/api/drawings/{id}/restore` | 恢复回收站绘图，保留原 ID/版本/场景/缩略图；活动绘图已有同 ID 时返回 409 |
| DELETE | `/api/drawings/{id}/purge` | 彻底删除回收站绘图（场景/缩略图/元数据清单），204 |
| POST | `/api/drawings/trash/clear` | 清空回收站，返回 `{deleted: number}` |
| GET | `/api/drawings/{id}/versions` | 历史版本列表，返回 `{items: DrawingVersionMeta[], total}`，按版本倒序 |
| GET | `/api/drawings/{id}/versions/{version}` | 读取历史版本详情（元数据 + `scene`） |
| POST | `/api/drawings/{id}/versions/{version}/restore` | `{base_version}` 以历史版本创建新版本；当前场景先归档，冲突返回 409 |

`DrawingMeta`：`id,title,version,element_count,size_bytes,has_thumbnail,created_at,updated_at`。场景文件为 `data/accounts/<id>/drawings/<id>.excalidraw`，校验 `type="excalidraw"` 且 `elements` 为数组；空画布保存时清空缩略图。缩略图不作为公开静态目录暴露，前端通过 `apiFetch` 拉取 Blob。回收站文件存放在 `data/accounts/<id>/drawings-trash/`，不进入备份与安全快照；`Reindex()` 会按 `*.meta.json` 重建回收站索引。历史版本存放在 `data/accounts/<id>/drawings/.history/<id>/`，每个绘图最多保留最近 20 个版本，`DrawingVersionMeta`：`version,title,saved_at,size_bytes,element_count`；历史版本不进入备份。
