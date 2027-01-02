export type PreflightSeverity = 'error' | 'warning' | 'info'

export type PreflightIssue = {
  key: string
  severity: PreflightSeverity
  title: string
  detail: string
}

export type PreflightImage = {
  url: string
  host: string
  kind: 'internal' | 'external' | 'local' | 'data' | 'blob' | 'invalid'
}

export type PreflightResult = {
  issues: PreflightIssue[]
  images: PreflightImage[]
  externalImageUrls: string[]
}

const HOTLINK_HOSTS = [
  'feishucdn.com',
  'feishu.cn',
  'larksuitecdn.com',
  'larksuite.com',
  'zhimg.com',
  'zhihu.com',
  'byteimg.com',
  'toutiaoimg.com',
  'pstatp.com',
  'douyinpic.com',
  'ixigua.com',
  'snssdk.com',
  'sinaimg.cn',
  'hdslb.com',
  'weibo.com',
  'bilibili.com',
  'csdnimg.cn',
  'juejin.cn',
  'xhscdn.com',
  'xiaohongshu.com',
  'doubanio.com',
  'meitudata.com',
]

function isHotlinkHost(host: string): boolean {
  return HOTLINK_HOSTS.some((item) => host === item || host.endsWith(`.${item}`))
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function classifyImageUrl(raw: string): PreflightImage {
  const url = raw.trim()
  if (!url) return { url, host: '', kind: 'invalid' }
  if (url.startsWith('/uploads/')) return { url, host: '', kind: 'internal' }
  if (/^blob:/i.test(url)) return { url, host: '', kind: 'blob' }
  if (/^data:/i.test(url)) return { url, host: '', kind: 'data' }
  if (/^file:/i.test(url)) return { url, host: '', kind: 'local' }
  if (!/^https?:\/\//i.test(url)) return { url, host: '', kind: 'local' }
  const host = hostOf(url)
  if (!host) return { url, host: '', kind: 'invalid' }
  if (/^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?)$/i.test(host)) {
    return { url, host, kind: 'local' }
  }
  return { url, host, kind: 'external' }
}

function extractImages(source: string): string[] {
  const urls: string[] = []
  const add = (raw: string) => {
    const url = raw.trim().replace(/^<|>$/g, '')
    if (url && !urls.includes(url)) urls.push(url)
  }
  // Markdown 图片 ![alt](url "title") 与 ![alt](<url>)
  const mdImage = /!\[[^\]]*\]\(\s*(<[^>]+>|[^\s)]+)(?:\s+["'][^"']*["'])?\s*\)/g
  let match: RegExpExecArray | null
  while ((match = mdImage.exec(source)) !== null) add(match[1])
  // 原始 HTML <img src="...">
  const htmlImage = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi
  while ((match = htmlImage.exec(source)) !== null) add(match[1] ?? match[2] ?? match[3] ?? '')
  return urls
}

function tableColumnCounts(source: string): number[] {
  const lines = source.split(/\r?\n/)
  const counts: number[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line.includes('|')) continue
    const next = (lines[i + 1] || '').trim()
    if (!/^\s*\|?\s*:?-{3,}/.test(next)) continue
    const cells = line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())
    if (cells.length > 0) counts.push(cells.length)
  }
  return counts
}

function externalLinkCount(source: string): number {
  const linkRe = /(?<!!)\[[^\]]*\]\(\s*(https?:\/\/[^\s)]+)(?:\s+["'][^"']*["'])?\s*\)/gi
  let count = 0
  let match: RegExpExecArray | null
  while ((match = linkRe.exec(source)) !== null) count++
  return count
}

export function analyzeArticle(
  source: string,
  options: { backgroundImage?: string; citeStatus?: boolean } = {}
): PreflightResult {
  const issues: PreflightIssue[] = []
  const images = extractImages(source).map(classifyImageUrl)
  const externalImageUrls = images
    .filter((image) => image.kind === 'external')
    .map((image) => image.url)

  const localImages = images.filter(
    (image) => image.kind === 'local' || image.kind === 'blob' || image.kind === 'data'
  )
  if (localImages.length > 0) {
    issues.push({
      key: 'local-images',
      severity: 'error',
      title: `${localImages.length} 张图片不是可公网访问的地址`,
      detail:
        'base64 / blob / 相对路径 / 本机地址图片无法被公众号服务器读取；请先上传到墨格图片库或公众号素材库。',
    })
  }
  if (images.some((image) => image.kind === 'invalid')) {
    issues.push({
      key: 'invalid-images',
      severity: 'error',
      title: '存在缺少地址或无法解析的图片',
      detail: '请检查 Markdown 图片语法或 HTML <img> 的 src。',
    })
  }

  const externalHosts = Array.from(
    new Set(
      images
        .filter((image) => image.kind === 'external')
        .map((image) => image.host)
        .filter(Boolean)
    )
  )
  const hotlinkHosts = externalHosts.filter(isHotlinkHost)
  if (hotlinkHosts.length > 0) {
    issues.push({
      key: 'hotlink-images',
      severity: 'warning',
      title: `外链图片来自可能防盗链的图床：${hotlinkHosts.join('、')}`,
      detail: '公众号转存外链图片时可能失败，建议上传到墨格图片库或公众号素材库。',
    })
  }
  const riskyHosts = externalHosts.filter(
    (host) => !isHotlinkHost(host) && /(githubusercontent|github\.com|jsdelivr\.net)$/i.test(host)
  )
  if (riskyHosts.length > 0) {
    issues.push({
      key: 'unstable-images',
      severity: 'warning',
      title: `外链图片来自国内访问可能不稳定的域名：${riskyHosts.join('、')}`,
      detail: '公众号服务器可能无法及时拉取，粘贴后请逐张核对图片是否显示。',
    })
  }
  if (externalHosts.length > hotlinkHosts.length + riskyHosts.length) {
    issues.push({
      key: 'external-images',
      severity: 'info',
      title: `正文包含 ${images.filter((image) => image.kind === 'external').length} 张外链图片`,
      detail: '外链图片由公众号服务器转存，若源站有防盗链或需要登录，粘贴后可能裂图。',
    })
  }

  const tableCols = tableColumnCounts(source)
  const wideTables = tableCols.filter((count) => count > 3)
  if (wideTables.length > 0) {
    issues.push({
      key: 'wide-table',
      severity: 'warning',
      title: `有 ${wideTables.length} 个表格超过 3 列（最多 ${Math.max(...wideTables)} 列）`,
      detail: '手机端预览可能较窄或折行严重，建议精简列数或在手机预览中确认。',
    })
  }

  const links = externalLinkCount(source)
  if (links > 0 && !options.citeStatus) {
    issues.push({
      key: 'external-links',
      severity: 'info',
      title: `正文包含 ${links} 个外部链接`,
      detail: '公众号正文中的外链可能不可点击；可考虑开启引用模式转为文末参考资料。',
    })
  }

  if (options.backgroundImage && /^https?:\/\//i.test(options.backgroundImage.trim())) {
    issues.push({
      key: 'background-image',
      severity: 'warning',
      title: '页面背景使用了外链图片',
      detail: '公众号编辑器对 background-image 支持不稳定，粘贴后请核对；需要完全保真可导出 HTML。',
    })
  }

  return { issues, images, externalImageUrls }
}
