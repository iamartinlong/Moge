export type BackgroundPatternId = 'none' | 'grid' | 'dots' | 'lines' | 'paper' | 'warm' | 'mist'

export type BackgroundPatternOption = {
  id: BackgroundPatternId
  label: string
  swatch: string
  style?: string
}

export const BACKGROUND_PATTERNS: BackgroundPatternOption[] = [
  { id: 'none', label: '无', swatch: '#ffffff' },
  {
    id: 'grid',
    label: '细网格',
    swatch: '#ffffff',
    style:
      'background-color:#ffffff;background-image:linear-gradient(#e7ecea 1px,transparent 1px),linear-gradient(90deg,#e7ecea 1px,transparent 1px);background-size:24px 24px;',
  },
  {
    id: 'dots',
    label: '点阵',
    swatch: '#ffffff',
    style:
      'background-color:#ffffff;background-image:radial-gradient(circle,rgba(15,23,42,0.14) 1px,transparent 1.2px);background-size:20px 20px;',
  },
  {
    id: 'lines',
    label: '横线纸',
    swatch: '#ffffff',
    style:
      'background-color:#ffffff;background-image:repeating-linear-gradient(0deg,rgba(15,23,42,0.07) 0px,rgba(15,23,42,0.07) 1px,transparent 1px,transparent 24px);',
  },
  {
    id: 'paper',
    label: '纸纹',
    swatch: '#fffdf9',
    style:
      'background-color:#fffdf9;background-image:radial-gradient(circle at 18% 22%,rgba(160,140,100,0.055),transparent 42%),radial-gradient(circle at 82% 72%,rgba(160,140,100,0.045),transparent 48%);background-size:cover;',
  },
  {
    id: 'warm',
    label: '暖色渐变',
    swatch: '#fbf4e9',
    style:
      'background-color:#fffdf9;background-image:linear-gradient(180deg,#fffdf9 0%,#fbf4e9 100%);',
  },
  {
    id: 'mist',
    label: '雾蓝渐变',
    swatch: '#f2f8fb',
    style:
      'background-color:#ffffff;background-image:linear-gradient(180deg,#ffffff 0%,#f2f8fb 100%);',
  },
]

export function backgroundPatternStyle(id?: string): string {
  if (!id || id === 'none') return ''
  return BACKGROUND_PATTERNS.find((item) => item.id === id)?.style || ''
}
