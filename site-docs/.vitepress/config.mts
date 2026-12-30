import { defineConfig } from 'vitepress'

const base = '/Moge/'

export default defineConfig({
  lang: 'zh-CN',
  title: '墨格 MOGE 使用手册',
  titleTemplate: ':title · 墨格 MOGE',
  description: '墨格 MOGE 微信文章编辑、排版与发布工作台的使用手册',
  base,
  cleanUrls: true,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}favicon.svg` }],
    ['meta', { name: 'theme-color', content: '#0f766e' }],
    ['meta', { name: 'description', content: '墨格 MOGE 微信文章编辑与排版使用手册' }],
  ],
  markdown: {
    container: {
      tipLabel: '提示',
      warningLabel: '注意',
      dangerLabel: '危险',
      detailsLabel: '详细信息',
      importantLabel: '重要',
      cautionLabel: '谨慎',
    },
  },
  themeConfig: {
    logo: '/logo.svg',
    siteTitle: '墨格 MOGE 使用手册',
    nav: [
      { text: '使用手册', link: '/guide/getting-started', activeMatch: '/guide/' },
      { text: '常见问题', link: '/guide/faq', activeMatch: '/guide/faq' },
      { text: 'GitHub', link: 'https://github.com/iamartinlong/Moge' },
    ],
    sidebar: {
      '/guide/': [
        {
          text: '开始使用',
          items: [
            { text: '快速上手', link: '/guide/getting-started' },
            { text: '登录与账号安全', link: '/guide/login' },
            { text: '部署与更新', link: '/guide/deploy' },
          ],
        },
        {
          text: '内容管理',
          items: [
            { text: '公众号工作区', link: '/guide/accounts' },
            { text: '概览', link: '/guide/dashboard' },
            { text: '文章库与回收站', link: '/guide/articles' },
          ],
        },
        {
          text: '排版创作',
          items: [
            { text: '排版工作台', link: '/guide/editor' },
            { text: '主题与样式方案', link: '/guide/styles' },
            { text: '模板与排版组件', link: '/guide/templates' },
            { text: '绘图（Excalidraw）', link: '/guide/drawings' },
            { text: '图片库', link: '/guide/images' },
            { text: '复制到公众号与导出', link: '/guide/publish' },
          ],
        },
        {
          text: '数据与集成',
          items: [
            { text: '导入与备份', link: '/guide/backup' },
            { text: 'MCP 接入', link: '/guide/mcp' },
          ],
        },
        {
          text: '系统与帮助',
          items: [
            { text: '设置与外观', link: '/guide/settings' },
            { text: '常见问题', link: '/guide/faq' },
          ],
        },
      ],
    },
    outline: {
      level: [2, 3],
      label: '本页目录',
    },
    docFooter: {
      prev: '上一篇',
      next: '下一篇',
    },
    editLink: {
      pattern: 'https://github.com/iamartinlong/Moge/edit/main/site-docs/:path',
      text: '在 GitHub 编辑此页',
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/iamartinlong/Moge' }],
    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索文档',
            buttonAriaLabel: '搜索文档',
          },
          modal: {
            noResultsText: '未找到相关结果',
            resetButtonTitle: '清除搜索条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭',
            },
          },
        },
      },
    },
    footer: {
      message: '墨格 MOGE · 微信文章编辑与排版工作台',
      copyright: '本地优先 · 数据保存在本地',
    },
  },
})
