import type { ThemeKey } from '@/stores/editor'
import { fontFamilyOptions, fontSizeOptions, legendOptions } from './style'

export type CuratedStylePreset = {
  id: string
  name: string
  desc: string
  theme: ThemeKey
  color: string
  fontSize: string
  fontFamily: string
  isUseIndent: boolean
  legend: string
}

const sans = fontFamilyOptions[0].value
const serif = fontFamilyOptions[1].value
const size14 = fontSizeOptions[2].value
const size15 = fontSizeOptions[3].value
const legendAlt = legendOptions[3].value

export const CURATED_STYLE_PRESETS: CuratedStylePreset[] = [
  {
    id: 'moge-default',
    name: '墨格原生',
    desc: '清晰耐读，适合大多数公众号文章',
    theme: 'default',
    color: '#0f766e',
    fontSize: size15,
    fontFamily: sans,
    isUseIndent: false,
    legend: legendAlt,
  },
  {
    id: 'warm-column',
    name: '暖纸专栏',
    desc: '衬线正文与首行缩进，适合随笔与故事',
    theme: 'grace',
    color: '#a05e42',
    fontSize: size15,
    fontFamily: serif,
    isUseIndent: true,
    legend: legendAlt,
  },
  {
    id: 'mist-column',
    name: '雾蓝专栏',
    desc: '冷静理性，适合行业分析与教程',
    theme: 'default',
    color: '#4a7c9b',
    fontSize: size15,
    fontFamily: sans,
    isUseIndent: false,
    legend: legendAlt,
  },
  {
    id: 'minimal-list',
    name: '极简清单',
    desc: '紧凑克制，适合清单与观点短文',
    theme: 'classify',
    color: '#333333',
    fontSize: size14,
    fontFamily: sans,
    isUseIndent: false,
    legend: legendAlt,
  },
  {
    id: 'fresh-notes',
    name: '清新手记',
    desc: '绿色点缀，适合教程、测评与工具盘点',
    theme: 'green',
    color: '#059669',
    fontSize: size15,
    fontFamily: sans,
    isUseIndent: false,
    legend: legendAlt,
  },
  {
    id: 'editorial-red',
    name: '朱栏社论',
    desc: '红色强调，适合观点与深度内容',
    theme: 'fashion',
    color: '#b23a2e',
    fontSize: size15,
    fontFamily: serif,
    isUseIndent: false,
    legend: legendAlt,
  },
]
