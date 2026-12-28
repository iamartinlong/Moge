import editorial from '@/assets/templates/editorial.md?raw'
import tutorial from '@/assets/templates/tutorial.md?raw'
import launch from '@/assets/templates/launch.md?raw'
import interview from '@/assets/templates/interview.md?raw'
import weekly from '@/assets/templates/weekly.md?raw'
import festival from '@/assets/templates/festival.md?raw'

export interface ArticleTemplate {
    id: string
    name: string
    /** 一句话说明适用场景与版式特点 */
    summary: string
    /** 场景分类，用于列表筛选与搜索 */
    category: string
    tags: string[]
    /** 推荐主色：模板内所有强调色都走 var(--md-primary-color)，插入时可一键套用 */
    accent: string
    accentName: string
    content: string
}

/**
 * 内置文章模板。
 *
 * 版式全部用内联样式写在 section/span 上（公众号会剥掉 <style> 与 class），
 * 强调色统一使用 var(--md-primary-color)，复制到公众号时由 solveForWeChat
 * 替换成当前主色，所以换主题色后模板会跟着变色。
 * content 里保留【】占位符，方便用户直接替换成自己的内容。
 */
export const ARTICLE_TEMPLATES: ArticleTemplate[] = [
    {
        id: 'editorial',
        name: '编辑手记',
        summary: '杂志感刊头 + 编号章节 + 重点卡片，适合观点文、深度观察与复盘',
        category: '深度长文',
        tags: ['观点', '观察', '复盘'],
        accent: '#2f6f5f',
        accentName: '松墨绿',
        content: editorial,
    },
    {
        id: 'tutorial',
        name: '实战教程',
        summary: '学习目标 + 分步讲解 + 代码块 + 避坑提示，适合技术分享与工具上手',
        category: '技术教程',
        tags: ['教程', '代码', '步骤'],
        accent: '#2563eb',
        accentName: '科技蓝',
        content: tutorial,
    },
    {
        id: 'launch',
        name: '活动预告',
        summary: '彩色头图 + 亮点拆解 + 流程时间线 + 参与信息，适合活动与产品发布',
        category: '活动发布',
        tags: ['活动', '发布', '预告'],
        accent: '#e8590c',
        accentName: '活力橙',
        content: launch,
    },
    {
        id: 'interview',
        name: '人物专访',
        summary: '大摘句 + 人物名片 + 问答排版，适合专访、创始人故事与用户故事',
        category: '人物故事',
        tags: ['专访', '人物', '故事'],
        accent: '#8a5a44',
        accentName: '暖棕',
        content: interview,
    },
    {
        id: 'weekly',
        name: '周报盘点',
        summary: '刊头 + 关键词标签 + 数据速览 + 分条盘点，适合周报、月报与总结',
        category: '周报盘点',
        tags: ['周报', '数据', '清单'],
        accent: '#0b8f8f',
        accentName: '青碧',
        content: weekly,
    },
    {
        id: 'festival',
        name: '节日散文',
        summary: '居中扉页 + 留白短句 + 装饰分割线，适合节日祝福、节气与情感随笔',
        category: '节日散文',
        tags: ['节日', '祝福', '情感'],
        accent: '#b4534b',
        accentName: '朱砂红',
        content: festival,
    },
]
