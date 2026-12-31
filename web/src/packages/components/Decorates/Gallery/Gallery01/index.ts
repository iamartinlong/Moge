import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml } from '@/packages/helpers'

type GalleryMode = 'swipe' | 'vertical'

type GalleryImage = { alt: string; url: string }

function parseGallery(text: string): { mode: GalleryMode; images: GalleryImage[] } {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  let mode: GalleryMode = 'swipe'
  const images: GalleryImage[] = []
  for (const line of lines) {
    const modeMatch = /^(?:mode\s*[:：]\s*)?(swipe|vertical|滑动|竖排)$/i.exec(line)
    if (modeMatch) {
      mode = /vertical|竖排/i.test(modeMatch[1]) ? 'vertical' : 'swipe'
      continue
    }
    const md = /^!\[([^\]]*)\]\(\s*(<[^>]+>|[^\s)]+)(?:\s+["'][^"']*["'])?\s*\)$/.exec(line)
    if (md) {
      const url = md[2].replace(/^<|>$/g, '').trim()
      if (/^(https?:\/\/|\/uploads\/)/i.test(url)) {
        images.push({ alt: md[1] || '', url })
      }
      continue
    }
    const html = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(line)
    if (html) {
      const url = (html[1] ?? html[2] ?? html[3] ?? '').trim()
      if (/^(https?:\/\/|\/uploads\/)/i.test(url)) {
        images.push({ alt: '', url })
      }
    }
  }
  return { mode, images }
}

export const Gallery01Config: FenceComponent = {
  fence: true,
  key: 'Gallery01',
  title: '图片画廊',
  category: ChatCategoryEnum.GALLERY,
  categoryName: ChatCategoryEnumName.GALLERY,
  package: PackagesCategoryEnum.DECORATES,
  keywords: ['画廊', '轮播', '多图', '滑动', 'gallery'],
  insert:
    '```Gallery01\nmode: swipe\n![示例图片 1](/uploads/example/gallery-1.jpg)\n![示例图片 2](/uploads/example/gallery-2.jpg)\n```',
  styles: {
    wrap: {
      margin: '20px 0',
    },
    hint: {
      margin: '0 0 8px',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#8a8094',
      'text-align': 'center',
      'letter-spacing': '0.5px',
    },
    track: {
      display: 'flex',
      'flex-wrap': 'nowrap',
      'overflow-x': 'auto',
      'overflow-y': 'hidden',
      '-webkit-overflow-scrolling': 'touch',
      'scroll-snap-type': 'x mandatory',
      'scrollbar-width': 'none',
      '-ms-overflow-style': 'none',
      padding: '0 0 4px',
    },
    index: {
      display: 'block',
      margin: '8px 0 0',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#91859d',
      'text-align': 'center',
      'letter-spacing': '0.5px',
    },
    slide: {
      flex: '0 0 100%',
      'min-width': '100%',
      'box-sizing': 'border-box',
      'scroll-snap-align': 'start',
    },
    item: {
      margin: '12px 0',
    },
    img: {
      width: '100%',
      height: 'auto',
      display: 'block',
      'border-radius': '4px',
      'box-sizing': 'border-box',
    },
    empty: {
      margin: '16px 0',
      padding: '12px',
      border: '1px dashed var(--md-primary-color)',
      'border-radius': '6px',
      color: '#7c8a86',
      'font-size': '13px',
      'text-align': 'center',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { mode, images } = parseGallery(text)
    if (!images.length) {
      return `<section data-name="${key}" style="${style('empty')}">图片画廊：请在围栏内添加至少两张 Markdown 图片</section>`
    }
    const total = images.length
    if (mode === 'vertical') {
      const items = images
        .map(
          (image, index) =>
            `<section style="${style('item')}"><img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.alt)}" style="${style('img')}" /><p style="${style('index')}">${index + 1} / ${total}</p></section>`
        )
        .join('')
      return `<section data-name="${key}" style="${style('wrap')}">${items}</section>`
    }
    const hint =
      total > 1
        ? `<section style="${style('hint')}">左右滑动查看全部 ${total} 张图片</section>`
        : ''
    const slides = images
      .map(
        (image, index) =>
          `<section style="${style('slide')}"><img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.alt)}" style="${style('img')}" /><p style="${style('index')}">‹ ${index + 1} / ${total} ›</p></section>`
      )
      .join('')
    return `<section data-name="${key}" style="${style('wrap')}">${hint}<section class="moge-gallery-track" style="${style('track')}">${slides}</section></section>`
  },
}
