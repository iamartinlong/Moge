import type { DrawingScene } from '@/lib/api'

type TemplateElement = Record<string, unknown>

export interface DrawingTemplate {
  id: string
  name: string
  description: string
  scene: DrawingScene
}

interface BoxOptions {
  fill?: string
  stroke?: string
  fontSize?: number
  textColor?: string
}

function createBuilder(seedBase: number) {
  const elements: TemplateElement[] = []
  let count = 0

  const base = (
    type: string,
    x: number,
    y: number,
    width: number,
    height: number,
    extra: TemplateElement = {}
  ): TemplateElement => {
    count += 1
    const id = `tpl-${seedBase}-${count}`
    const element: TemplateElement = {
      id,
      type,
      x,
      y,
      width,
      height,
      angle: 0,
      strokeColor: '#1e293b',
      backgroundColor: 'transparent',
      fillStyle: 'solid',
      strokeWidth: 2,
      strokeStyle: 'solid',
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      roundness: null,
      seed: seedBase * 1000 + count,
      version: 1,
      versionNonce: seedBase * 2000 + count,
      isDeleted: false,
      boundElements: null,
      updated: 1,
      link: null,
      locked: false,
      ...extra,
    }
    elements.push(element)
    return element
  }

  const rect = (
    x: number,
    y: number,
    width: number,
    height: number,
    opts: BoxOptions = {}
  ) => {
    base('rectangle', x, y, width, height, {
      strokeColor: opts.stroke ?? '#0369a1',
      backgroundColor: opts.fill ?? '#e0f2fe',
      roundness: { type: 3 },
    })
  }

  const ellipse = (
    x: number,
    y: number,
    width: number,
    height: number,
    opts: BoxOptions = {}
  ) => {
    base('ellipse', x, y, width, height, {
      strokeColor: opts.stroke ?? '#15803d',
      backgroundColor: opts.fill ?? '#dcfce7',
    })
  }

  const text = (
    centerX: number,
    centerY: number,
    label: string,
    opts: BoxOptions = {}
  ) => {
    const fontSize = opts.fontSize ?? 16
    const width = Math.max(fontSize, Math.ceil([...label].length * fontSize * 0.95) + 12)
    const height = Math.ceil(fontSize * 1.25)
    base('text', centerX - width / 2, centerY - height / 2, width, height, {
      text: label,
      originalText: label,
      fontSize,
      fontFamily: 2,
      textAlign: 'center',
      verticalAlign: 'middle',
      containerId: null,
      strokeColor: opts.textColor ?? '#0f172a',
      backgroundColor: 'transparent',
      lineHeight: 1.25,
      autoResize: true,
    })
  }

  const box = (
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    opts: BoxOptions = {}
  ) => {
    rect(x, y, width, height, opts)
    text(x + width / 2, y + height / 2, label, opts)
  }

  const arrow = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = x2 - x1
    const dy = y2 - y1
    base('arrow', x1, y1, dx, dy, {
      points: [
        [0, 0],
        [dx, dy],
      ],
      lastCommittedPoint: null,
      startBinding: null,
      endBinding: null,
      startArrowhead: null,
      endArrowhead: 'arrow',
      strokeColor: '#64748b',
      strokeWidth: 2,
    })
  }

  const build = (): DrawingScene =>
    ({
      type: 'excalidraw',
      version: 2,
      source: 'moge',
      elements,
      appState: { viewBackgroundColor: '#ffffff', gridModeEnabled: false },
      files: {},
    }) as unknown as DrawingScene

  return { box, ellipse, text, arrow, build }
}

function buildFlowchart(): DrawingScene {
  const b = createBuilder(1)
  const green = { fill: '#dcfce7', stroke: '#15803d' }
  b.ellipse(280, 40, 160, 56, green)
  b.text(360, 68, '开始', { fontSize: 17 })
  b.arrow(360, 96, 360, 140)
  b.box(250, 140, 220, 56, '步骤一：明确主题', { fill: '#e0f2fe', stroke: '#0369a1' })
  b.arrow(360, 196, 360, 240)
  b.box(250, 240, 220, 56, '步骤二：撰写与排版', { fill: '#e0f2fe', stroke: '#0369a1' })
  b.arrow(360, 296, 360, 340)
  b.box(260, 340, 200, 56, '判断：是否通过？', { fill: '#fef3c7', stroke: '#b45309' })
  b.arrow(360, 396, 360, 440)
  b.ellipse(280, 440, 160, 56, green)
  b.text(360, 468, '结束', { fontSize: 17 })
  return b.build()
}

function buildArchitecture(): DrawingScene {
  const b = createBuilder(2)
  b.box(140, 50, 460, 64, '接入层：浏览器 / MCP 客户端', {
    fill: '#ede9fe',
    stroke: '#6d28d9',
    fontSize: 17,
  })
  b.arrow(370, 114, 370, 158)
  b.box(140, 158, 460, 64, '服务层：Go API · 鉴权 · 备份', {
    fill: '#e0f2fe',
    stroke: '#0369a1',
    fontSize: 17,
  })
  b.arrow(370, 222, 370, 266)
  b.box(140, 266, 460, 64, '存储层：SQLite · Markdown · 图片库', {
    fill: '#dcfce7',
    stroke: '#15803d',
    fontSize: 17,
  })
  b.box(40, 158, 80, 64, '公众号 A', { fill: '#f1f5f9', stroke: '#64748b', fontSize: 13 })
  b.arrow(120, 190, 140, 190)
  b.box(620, 266, 80, 64, '公众号 B', { fill: '#f1f5f9', stroke: '#64748b', fontSize: 13 })
  b.arrow(600, 298, 620, 298)
  return b.build()
}

function buildComparison(): DrawingScene {
  const b = createBuilder(3)
  const columns = [120, 310, 500]
  const rows = [60, 130, 200, 270]
  const cells = [
    ['维度', '方案 A', '方案 B'],
    ['成本', '低', '中'],
    ['性能', '高', '中'],
    ['维护', '简单', '复杂'],
  ]
  for (let r = 0; r < cells.length; r++) {
    for (let c = 0; c < cells[r].length; c++) {
      const isHeader = r === 0 || c === 0
      b.box(columns[c], rows[r], 180, 56, cells[r][c], {
        fill: r === 0 ? '#e0f2fe' : isHeader ? '#f1f5f9' : '#ffffff',
        stroke: isHeader ? '#0369a1' : '#94a3b8',
        fontSize: isHeader ? 16 : 15,
      })
    }
  }
  return b.build()
}

function buildTimeline(): DrawingScene {
  const b = createBuilder(4)
  const centers = [180, 360, 540, 720]
  const labels = ['需求', '设计', '开发', '发布']
  const weeks = ['第 1 周', '第 2 周', '第 3 周', '第 4 周']
  const fills = ['#ede9fe', '#e0f2fe', '#dcfce7', '#fef3c7']
  const strokes = ['#6d28d9', '#0369a1', '#15803d', '#b45309']
  for (let i = 0; i < centers.length; i++) {
    const cx = centers[i]
    b.box(cx - 60, 70, 120, 54, labels[i], { fill: fills[i], stroke: strokes[i], fontSize: 16 })
    b.arrow(cx, 124, cx, 172)
    b.text(cx, 210, weeks[i], { fontSize: 13, textColor: '#475569' })
  }
  b.arrow(100, 180, 780, 180)
  return b.build()
}

function buildOrgChart(): DrawingScene {
  const b = createBuilder(5)
  b.box(300, 50, 200, 56, '负责人', { fill: '#ede9fe', stroke: '#6d28d9', fontSize: 17 })
  b.arrow(400, 106, 400, 150)
  b.arrow(240, 150, 560, 150)
  b.arrow(240, 150, 240, 200)
  b.arrow(560, 150, 560, 200)
  b.box(140, 200, 200, 56, '内容组', { fill: '#e0f2fe', stroke: '#0369a1' })
  b.box(460, 200, 200, 56, '技术组', { fill: '#e0f2fe', stroke: '#0369a1' })
  b.arrow(240, 256, 240, 310)
  b.arrow(560, 256, 560, 310)
  b.box(140, 310, 200, 48, '编辑与排版', { fill: '#dcfce7', stroke: '#15803d', fontSize: 15 })
  b.box(460, 310, 200, 48, '开发与运维', { fill: '#dcfce7', stroke: '#15803d', fontSize: 15 })
  return b.build()
}

function buildLaunchProcess(): DrawingScene {
  const b = createBuilder(6)
  const steps = ['版本号', '构建测试', '合并 main', '打 Tag', '发布产物']
  const width = 130
  const gap = 40
  const startX = 40
  for (let i = 0; i < steps.length; i++) {
    const x = startX + i * (width + gap)
    b.box(x, 120, width, 64, steps[i], {
      fill: i === steps.length - 1 ? '#dcfce7' : '#e0f2fe',
      stroke: i === steps.length - 1 ? '#15803d' : '#0369a1',
      fontSize: 15,
    })
    if (i < steps.length - 1) {
      b.arrow(x + width, 152, x + width + gap, 152)
    }
  }
  return b.build()
}

export const DRAWING_TEMPLATES: DrawingTemplate[] = [
  {
    id: 'flowchart',
    name: '流程图',
    description: '开始、步骤、判断与结束的纵向流程',
    scene: buildFlowchart(),
  },
  {
    id: 'architecture',
    name: '系统架构图',
    description: '接入层、服务层与存储层的分层架构',
    scene: buildArchitecture(),
  },
  {
    id: 'comparison',
    name: '对比矩阵',
    description: '按维度对比多个方案的成本、性能与维护性',
    scene: buildComparison(),
  },
  {
    id: 'timeline',
    name: '时间线',
    description: '用里程碑节点展示四周项目排期',
    scene: buildTimeline(),
  },
  {
    id: 'org-chart',
    name: '组织架构',
    description: '负责人、内容组、技术组及职责分工',
    scene: buildOrgChart(),
  },
  {
    id: 'launch-process',
    name: '发布流程',
    description: '从版本号到发布产物的五步发布流水线',
    scene: buildLaunchProcess(),
  },
]
