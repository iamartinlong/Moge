import type { InitializeConfig } from 'mermaid'

export interface MermaidThemeOptions {
  theme?: string
  primaryColor?: string
  fontFamily?: string
  fontSize?: string
}

interface RGB {
  r: number
  g: number
  b: number
}

interface VariantSpec {
  fillWhiteMix: number
  clusterWhiteMix: number
  borderBlackMix: number
  borderWhiteMix: number
  secondaryHue: number
  secondaryWhiteMix: number
  lineMix: number
  titleBlackMix: number
  radius: number
  strokeWidth: number
  fontWeight: string
  dropShadow?: string
  paletteTint: number
}

const DEFAULT_PRIMARY = '#0f766e'
const DARK_INK = '#1f2933'
const LIGHT_INK = '#ffffff'
const CANVAS = '#ffffff'
const DEFAULT_FONT_FAMILY =
  '-apple-system-font, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", "Microsoft YaHei", Arial, sans-serif'

/**
 * 5 套文章主题对应的 Mermaid 视觉变体。
 * 这里只放「风格参数」，具体颜色全部由文章主色推导，确保主色/字体/字号变化时图表跟随重绘。
 */
const VARIANTS: Record<string, VariantSpec> = {
  default: {
    fillWhiteMix: 0.88,
    clusterWhiteMix: 0.94,
    borderBlackMix: 0.08,
    borderWhiteMix: 0,
    secondaryHue: 24,
    secondaryWhiteMix: 0.82,
    lineMix: 0.28,
    titleBlackMix: 0.35,
    radius: 6,
    strokeWidth: 1,
    fontWeight: '400',
    paletteTint: 0,
  },
  classify: {
    fillWhiteMix: 0.8,
    clusterWhiteMix: 0.9,
    borderBlackMix: 0.18,
    borderWhiteMix: 0,
    secondaryHue: -28,
    secondaryWhiteMix: 0.78,
    lineMix: 0.36,
    titleBlackMix: 0.45,
    radius: 2,
    strokeWidth: 1.25,
    fontWeight: '600',
    paletteTint: 0.04,
  },
  grace: {
    fillWhiteMix: 0.92,
    clusterWhiteMix: 0.97,
    borderBlackMix: 0.05,
    borderWhiteMix: 0.35,
    secondaryHue: -24,
    secondaryWhiteMix: 0.88,
    lineMix: 0.22,
    titleBlackMix: 0.25,
    radius: 12,
    strokeWidth: 1,
    fontWeight: '500',
    dropShadow: 'drop-shadow(0 3px 4px rgba(0, 0, 0, 0.08))',
    paletteTint: 0.08,
  },
  green: {
    fillWhiteMix: 0.9,
    clusterWhiteMix: 0.96,
    borderBlackMix: 0.1,
    borderWhiteMix: 0.08,
    secondaryHue: 36,
    secondaryWhiteMix: 0.86,
    lineMix: 0.24,
    titleBlackMix: 0.3,
    radius: 9,
    strokeWidth: 1.1,
    fontWeight: '500',
    paletteTint: 0.06,
  },
  fashion: {
    fillWhiteMix: 0.76,
    clusterWhiteMix: 0.9,
    borderBlackMix: 0.26,
    borderWhiteMix: 0,
    secondaryHue: -64,
    secondaryWhiteMix: 0.74,
    lineMix: 0.42,
    titleBlackMix: 0.5,
    radius: 14,
    strokeWidth: 1.6,
    fontWeight: '600',
    dropShadow: 'drop-shadow(0 4px 6px rgba(0, 0, 0, 0.10))',
    paletteTint: 0,
  },
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function parseColor(input?: string): RGB {
  const value = (input || '').trim()
  const hex = /^#([0-9a-f]{3,8})$/i.exec(value)
  if (hex) {
    let h = hex[1]
    if (h.length === 3 || h.length === 4) {
      h = h
        .slice(0, 3)
        .split('')
        .map((c) => c + c)
        .join('')
    }
    if (h.length >= 6) {
      return {
        r: Number.parseInt(h.slice(0, 2), 16),
        g: Number.parseInt(h.slice(2, 4), 16),
        b: Number.parseInt(h.slice(4, 6), 16),
      }
    }
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i.exec(value)
  if (rgb) {
    return {
      r: clamp(Number(rgb[1]), 0, 255),
      g: clamp(Number(rgb[2]), 0, 255),
      b: clamp(Number(rgb[3]), 0, 255),
    }
  }
  return parseColor(DEFAULT_PRIMARY)
}

function toHex({ r, g, b }: RGB) {
  const part = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`
}

/** 把 b 按比例混入 a：t=0 返回 a，t=1 返回 b。 */
function mix(a: string, b: string, t: number) {
  const ca = parseColor(a)
  const cb = parseColor(b)
  const k = clamp(t, 0, 1)
  return toHex({
    r: ca.r + (cb.r - ca.r) * k,
    g: ca.g + (cb.g - ca.g) * k,
    b: ca.b + (cb.b - ca.b) * k,
  })
}

function rgbToHsl({ r, g, b }: RGB) {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return { h: h * 60, s, l }
}

function hslToRgb(h: number, s: number, l: number): RGB {
  const hue = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = l - c / 2
  let rp: number
  let gp: number
  let bp: number
  if (hue < 60) [rp, gp, bp] = [c, x, 0]
  else if (hue < 120) [rp, gp, bp] = [x, c, 0]
  else if (hue < 180) [rp, gp, bp] = [0, c, x]
  else if (hue < 240) [rp, gp, bp] = [0, x, c]
  else if (hue < 300) [rp, gp, bp] = [x, 0, c]
  else [rp, gp, bp] = [c, 0, x]
  return { r: (rp + m) * 255, g: (gp + m) * 255, b: (bp + m) * 255 }
}

function rotateHue(color: string, degrees: number, minSaturation = 0.35) {
  const hsl = rgbToHsl(parseColor(color))
  const saturation = hsl.s < 0.12 ? minSaturation : hsl.s
  return toHex(hslToRgb(hsl.h + degrees, clamp(saturation, 0, 0.86), hsl.l))
}

function relativeLuminance(color: string) {
  const { r, g, b } = parseColor(color)
  const channel = (v: number) => {
    const n = v / 255
    return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrastRatio(a: string, b: string) {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  const light = Math.max(la, lb)
  const dark = Math.min(la, lb)
  return (light + 0.05) / (dark + 0.05)
}

function chooseInk(background: string, dark = DARK_INK, light = LIGHT_INK) {
  return contrastRatio(dark, background) >= contrastRatio(light, background) ? dark : light
}

/** 调整明度直到与指定文字色达到最小对比度，避免图表文字看不清。 */
function ensureContrast(color: string, ink: string, minRatio = 4.5) {
  if (contrastRatio(color, ink) >= minRatio) return color
  const inkIsLight = relativeLuminance(ink) > 0.5
  const target = inkIsLight ? '#000000' : '#ffffff'
  let current = color
  for (let step = 1; step <= 24; step++) {
    current = mix(color, target, step / 24)
    if (contrastRatio(current, ink) >= minRatio) return current
  }
  return current
}

function buildPalette(primary: string, ink: string, tint: number) {
  const offsets = [0, 28, -32, 180, 210, 150, 42, -60, 90, 120, -120, 270]
  return offsets.map((offset, index) => {
    let color = index === 0 ? primary : rotateHue(primary, offset)
    if (tint > 0) color = mix(color, '#ffffff', tint)
    color = ensureContrast(color, ink, 4.5)
    return color
  })
}

export function normalizePrimaryColor(primaryColor?: string) {
  return toHex(parseColor(primaryColor || DEFAULT_PRIMARY))
}

/**
 * 根据编辑器当前样式生成 Mermaid 13 配置。
 * 使用 theme=base + 完整 themeVariables，并把 output.cssVariables 关掉：
 * 这样导出的 SVG 里颜色是字面量，复制/导出到公众号时不会依赖页面或 SVG 内的 CSS 变量。
 */
export function buildMermaidConfig(options: MermaidThemeOptions = {}): InitializeConfig {
  const themeKey = options.theme && VARIANTS[options.theme] ? options.theme : 'default'
  const variant = VARIANTS[themeKey]
  const primary = normalizePrimaryColor(options.primaryColor)
  const fontFamily = options.fontFamily?.trim() || DEFAULT_FONT_FAMILY
  const size = clamp(Number.parseFloat(options.fontSize || '') || 15, 10, 24)
  const sizePx = `${size}px`

  const fill = mix(primary, '#ffffff', variant.fillWhiteMix)
  const cluster = mix(primary, '#ffffff', variant.clusterWhiteMix)
  const border =
    variant.borderWhiteMix > 0
      ? mix(primary, '#ffffff', variant.borderWhiteMix)
      : mix(primary, '#000000', variant.borderBlackMix)
  const clusterBorder = mix(border, '#ffffff', variant.borderWhiteMix > 0 ? 0.2 : 0.45)
  const secondary = mix(
    rotateHue(primary, variant.secondaryHue),
    '#ffffff',
    variant.secondaryWhiteMix
  )
  const line = ensureContrast(mix(primary, '#0f172a', variant.lineMix), '#ffffff', 3.2)
  const title = ensureContrast(mix(primary, '#111827', variant.titleBlackMix), '#ffffff', 4.5)
  const nodeInk = chooseInk(fill)
  const secondaryInk = chooseInk(secondary)
  const clusterInk = chooseInk(cluster)
  const seriesInk = chooseInk(primary)
  const palette = buildPalette(primary, seriesInk, variant.paletteTint)
  const paletteLabels = palette.map((color) => chooseInk(color))
  const plotColors = palette.join(', ')
  const seriesColors = [
    ...palette,
    ...palette.slice(0, 8).map((color) => mix(color, '#ffffff', 0.68)),
  ].join(', ')

  const quadrantFills = [
    mix(primary, '#ffffff', clamp(variant.fillWhiteMix + 0.02, 0, 1)),
    mix(rotateHue(primary, variant.secondaryHue), '#ffffff', 0.88),
    mix(primary, '#f8fafc', 0.94),
    mix(rotateHue(primary, -variant.secondaryHue), '#ffffff', 0.9),
  ]
  const pointFill = ensureContrast(primary, '#ffffff', 2.4)
  const includeLine = ensureContrast(mix(primary, '#0f172a', 0.2), '#ffffff', 3.2)
  const extendLine = ensureContrast(mix(primary, '#f97316', 0.45), '#ffffff', 3.2)
  const noteBg = mix(primary, '#fef3c7', 0.72)
  const noteInk = chooseInk(noteBg)

  const themeVariables: Record<string, any> = {
    primaryColor: fill,
    secondaryColor: secondary,
    tertiaryColor: cluster,
    background: CANVAS,
    primaryTextColor: DARK_INK,
    textColor: DARK_INK,
    primaryBorderColor: border,
    secondaryBorderColor: mix(secondary, '#000000', 0.15),
    tertiaryBorderColor: clusterBorder,
    secondaryTextColor: secondaryInk,
    tertiaryTextColor: clusterInk,
    mainBkg: fill,
    nodeBorder: border,
    nodeTextColor: nodeInk,
    clusterBkg: cluster,
    clusterBorder,
    titleColor: title,
    lineColor: line,
    arrowheadColor: line,
    defaultLinkColor: line,
    edgeLabelBackground: CANVAS,
    border1: border,
    border2: clusterBorder,
    noteBkgColor: noteBg,
    noteTextColor: noteInk,
    noteBorderColor: mix(noteBg, '#000000', 0.28),
    errorBkgColor: '#fef2f2',
    errorTextColor: '#991b1b',
    actorBkg: fill,
    actorBorder: border,
    actorTextColor: nodeInk,
    labelBoxBkgColor: cluster,
    labelBoxBorderColor: clusterBorder,
    labelTextColor: clusterInk,
    signalColor: line,
    signalTextColor: DARK_INK,
    sequenceNumberColor: LIGHT_INK,
    activationBkgColor: secondary,
    activationBorderColor: border,
    loopTextColor: DARK_INK,
    labelBackgroundColor: CANVAS,
    classText: nodeInk,
    rowBkg: mix(primary, '#ffffff', clamp(variant.fillWhiteMix + 0.06, 0, 0.98)),
    rowAltBkg: fill,
    linkLabelBkg: CANVAS,
    nestedBkg: mix(cluster, '#ffffff', 0.35),
    mutedBkg: secondary,
    mutedBorder: mix(secondary, '#000000', 0.12),
    linkInkColor: DARK_INK,
    lineTextColor: chooseInk(line),
    softBorder: border,
    frameBorder: clusterBorder,
    badgeBkg: secondary,
    badgeTextColor: secondaryInk,
    calloutBkg: fill,
    calloutTextColor: nodeInk,
    calloutBorder: border,
    headingTextColor: title,
    seriesTextColor: seriesInk,
    scaleLabelColor: DARK_INK,
    usecaseActorBkg: secondary,
    usecaseActorBorder: border,
    usecaseBkg: fill,
    usecaseBorder: border,
    usecaseBoundaryBkg: cluster,
    usecaseBoundaryBorder: clusterBorder,
    usecaseIncludeLine: includeLine,
    usecaseExtendLine: extendLine,
    quadrant1Fill: quadrantFills[0],
    quadrant2Fill: quadrantFills[1],
    quadrant3Fill: quadrantFills[2],
    quadrant4Fill: quadrantFills[3],
    quadrant1TextFill: DARK_INK,
    quadrant2TextFill: DARK_INK,
    quadrant3TextFill: DARK_INK,
    quadrant4TextFill: DARK_INK,
    quadrantPointFill: pointFill,
    quadrantPointTextFill: chooseInk(pointFill),
    quadrantXAxisTextFill: DARK_INK,
    quadrantYAxisTextFill: DARK_INK,
    quadrantInternalBorderStrokeFill: mix(primary, '#ffffff', 0.55),
    quadrantExternalBorderStrokeFill: border,
    quadrantTitleFill: title,
    xyChart: {
      backgroundColor: CANVAS,
      titleColor: title,
      dataLabelColor: DARK_INK,
      legendTextColor: DARK_INK,
      xAxisLabelColor: DARK_INK,
      xAxisTitleColor: DARK_INK,
      xAxisTickColor: mix(line, '#ffffff', 0.45),
      xAxisLineColor: line,
      yAxisLabelColor: DARK_INK,
      yAxisTitleColor: DARK_INK,
      yAxisTickColor: mix(line, '#ffffff', 0.45),
      yAxisLineColor: line,
      plotColorPalette: palette.slice(0, 8).join(', '),
    },
    radar: {
      axisColor: line,
      axisStrokeWidth: Math.max(1.5, variant.strokeWidth + 0.5),
      axisLabelFontSize: sizePx,
      curveOpacity: themeKey === 'fashion' ? 0.42 : themeKey === 'grace' ? 0.28 : 0.35,
      curveStrokeWidth: Math.max(2, variant.strokeWidth + 1),
      graticuleColor: mix(line, '#ffffff', 0.72),
      graticuleOpacity: 0.35,
      graticuleStrokeWidth: 1,
      legendBoxSize: 12,
      legendFontSize: sizePx,
    },
    plotColorArray: plotColors,
    seriesColorArray: seriesColors,
    borderColorArray: palette.join(', '),
    bkgColorArray: palette.map((color) => mix(color, '#ffffff', 0.78)).join(', '),
    fontFamily,
    fontSize: sizePx,
    strokeWidth: variant.strokeWidth,
    clusterStrokeWidth: Math.max(1, variant.strokeWidth - 0.1),
    radius: variant.radius,
    fontWeight: variant.fontWeight,
    nodePaddingX: themeKey === 'fashion' ? 18 : themeKey === 'classify' ? 14 : 16,
    nodePaddingY: themeKey === 'fashion' ? 10 : themeKey === 'classify' ? 7 : 8,
    spacing1: 4,
    spacing2: 8,
    spacing3: themeKey === 'grace' ? 20 : 16,
  }

  if (variant.dropShadow) themeVariables.dropShadow = variant.dropShadow

  palette.forEach((color, index) => {
    themeVariables[`cScale${index}`] = color
    themeVariables[`cScaleLabel${index}`] = paletteLabels[index]
  })
  palette.slice(0, 8).forEach((color, index) => {
    themeVariables[`git${index}`] = color
    themeVariables[`gitBranchLabel${index}`] = chooseInk(color)
  })

  return {
    theme: 'base',
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    fontFamily,
    fontSize: size,
    themeVariables,
    output: { cssVariables: false },
    // gantt 默认固定宽度 1200，在手机预览里会被缩得很小；限制到 760 提高可读性。
    gantt: { useWidth: 760, useMaxWidth: true },
  }
}
