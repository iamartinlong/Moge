export interface User {
  id: string
  username: string
  created_at: string
}

export interface ArticleMeta {
  id: string
  title: string
  summary: string
  author: string
  status: string
  group: string
  preset_id: string
  style: Record<string, any>
  word_count: number
  created_at: string
  updated_at: string
}

export interface ArticleDetail extends ArticleMeta {
  body: string
}

export interface ArticleListResult {
  items: ArticleMeta[]
  total: number
}

export interface ArticleGroup {
  id: string
  name: string
  created_at: string
  count: number
}

export interface Preset {
  id: string
  name: string
  css: string
  style: Record<string, any>
  built_in: boolean
  created_at: string
  updated_at: string
}

export interface DashboardData {
  total: number
  drafts: number
  published: number
  updated_last_7d: number
  presets: number
  recent: ArticleMeta[]
  trend: { date: string; count: number }[]
}

export interface Account {
  id: string
  name: string
  description: string
  color: string
  avatar: string
  created_at: string
  updated_at: string
  article_count: number
}

export interface AccountInput {
  name: string
  description: string
  color: string
  avatar: string
}

export interface McpToken {
  id: string
  name: string
  prefix: string
  scopes: string[]
  account_ids: string[]
  created_at: string
  last_used_at?: string
  expires_at?: string
}

export interface AuthResponse {
  user: User
  token: string
  expires_at: string
}

export interface HealthInfo {
  status: string
  version: string
  articles: number
  fts: boolean
  spa_served: boolean
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}

interface RequestOptions extends RequestInit {
  skipUnauthorizedEvent?: boolean
  /** 显式指定公众号，用于全屏编辑器等可能跨标签页切换账号的场景。 */
  accountId?: string
}

const ACTIVE_ACCOUNT_KEY = 'moge-account-id'
let activeAccountId =
  typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_ACCOUNT_KEY) || '' : ''

/** 由账号 Store 同步当前公众号，供 apiFetch 统一注入 X-Account-Id 请求头。 */
export function setApiAccountId(id: string) {
  activeAccountId = id
}

export function getApiAccountId() {
  return activeAccountId
}

function needsAccountHeader(url: string) {
  if (!url.startsWith('/api/')) return false
  if (
    url.startsWith('/api/auth/') ||
    url.startsWith('/api/accounts') ||
    url.startsWith('/api/health')
  )
    return false
  return true
}

export async function apiFetch<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const { skipUnauthorizedEvent, accountId, ...init } = options
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (url.startsWith('/api/') && accountId && !headers.has('X-Account-Id')) {
    headers.set('X-Account-Id', accountId)
  }
  if (activeAccountId && needsAccountHeader(url) && !headers.has('X-Account-Id')) {
    headers.set('X-Account-Id', activeAccountId)
  }
  let res: Response
  try {
    res = await fetch(url, { credentials: 'same-origin', ...init, headers })
  } catch {
    throw new ApiError(0, '无法连接本机服务，请确认后端已启动')
  }
  if (res.status === 401 && !skipUnauthorizedEvent) {
    window.dispatchEvent(new CustomEvent('moge:unauthorized'))
  }
  if (res.status === 204) {
    return undefined as T
  }
  const contentType = res.headers.get('Content-Type') || ''
  if (!res.ok) {
    let message = `服务返回 ${res.status}`
    if (contentType.includes('application/json')) {
      try {
        const data = await res.json()
        if (data?.error) message = data.error
      } catch {
        /* ignore */
      }
    }
    throw new ApiError(res.status, message)
  }
  if (contentType.includes('application/json')) {
    return (await res.json()) as T
  }
  return (await res.blob()) as T
}

export const apiErrorText = (e: unknown) =>
  e instanceof Error ? e.message : '操作失败，请稍后重试'

// ---- 认证 ----
export const apiAuthStatus = () =>
  apiFetch<{ initialized: boolean; username?: string }>('/api/auth/status')

export const apiAuthSetup = (username: string, password: string) =>
  apiFetch<AuthResponse>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
    skipUnauthorizedEvent: true,
  })

export const apiAuthLogin = (username: string, password: string) =>
  apiFetch<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
    skipUnauthorizedEvent: true,
  })

export const apiAuthLogout = () =>
  apiFetch<void>('/api/auth/logout', { method: 'POST', skipUnauthorizedEvent: true })

export const apiAuthMe = () =>
  apiFetch<{ user: User }>('/api/auth/me', { skipUnauthorizedEvent: true })

export const apiChangePassword = (current_password: string, new_password: string) =>
  apiFetch<AuthResponse>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ current_password, new_password }),
  })

// ---- 公众号 ----
export const apiListAccounts = () =>
  apiFetch<{ items: Account[] }>('/api/accounts').then((r) => r.items ?? [])

export const apiCreateAccount = (input: AccountInput) =>
  apiFetch<Account>('/api/accounts', { method: 'POST', body: JSON.stringify(input) })

export const apiUpdateAccount = (id: string, input: AccountInput) =>
  apiFetch<Account>(`/api/accounts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })

export const apiDeleteAccount = (id: string) =>
  apiFetch<void>(`/api/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' })

export const apiUploadAccountAvatar = (id: string, file: File | Blob) => {
  const form = new FormData()
  form.append('file', file, file instanceof File ? file.name : 'avatar.png')
  return apiFetch<Account>(`/api/accounts/${encodeURIComponent(id)}/avatar`, {
    method: 'POST',
    body: form,
  })
}

// ---- 概览 ----
export const apiDashboard = () => apiFetch<DashboardData>('/api/dashboard')

// ---- 文章 ----
export const apiListArticles = (q = '', limit = 20, offset = 0, status = '', group = '') =>
  apiFetch<ArticleListResult>(
    `/api/articles?q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}` +
      (status ? `&status=${encodeURIComponent(status)}` : '') +
      (group ? `&group=${encodeURIComponent(group)}` : '')
  )

export const apiGetArticle = (id: string) => apiFetch<ArticleDetail>(`/api/articles/${id}`)

export const apiCreateArticle = (title: string, body: string) =>
  apiFetch<ArticleDetail>('/api/articles', {
    method: 'POST',
    body: JSON.stringify({ title, body }),
  })

export const apiSaveArticle = (detail: ArticleDetail) =>
  apiFetch<ArticleDetail>(`/api/articles/${detail.id}`, {
    method: 'PUT',
    body: JSON.stringify(detail),
  })

export const apiDeleteArticle = (id: string) =>
  apiFetch<void>(`/api/articles/${id}`, { method: 'DELETE' })

export const apiSetArticleGroup = (id: string, group: string) =>
  apiFetch<ArticleDetail>(`/api/articles/${id}/group`, {
    method: 'PUT',
    body: JSON.stringify({ group }),
  })

export const apiListArticleGroups = () =>
  apiFetch<{ items: ArticleGroup[] }>('/api/article-groups').then((r) => r.items ?? [])

export const apiCreateArticleGroup = (name: string) =>
  apiFetch<ArticleGroup>('/api/article-groups', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })

export const apiRenameArticleGroup = (id: string, name: string) =>
  apiFetch<ArticleGroup>(`/api/article-groups/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  })

export const apiDeleteArticleGroup = (id: string) =>
  apiFetch<void>(`/api/article-groups/${id}`, { method: 'DELETE' })

// ---- 样式方案 ----
export const apiListPresets = () =>
  apiFetch<{ items: Preset[] }>('/api/presets').then((r) => r.items ?? [])

export const apiCreatePreset = (preset: {
  name: string
  css: string
  style?: Record<string, any>
}) =>
  apiFetch<Preset>('/api/presets', {
    method: 'POST',
    body: JSON.stringify({ style: {}, ...preset }),
  })

export const apiUpdatePreset = (id: string, preset: Partial<Preset> & { name: string }) =>
  apiFetch<Preset>(`/api/presets/${id}`, {
    method: 'PUT',
    body: JSON.stringify(preset),
  })

export const apiDeletePreset = (id: string) =>
  apiFetch<void>(`/api/presets/${id}`, { method: 'DELETE' })

// ---- 设置 / 系统 ----
export const apiGetSettings = () => apiFetch<Record<string, any>>('/api/settings')

export const apiPutSettings = (map: Record<string, any>) =>
  apiFetch<Record<string, any>>('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(map),
  })

export const apiReindex = () =>
  apiFetch<{ articles: number; fts: boolean }>('/api/reindex', { method: 'POST' })

export const apiHealth = () => apiFetch<HealthInfo>('/api/health')

export const apiDownloadBackup = () =>
  apiFetch<Blob>('/api/backup', { headers: { Accept: 'application/zip' } })

export const apiImportBackup = (file: File | Blob, restoreConfig = false) => {
  const form = new FormData()
  form.append('archive', file, 'backup.zip')
  if (restoreConfig) form.append('restore_config', '1')
  return apiFetch<{
    imported_articles: number
    article_total: number
    imported_drawings?: number
    imported_drawing_ids?: string[]
    drawing_total?: number
    safety_backup: string
    config_restored?: boolean
  }>('/api/import', { method: 'POST', body: form })
}

// ---- 绘图 ----
export interface DrawingMeta {
  id: string
  title: string
  version: number
  element_count: number
  size_bytes: number
  has_thumbnail: boolean
  created_at: string
  updated_at: string
}

export interface DrawingScene {
  type: string
  version?: number
  source?: string
  elements?: any[]
  appState?: Record<string, any>
  files?: Record<string, any>
  [key: string]: any
}

export interface DrawingDetail extends DrawingMeta {
  scene: DrawingScene
}

export interface DrawingTrashItem extends DrawingMeta {
  deleted_at: string
}

export interface DrawingVersionMeta {
  version: number
  title: string
  saved_at: string
  size_bytes: number
  element_count: number
}

export interface DrawingVersionDetail extends DrawingVersionMeta {
  scene: DrawingScene
}

export const apiListDrawings = (
  params: { q?: string; limit?: number; offset?: number } = {},
  accountId?: string
) => {
  const search = new URLSearchParams()
  if (params.q) search.set('q', params.q)
  search.set('limit', String(params.limit ?? 12))
  search.set('offset', String(params.offset ?? 0))
  return apiFetch<{ items: DrawingMeta[]; total: number }>(`/api/drawings?${search.toString()}`, {
    accountId,
  })
}

export const apiGetDrawing = (id: string, accountId?: string) =>
  apiFetch<DrawingDetail>(`/api/drawings/${encodeURIComponent(id)}`, { accountId })

export const apiCreateDrawing = (
  input: { title?: string; scene?: DrawingScene },
  accountId?: string
) =>
  apiFetch<DrawingDetail>('/api/drawings', {
    method: 'POST',
    body: JSON.stringify(input),
    accountId,
  })

export const apiSaveDrawing = (
  id: string,
  input: { title: string; scene: DrawingScene; base_version: number },
  accountId?: string
) =>
  apiFetch<DrawingDetail>(`/api/drawings/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
    accountId,
  })

export const apiRenameDrawing = (id: string, title: string, accountId?: string) =>
  apiFetch<DrawingMeta>(`/api/drawings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
    accountId,
  })

export const apiDeleteDrawing = (id: string, accountId?: string) =>
  apiFetch<void>(`/api/drawings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    accountId,
  })

export const apiListDrawingTrash = (
  params: { q?: string; limit?: number; offset?: number } = {},
  accountId?: string
) => {
  const search = new URLSearchParams()
  if (params.q) search.set('q', params.q)
  search.set('limit', String(params.limit ?? 12))
  search.set('offset', String(params.offset ?? 0))
  return apiFetch<{ items: DrawingTrashItem[]; total: number }>(
    `/api/drawings/trash?${search.toString()}`,
    { accountId }
  )
}

export const apiRestoreDrawing = (id: string, accountId?: string) =>
  apiFetch<DrawingMeta>(`/api/drawings/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    accountId,
  })

export const apiPurgeDrawing = (id: string, accountId?: string) =>
  apiFetch<void>(`/api/drawings/${encodeURIComponent(id)}/purge`, {
    method: 'DELETE',
    accountId,
  })

export const apiClearDrawingTrash = (accountId?: string) =>
  apiFetch<{ deleted: number }>('/api/drawings/trash/clear', {
    method: 'POST',
    accountId,
  })

export const apiListDrawingVersions = (id: string, accountId?: string) =>
  apiFetch<{ items: DrawingVersionMeta[]; total: number }>(
    `/api/drawings/${encodeURIComponent(id)}/versions`,
    { accountId }
  )

export const apiGetDrawingVersion = (id: string, version: number, accountId?: string) =>
  apiFetch<DrawingVersionDetail>(`/api/drawings/${encodeURIComponent(id)}/versions/${version}`, {
    accountId,
  })

export const apiRestoreDrawingVersion = (
  id: string,
  version: number,
  baseVersion: number,
  accountId?: string
) =>
  apiFetch<DrawingDetail>(`/api/drawings/${encodeURIComponent(id)}/versions/${version}/restore`, {
    method: 'POST',
    body: JSON.stringify({ base_version: baseVersion }),
    accountId,
  })

export const apiDuplicateDrawing = (id: string, accountId?: string) =>
  apiFetch<DrawingDetail>(`/api/drawings/${encodeURIComponent(id)}/duplicate`, {
    method: 'POST',
    accountId,
  })

export const apiGetDrawingThumbnail = (id: string, accountId?: string) =>
  apiFetch<Blob>(`/api/drawings/${encodeURIComponent(id)}/thumbnail`, {
    accountId,
  })

export const apiSaveDrawingThumbnail = (id: string, blob: Blob, accountId?: string) =>
  apiFetch<void>(`/api/drawings/${encodeURIComponent(id)}/thumbnail`, {
    method: 'PUT',
    body: blob,
    headers: { 'Content-Type': blob.type || 'image/png' },
    accountId,
  })

// ---- MCP 访问令牌 ----
export const apiListMcpTokens = () =>
  apiFetch<{ items: McpToken[]; scopes: string[] }>('/api/mcp-tokens')

export const apiCreateMcpToken = (input: {
  name: string
  scopes: string[]
  account_ids: string[]
  expires_in_days: number
}) =>
  apiFetch<{ token: string; item: McpToken }>('/api/mcp-tokens', {
    method: 'POST',
    body: JSON.stringify(input),
  })

export const apiDeleteMcpToken = (id: string) =>
  apiFetch<void>(`/api/mcp-tokens/${id}`, { method: 'DELETE' })

// ---- 回收站 ----
export interface TrashItem {
  id: string
  title: string
  summary: string
  author: string
  status: string
  word_count: number
  deleted_at: string
}

export const apiListTrash = () => apiFetch<{ items: TrashItem[] }>('/api/trash')

export const apiRestoreTrash = (id: string) =>
  apiFetch<ArticleDetail>(`/api/trash/${id}/restore`, { method: 'POST' })

export const apiPurgeTrash = (id: string) =>
  apiFetch<void>(`/api/trash/${id}`, { method: 'DELETE' })

// ---- 素材 / 图片库 ----
export interface UploadItem {
  name: string
  url: string
  display_name: string
  group_id: string
  keywords: string
  size: number
  created_at: string
}

export interface UploadGroup {
  id: string
  name: string
  created_at: string
  count: number
}

export const apiListUploads = () => apiFetch<{ items: UploadItem[] }>('/api/uploads')

export const apiUploadImage = (file: File, groupId = '', keywords = '', accountId?: string) => {
  const form = new FormData()
  form.append('file', file, file.name)
  if (groupId) form.append('group_id', groupId)
  if (keywords) form.append('keywords', keywords)
  return apiFetch<UploadItem>('/api/uploads', { method: 'POST', body: form, accountId })
}

export const apiUpdateUpload = (
  name: string,
  patch: { display_name?: string; group_id?: string; keywords?: string }
) =>
  apiFetch<UploadItem>(`/api/uploads/${encodeURIComponent(name)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  })

export const apiDeleteUpload = (name: string) =>
  apiFetch<void>(`/api/uploads/${encodeURIComponent(name)}`, { method: 'DELETE' })

export const apiBatchDeleteUploads = (names: string[]) =>
  apiFetch<{ deleted: number }>('/api/uploads/batch-delete', {
    method: 'POST',
    body: JSON.stringify({ names }),
  })

export const apiMoveUploads = (names: string[], groupId: string) =>
  apiFetch<{ moved: number }>('/api/uploads/move', {
    method: 'POST',
    body: JSON.stringify({ names, group_id: groupId }),
  })

export const apiListUploadGroups = (accountId?: string) =>
  apiFetch<{ items: UploadGroup[] }>('/api/upload-groups', { accountId }).then((r) => r.items ?? [])

export const apiCreateUploadGroup = (name: string) =>
  apiFetch<UploadGroup>('/api/upload-groups', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })

export const apiRenameUploadGroup = (id: string, name: string) =>
  apiFetch<UploadGroup>(`/api/upload-groups/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  })

export const apiDeleteUploadGroup = (id: string) =>
  apiFetch<void>(`/api/upload-groups/${encodeURIComponent(id)}`, { method: 'DELETE' })
