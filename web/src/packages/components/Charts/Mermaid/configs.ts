import { type ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum } from '../index.d'

interface MermaidConfigInput {
  index: string
  title: string
  content: string
  diagramType: string
  keywords: string[]
}

function createMermaidConfig({
  index,
  title,
  content,
  diagramType,
  keywords,
}: MermaidConfigInput): ConfigType {
  return {
    key: `Mermaid${index}`,
    chartKey: `VMermaid${index}`,
    conKey: `VCMermaid${index}`,
    title,
    category: ChatCategoryEnum.MERMAID,
    categoryName: 'Mermaid',
    diagramType,
    keywords,
    package: PackagesCategoryEnum.CHARTS,
    chartFrame: ChartFrameEnum.STATIC,
    image: `mermaid${index}.png`,
    option: {
      content: `\n\`\`\`mermaid\n${content.trim()}\n\`\`\``,
    },
    styles: {},
    render() {
      return ''
    },
  }
}

export const MermaidConfigs: ConfigType[] = [
  createMermaidConfig({
    index: '01',
    title: '横向流程图',
    diagramType: 'flowchart LR',
    keywords: ['横向流程图', '流程图', 'flowchart', 'graph', 'LR', '横向'],
    content: `graph LR
    A[GraphCommand] --> B[update]
    A --> C[goto]
    A --> D[send]

    B --> B1[更新状态]
    C --> C1[流程控制]
    D --> D1[消息传递]`,
  }),
  createMermaidConfig({
    index: '02',
    title: '纵向流程图',
    diagramType: 'flowchart TD',
    keywords: ['纵向流程图', '竖向流程图', '流程图', 'flowchart', 'graph', 'TD', '纵向'],
    content: `graph TD
    A[开始] --> B[编写内容]
    B --> C{是否满意}
    C -->|是| D[发布]
    C -->|否| B`,
  }),
  createMermaidConfig({
    index: '03',
    title: '饼图',
    diagramType: 'pie',
    keywords: ['饼图', 'pie', '占比', '比例'],
    content: `pie
  title 为什么总是宅在家里？
  "喜欢宅" : 45
  "天气太热" : 70
  "穷" : 500
  "没人约" : 95`,
  }),
  createMermaidConfig({
    index: '04',
    title: '思维导图',
    diagramType: 'mindmap',
    keywords: ['思维导图', 'mindmap', '脑图', '知识结构'],
    content: `mindmap
  root((墨格排版))
    内容生产
      选题策划
      资料整理
    视觉呈现
      主题配色
      图表组件
    发布分发
      公众号
      多平台同步`,
  }),
  createMermaidConfig({
    index: '05',
    title: '象限图',
    diagramType: 'quadrantChart',
    keywords: ['象限图', 'quadrantChart', 'quadrant', '四象限', '优先级'],
    content: `quadrantChart
  title 内容优先级评估
  x-axis 低成本 --> 高成本
  y-axis 低价值 --> 高价值
  quadrant-1 优先投入
  quadrant-2 快速尝试
  quadrant-3 暂缓处理
  quadrant-4 谨慎评估
  深度长文: [0.72, 0.86]
  系列教程: [0.58, 0.78]
  热点快评: [0.26, 0.62]
  日常随笔: [0.32, 0.36]
  视频脚本: [0.78, 0.44]`,
  }),
  createMermaidConfig({
    index: '06',
    title: '雷达图',
    diagramType: 'radar',
    keywords: ['雷达图', 'radar', 'radar-beta', '蜘蛛图', '能力模型'],
    content: `radar
  title 团队能力评估
  axis content["内容"], design["设计"], tech["技术"], ops["运营"], team["协作"]
  curve now["当前"]{75, 68, 82, 60, 78}
  curve goal["目标"]{90, 85, 88, 80, 92}
  max 100
  min 0`,
  }),
  createMermaidConfig({
    index: '07',
    title: '泳道图',
    diagramType: 'swimlane',
    keywords: ['泳道图', 'swimlane', 'swimlane-beta', '泳道', '跨部门流程'],
    content: `swimlane TB
  subgraph User[用户]
    submit[提交需求]
    accept[验收结果]
  end
  subgraph Product[产品]
    analyze[梳理方案]
    confirm[确认范围]
  end
  subgraph Dev[研发]
    build[开发实现]
    release[测试上线]
  end
  submit --> analyze
  analyze --> confirm
  confirm --> build
  build --> release
  release --> accept`,
  }),
  createMermaidConfig({
    index: '08',
    title: '时间图',
    diagramType: 'timeline',
    keywords: ['时间图', '时间轴', 'timeline', '里程碑', '发展历程'],
    content: `timeline
  title 产品发布节奏
  section 准备阶段
    第 1 月 : 需求调研 : 原型设计
    第 2 月 : 视觉定稿 : 开发排期
  section 发布阶段
    第 3 月 : 内测反馈 : 问题修复
    第 4 月 : 正式上线 : 内容推广`,
  }),
  createMermaidConfig({
    index: '09',
    title: '用例图',
    diagramType: 'usecase',
    keywords: ['用例图', 'usecase', 'usecase-beta', 'UML', '系统边界', '参与者'],
    content: `usecase
direction LR
actor Writer("创作者")
actor Reader("读者")
systemBoundary "墨格编辑器"
  Write("编辑文章")
  Format("一键排版")
  Preview("实时预览")
  Publish("复制发布")
end
Writer --> Write
Writer --> Format
Write --> Preview
Format --> Preview
Preview --> Publish
Reader --> Publish
Write ..> : include Preview`,
  }),
  createMermaidConfig({
    index: '10',
    title: '韦恩图',
    diagramType: 'venn',
    keywords: ['韦恩图', 'venn', 'venn-beta', '文氏图', '集合图', '交集'],
    content: `venn
  title 内容能力模型
  set content["内容质量"]:30
  set design["视觉设计"]:25
  set tech["技术实现"]:20
  union content,design["内容 + 设计"]:12
  union content,tech["内容 + 技术"]:10
  union design,tech["设计 + 技术"]:8
  union content,design,tech["完整内容产品"]:5`,
  }),
  createMermaidConfig({
    index: '11',
    title: 'XY 图表',
    diagramType: 'xychart-beta',
    keywords: ['XY 图表', 'XY图表', 'xychart', 'xychart-beta', '柱状图', '折线图', '柱线图', '数据分析'],
    content: `xychart-beta
  title "每周阅读量趋势"
  x-axis ["第一周", "第二周", "第三周", "第四周", "第五周"]
  y-axis "阅读量" 0 --> 1000
  bar "阅读量" [420, 560, 510, 720, 860]
  line "目标" [500, 600, 650, 750, 850]`,
  }),
  createMermaidConfig({
    index: '12',
    title: '实例关系图',
    diagramType: 'erDiagram',
    keywords: ['实例关系图', '实体关系图', 'ER图', 'erDiagram', 'ER', '数据库关系', '数据模型'],
    content: `erDiagram
  AUTHOR ||--o{ ARTICLE : writes
  ARTICLE ||--o{ BLOCK : contains
  ARTICLE }o--|| CATEGORY : belongs_to
  AUTHOR {
    string id
    string name
    string email
  }
  ARTICLE {
    string id
    string title
    string status
  }
  CATEGORY {
    string id
    string name
  }`,
  }),
  createMermaidConfig({
    index: '13',
    title: '状态图',
    diagramType: 'stateDiagram-v2',
    keywords: ['状态图', '状态机', 'stateDiagram', 'stateDiagram-v2', 'state', '流程状态'],
    content: `stateDiagram-v2
  [*] --> Draft
  state "草稿" as Draft
  state "审核中" as Review
  state "已发布" as Published
  state "已归档" as Archived
  Draft --> Review: 提交审核
  Review --> Draft: 退回修改
  Review --> Published: 审核通过
  Published --> Archived: 归档
  Archived --> [*]`,
  }),
  createMermaidConfig({
    index: '14',
    title: '类图',
    diagramType: 'classDiagram',
    keywords: ['类图', 'classDiagram', 'class', 'UML', '面向对象', '对象模型'],
    content: `classDiagram
  class Article {
    +String id
    +String title
    +String status
    +save()
    +publish()
  }
  class Author {
    +String name
    +String email
  }
  class Category {
    +String name
  }
  class StylePreset {
    +String name
    +apply()
  }
  Author "1" --> "*" Article : writes
  Category "1" --> "*" Article : contains
  Article "*" --> "1" StylePreset : uses`,
  }),
  createMermaidConfig({
    index: '15',
    title: '时序图',
    diagramType: 'sequenceDiagram',
    keywords: ['时序图', '顺序图', 'sequenceDiagram', 'sequence', '交互图', '调用流程'],
    content: `sequenceDiagram
  autonumber
  actor User as 作者
  participant Editor as 墨格编辑器
  participant WeChat as 公众号后台
  User->>Editor: 编写 Markdown
  Editor-->>User: 实时预览
  User->>Editor: 点击复制
  Editor->>Editor: 渲染图表并处理样式
  Editor-->>User: 写入剪贴板
  User->>WeChat: 粘贴并发布`,
  }),
  createMermaidConfig({
    index: '16',
    title: '甘特图',
    diagramType: 'gantt',
    keywords: ['甘特图', 'gantt', '排期图', '项目进度', '时间计划'],
    content: `gantt
  title 内容项目排期
  dateFormat YYYY-MM-DD
  axisFormat %m/%d
  section 策划
    选题与大纲 :done, a1, 2026-01-01, 3d
    资料收集 :active, a2, after a1, 4d
  section 制作
    初稿撰写 :a3, after a2, 5d
    配图与排版 :a4, after a3, 3d
  section 发布
    审校发布 :a5, after a4, 2d`,
  }),
  createMermaidConfig({
    index: '17',
    title: '架构图',
    diagramType: 'architecture',
    keywords: ['架构图', 'architecture', 'architecture-beta', '系统架构', '部署图', '服务拓扑'],
    content: `architecture
  group client(cloud)[客户端]
  group edge(server)[接入层]
  group svc(server)[服务层]
  group data(database)[数据层]
  service web(server)[墨格 Web] in client
  service gateway(internet)[API 网关] in edge
  service markdown(server)[Markdown 服务] in svc
  service media(server)[素材服务] in svc
  service db(database)[文章数据库] in data
  service storage(disk)[图片存储] in data
  web:R --> L:gateway
  gateway:B --> T:markdown
  gateway:B --> T:media
  markdown:B --> T:db
  media:B --> T:storage`,
  }),
]
