import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

function parseProfile(text: string) {
  const data = { name: '', avatar: '', role: '', bio: '', tags: [] as string[], note: '', link: '' }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const match = /^(name|avatar|role|bio|tags|note|link)\s*[:：]\s*(.*)$/i.exec(line)
    if (!match) continue
    const key = match[1].toLowerCase()
    const value = match[2].trim()
    if (key === 'tags') {
      data.tags = value
        .split('|')
        .map((tag) => tag.trim())
        .filter(Boolean)
    } else if (
      key === 'name' ||
      key === 'avatar' ||
      key === 'role' ||
      key === 'bio' ||
      key === 'note' ||
      key === 'link'
    ) {
      data[key] = value
    }
  }
  return data
}

export const Profile01Config: FenceComponent = {
  fence: true,
  key: 'Profile01',
  title: '作者名片',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['作者', '名片', '个人简介', 'profile', 'about', '主页'],
  insert:
    '```Profile01\nname: 极客旅程\navatar: 极客\nrole: 独立开发者 / 内容产品\nbio: 长期写 AI 工具、内容系统和产品增长，关注怎么把复杂工作流做成可复用资产。\ntags: AI 工具 | 内容系统 | 独立产品\nnote: 关注我，持续看产品和内容系统的真实打磨过程\nlink: md2wechat.com\n```',
  styles: {
    wrap: {
      margin: '24px 0',
      padding: '16px',
      'border-radius': '12px',
      'background-color': '#fbf7f4',
      border: '1px solid #eedfd6',
      'box-sizing': 'border-box',
    },
    head: {
      display: 'flex',
      'align-items': 'center',
    },
    avatar: {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      flex: '0 0 44px',
      width: '44px',
      height: '44px',
      'border-radius': '12px',
      'background-color': 'var(--md-primary-color)',
      color: '#ffffff',
      'font-size': '13px',
      'font-weight': '700',
      'line-height': '1',
      'box-sizing': 'border-box',
      overflow: 'hidden',
    },
    name: {
      'font-size': '16px',
      'font-weight': '700',
      'line-height': '1.5',
      color: '#1f2d29',
    },
    role: {
      margin: '2px 0 0',
      'font-size': '12px',
      'line-height': '1.5',
      color: '#7c8a86',
    },
    bio: {
      margin: '12px 0 0',
      'font-size': '13px',
      'line-height': '1.8',
      color: '#35433f',
    },
    tags: {
      margin: '10px 0 0',
      'line-height': '2.2',
    },
    tag: {
      display: 'inline-block',
      margin: '0 8px 8px 0',
      padding: '2px 9px',
      'border-radius': '999px',
      'font-size': '11px',
      'line-height': '1.7',
      'background-color': '#ffffff',
      border: '1px solid #e8d6cb',
      color: 'var(--md-primary-color)',
    },
    note: {
      margin: '12px 0 0',
      padding: '10px 0 0',
      'border-top': '1px solid #efe0d6',
      'font-size': '12px',
      'line-height': '1.8',
      color: '#62736d',
    },
    link: {
      display: 'inline-block',
      margin: '10px 0 0',
      padding: '3px 10px',
      'border-radius': '999px',
      'font-size': '12px',
      'line-height': '1.7',
      'background-color': '#ffffff',
      border: '1px solid #e5d6cc',
      color: '#62736d',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const data = parseProfile(text)
    if (!data.name && !data.bio) {
      return `<section data-name="${key}" style="${style('wrap')}">作者名片：请填写 name / role / bio / tags / note / link</section>`
    }
    const avatarText = data.avatar || Array.from(data.name).slice(0, 2).join('') || '作者'
    const isImage = /^https?:\/\//i.test(avatarText)
    const avatar = isImage
      ? `<img src="${escapeHtml(avatarText)}" alt="${escapeHtml(data.name)}" style="width:100%;height:100%;object-fit:cover;display:block;" />`
      : escapeHtml(Array.from(avatarText).slice(0, 2).join(''))
    const tags = data.tags
      .map((tag) => `<span style="${style('tag')}">${escapeHtml(tag)}</span>`)
      .join('')
    return `<section data-name="${key}" style="${style('wrap')}"><section style="${style('head')}"><section style="${style('avatar')}">${avatar}</section><section style="min-width:0;padding-left:10px;"><div style="${style('name')}">${escapeHtml(data.name)}</div>${data.role ? `<p style="${style('role')}">${escapeHtml(data.role)}</p>` : ''}</section></section>${data.bio ? `<p style="${style('bio')}">${escapeHtml(data.bio)}</p>` : ''}${tags ? `<section style="${style('tags')}">${tags}</section>` : ''}${data.note ? `<p style="${style('note')}">${escapeHtml(data.note)}</p>` : ''}${data.link ? `<span style="${style('link')}">${escapeHtml(data.link)}</span>` : ''}</section>`
  },
}
