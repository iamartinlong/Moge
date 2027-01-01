import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import hljs from 'highlight.js'
import { createServer } from 'vite'

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/' })
const domWindow = dom.window
for (const key of [
  'window',
  'document',
  'navigator',
  'Node',
  'NodeFilter',
  'Element',
  'HTMLElement',
  'SVGElement',
  'DocumentFragment',
  'MutationObserver',
  'DOMParser',
  'XMLSerializer',
  'HTMLTemplateElement',
]) {
  if (key in domWindow) {
    Object.defineProperty(globalThis, key, {
      value: domWindow[key],
      configurable: true,
      writable: true,
    })
  }
}

const server = await createServer({
  root: webRoot,
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  resolve: {
    alias: { '@': resolve(webRoot, 'src') },
  },
  optimizeDeps: { noDiscovery: true },
})

const opts = {
  theme: 'default',
  primaryColor: '#0f766e',
  fontSize: '15px',
  fontFamily: 'sans-serif',
  isUseIndent: false,
  legend: 'title-alt',
  citeStatus: false,
}

let failed = false
async function test(name, fn) {
  try {
    await fn()
    console.log(`ok - ${name}`)
  } catch (error) {
    failed = true
    console.error(`not ok - ${name}`)
    console.error(error)
  }
}

try {
  const registry = await server.ssrLoadModule('/src/packages/registry.ts')
  const llmsExport = await server.ssrLoadModule('/src/packages/llmsExport.ts')
  const engine = await server.ssrLoadModule('/src/lib/markdownEngine.ts')
  const panelState = await server.ssrLoadModule('/src/components/editor/componentPanelState.ts')
  const mermaidCache = await server.ssrLoadModule('/src/lib/mermaidPreviewCache.ts')
  const preflight = await server.ssrLoadModule('/src/lib/preflight.ts')
  const pasteMarkdown = await server.ssrLoadModule('/src/lib/pasteMarkdown.ts')

  await test('registry keys are unique and cover current 76 components', () => {
    const list = registry.packagesComponentList
    assert.equal(list.length, 76)
    assert.equal(registry.componentCount, 76)
    assert.equal(new Set(list.map((item) => item.key)).size, list.length)
  })

  await test('fence keys are unique and do not collide with hljs/mermaid', () => {
    const fences = registry.packagesComponentList.filter((item) => item.fence)
    assert.ok(fences.length > 0)
    for (const item of fences) {
      assert.equal(typeof item.render, 'function', item.key)
      assert.ok(!hljs.getLanguage(item.key), `${item.key} collides with highlight.js`)
      assert.ok(!item.key.startsWith('mermaid'), `${item.key} collides with mermaid`)
    }
    assert.equal(registry.findFenceComponent('h1'), undefined)
    assert.equal(registry.findFenceComponent('Mermaid01'), undefined)
    assert.equal(registry.findFenceComponent('Card01')?.key, 'Card01')
  })

  await test('every component example renders and invokes the right path', () => {
    for (const item of registry.packagesComponentList) {
      const html = engine.renderMarkdown(item.insert, opts)
      assert.ok(typeof html === 'string' && html.trim().length > 0, item.key)
      if (item.fence) {
        assert.ok(!html.includes('code__pre'), `${item.key} fell back to code block`)
        assert.ok(html.includes('style='), `${item.key} has no inline style`)
      } else if (item.key.startsWith('h')) {
        assert.match(html, /<h[1-6][\s>]/, `${item.key} did not render heading`)
      } else {
        assert.ok(
          html.includes('data-mermaid-pending="true"'),
          `${item.key} missing mermaid placeholder`
        )
      }
    }
  })

  await test('component fence tolerates trailing info metadata', () => {
    const html = engine.renderMarkdown('```Card01 extra metadata\n标题\n正文\n```', opts)
    assert.ok(!html.includes('code__pre'))
    assert.ok(html.includes('标题'))
    assert.ok(html.includes('正文'))
  })

  await test('unknown / lowercase / snippet fences fall back to visible code', () => {
    for (const fence of ['Card99', 'card01', 'h1']) {
      const html = engine.renderMarkdown(`\`\`\`${fence}\n保留内容\n\`\`\``, opts)
      assert.ok(html.includes('code__pre'), `${fence} should fall back to code block`)
      assert.ok(html.includes('保留内容'), `${fence} lost code content`)
    }
  })

  await test('Card06 parses Markdown body consistently', () => {
    const html = engine.renderMarkdown('```Card06\n标题\n**加粗正文**\n```', opts)
    assert.match(html, /<strong[^>]*>加粗正文<\/strong>/)
  })

  await test('footnotes stay stable across repeated renders and nested component links', () => {
    const md =
      '段落 [链接](https://example.com)\n\n```Card01\n标题\n正文 [内链](https://example.org)\n```'
    const withCite = { ...opts, citeStatus: true }
    const first = engine.renderMarkdown(md, withCite)
    const second = engine.renderMarkdown(md, withCite)
    assert.equal(first, second)
    assert.equal((first.match(/引用链接/g) || []).length, 1)
    assert.ok(first.includes('[1]'))
    assert.ok(first.includes('[2]'))
  })

  await test('malicious HTML is sanitized and component fields are escaped', () => {
    const md = [
      '```Card01',
      '<img src=x onerror="alert(1)">',
      '正文 <img src=x onerror="alert(2)"> <script>alert(3)</script> <p style="background:url(javascript:alert(4))">x</p>',
      '```',
    ].join('\n')
    const html = engine.renderMarkdown(md, opts)
    assert.ok(!/<[^>]*\sonerror\s*=/i.test(html), 'event handler attribute remains')
    assert.ok(!/<script/i.test(html))
    assert.ok(!/javascript:/i.test(html))
    // 标题字段被转义为纯文本，不产生可执行标签
    assert.ok(html.includes('&lt;img src=x'))
  })

  await test('component render cache keys include style and skips cite mode', () => {
    const component = registry.findFenceComponent('Card01')
    assert.ok(component)
    const originalRender = component.render
    let calls = 0
    component.render = (ctx) => {
      calls += 1
      return originalRender(ctx)
    }
    try {
      const md = '```Card01\n缓存标题\n正文\n```'
      const first = engine.renderMarkdown(md, opts)
      const second = engine.renderMarkdown(md, opts)
      assert.equal(first, second)
      assert.equal(calls, 1, 'same key+text+style should hit cache once')
      engine.renderMarkdown(md, { ...opts, fontSize: '17px' })
      assert.equal(calls, 2, 'style change should miss cache')
      engine.renderMarkdown('```Card01\n新缓存标题\n正文\n```', opts)
      assert.equal(calls, 3, 'text change should miss cache')
      engine.renderMarkdown(md, { ...opts, citeStatus: true })
      assert.equal(calls, 4, 'cite mode must bypass cache for footnote side effects')
      engine.renderMarkdown(md, { ...opts, citeStatus: true })
      assert.equal(calls, 5, 'cite mode must keep rendering every time')
    } finally {
      component.render = originalRender
    }
  })

  await test('component panel prefs normalize invalid values and unknown keys', () => {
    const knownKeys = new Set(registry.packagesComponentList.map((item) => item.key))
    const knownCategories = new Set(registry.PANEL_CATEGORIES.map((item) => item.key))
    const isKnownKey = (key) => knownKeys.has(key)
    const isKnownCategory = (key) => knownCategories.has(key)
    const keys = registry.packagesComponentList.map((item) => item.key)

    const fallback = panelState.parseComponentPanelPrefs('{broken', isKnownKey, isKnownCategory)
    assert.deepEqual(fallback, {
      version: 1,
      favorites: [],
      recent: [],
      scope: 'all',
      collapsed: {},
    })

    const parsed = panelState.parseComponentPanelPrefs(
      JSON.stringify({
        favorites: ['Card01', 'Card01', 'Nope', 42, 'Timeline01'],
        recent: [...keys.slice(0, 14), 'Unknown'],
        scope: 'recent',
        collapsed: { Headings: true, Decorates: 'yes', Unknown: true },
      }),
      isKnownKey,
      isKnownCategory
    )
    assert.deepEqual(parsed.favorites, ['Card01', 'Timeline01'])
    assert.equal(parsed.recent.length, panelState.COMPONENT_PANEL_RECENT_LIMIT)
    assert.equal(parsed.recent[0], keys[0])
    assert.equal(parsed.scope, 'recent')
    assert.deepEqual(parsed.collapsed, { Headings: true })

    const invalidScope = panelState.parseComponentPanelPrefs(
      JSON.stringify({ scope: 'unknown', favorites: [], recent: [], collapsed: [] }),
      isKnownKey,
      isKnownCategory
    )
    assert.equal(invalidScope.scope, 'all')
    assert.deepEqual(invalidScope.collapsed, {})
  })

  await test('component panel favorites / recent / collapsed helpers', () => {
    assert.deepEqual(panelState.toggleFavorite([], 'Card01'), ['Card01'])
    assert.deepEqual(panelState.toggleFavorite(['Card01', 'Card02'], 'Card01'), ['Card02'])

    assert.deepEqual(panelState.recordRecent(['Card01', 'Card02'], 'Card03'), [
      'Card03',
      'Card01',
      'Card02',
    ])
    assert.deepEqual(panelState.recordRecent(['Card01', 'Card02'], 'Card02'), ['Card02', 'Card01'])
    const capped = panelState.recordRecent(
      Array.from({ length: 12 }, (_, index) => `key-${index}`),
      'new-key'
    )
    assert.equal(capped.length, 12)
    assert.equal(capped[0], 'new-key')
    assert.ok(!capped.includes('key-11'))

    assert.deepEqual(panelState.toggleCollapsed({ Headings: true }, 'Headings'), {
      Headings: false,
    })
    assert.deepEqual(
      panelState.setAllCollapsed({ Headings: true }, ['Headings', 'Decorates'], true),
      { Headings: true, Decorates: true }
    )
  })

  await test('mermaid preview cache keys include theme options and evict LRU', () => {
    const base = {
      theme: 'default',
      primaryColor: '#0f766e',
      fontFamily: 'sans-serif',
      fontSize: '15px',
    }
    const source = 'graph LR\nA-->B'
    const key1 = mermaidCache.buildMermaidPreviewCacheKey(source, base)
    const key2 = mermaidCache.buildMermaidPreviewCacheKey(source, { ...base, theme: 'grace' })
    const key3 = mermaidCache.buildMermaidPreviewCacheKey(source, { ...base, fontSize: '17px' })
    assert.notEqual(key1, key2)
    assert.notEqual(key1, key3)
    assert.notEqual(key2, key3)

    mermaidCache.clearMermaidPreviewCache()
    for (let index = 0; index < 31; index++) {
      mermaidCache.setMermaidPreviewCache(`k${index}`, `v${index}`)
    }
    assert.equal(mermaidCache.getMermaidPreviewCache('k0'), undefined)
    assert.equal(mermaidCache.getMermaidPreviewCache('k1'), 'v1')
    mermaidCache.setMermaidPreviewCache('k31', 'v31')
    assert.equal(mermaidCache.getMermaidPreviewCache('k1'), 'v1')
    assert.equal(mermaidCache.getMermaidPreviewCache('k2'), undefined)
    mermaidCache.clearMermaidPreviewCache()
  })

  await test('preflight detects image/table/link risks', () => {
    const result = preflight.analyzeArticle(
      [
        '# 标题',
        '',
        '![本地](/uploads/default/a.png)',
        '![飞书](https://feishu.cn/a.png)',
        '![内联](data:image/png;base64,AAAA)',
        '',
        '| A | B | C | D |',
        '| --- | --- | --- | --- |',
        '| 1 | 2 | 3 | 4 |',
        '',
        '[外链](https://example.com)',
      ].join('\n'),
      { backgroundImage: 'https://example.com/bg.png' }
    )
    const keys = new Set(result.issues.map((item) => item.key))
    assert.ok(keys.has('local-images'))
    assert.ok(keys.has('hotlink-images'))
    assert.ok(keys.has('wide-table'))
    assert.ok(keys.has('external-links'))
    assert.ok(keys.has('background-image'))
    assert.ok(result.externalImageUrls.includes('https://feishu.cn/a.png'))

    const clean = preflight.analyzeArticle('![本地](/uploads/default/a.png)\n\n正文')
    assert.equal(clean.issues.length, 0)
  })

  await test('rich text paste converts HTML to Markdown and keeps Markdown plain text', () => {
    const html = [
      '<h2>章节标题</h2>',
      '<p><strong>加粗</strong> 与 <a href="https://example.com">链接</a></p>',
      '<ul><li>第一项</li><li>第二项</li></ul>',
      '<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>',
      '<p><img src="https://example.com/a.png" alt="示例"></p>',
    ].join('')
    const md = pasteMarkdown.htmlToMarkdown(html)
    assert.ok(md.includes('## 章节标题'))
    assert.ok(md.includes('**加粗**'))
    assert.ok(md.includes('[链接](https://example.com)'))
    assert.ok(md.includes('- 第一项'))
    assert.ok(md.includes('| A | B |'))
    assert.ok(md.includes('![示例](https://example.com/a.png)'))

    const plain = '## 已经是 Markdown\n\n正文'
    const chosen = pasteMarkdown.choosePaste(plain, html)
    assert.equal(chosen.converted, false)
    assert.equal(chosen.text, plain)
  })

  await test('Chat01 border option toggles outer wrapper border', () => {
    const withBorder = engine.renderMarkdown(
      '```Chat01\nborder: true\nuser | 你好\nassistant | 你好\n```',
      opts
    )
    const withoutBorder = engine.renderMarkdown(
      '```Chat01\nuser | 你好\nassistant | 你好\n```',
      opts
    )
    assert.ok(withBorder.includes('border-radius:12px'))
    assert.ok(!withoutBorder.includes('border-radius:12px'))
    assert.ok(withBorder.includes('data-name="Chat01"'))
    assert.ok(withoutBorder.includes('data-name="Chat01"'))
  })

  await test('Calendar01 builds month grid with week start, highlight and locale', () => {
    const zh = engine.renderMarkdown(
      '```Calendar01\nmonth: 2024-02\nweek_start: monday\nlocale: zh\nhighlight: 29\nshow_adjacent: false\n```',
      opts
    )
    assert.ok(zh.includes('2024年2月'))
    assert.ok(zh.includes('>29<'))
    const en = engine.renderMarkdown('```Calendar01\nmonth: 2027-01\nlocale: en\n```', opts)
    assert.ok(en.includes('January 2027'))
    assert.ok(en.includes('Su'))
    const no29 = engine.renderMarkdown(
      '```Calendar01\nmonth: 2023-02\nshow_adjacent: false\n```',
      opts
    )
    assert.ok(!no29.includes('>29<'))
    const invalid = engine.renderMarkdown('```Calendar01\nmonth: bad\n```', opts)
    assert.ok(invalid.includes('请填写 month'))
  })

  await test('Calendar01 supports terms, festivals, holidays, custom marks and legend', () => {
    const html = engine.renderMarkdown(
      [
        '```Calendar01',
        'month: 2024-02',
        'show_terms: true',
        'show_festivals: true',
        'show_holidays: true',
        'mark: 15 | 发薪日',
        'legend: true',
        '```',
      ].join('\n'),
      opts
    )
    assert.ok(html.includes('立春'))
    assert.ok(html.includes('除夕'))
    assert.ok(html.includes('春节'))
    assert.ok(html.includes('发薪日'))
    assert.ok(html.includes('休'))
    assert.ok(html.includes('班'))
    assert.ok(html.includes('节气：'))
    assert.ok(html.includes('节日：'))
    assert.ok(html.includes('标记：'))

    const customPriority = engine.renderMarkdown(
      '```Calendar01\nmonth: 2024-02\nshow_festivals: true\nmark: 10 | 自定义春节活动\n```',
      opts
    )
    assert.ok(customPriority.includes('自定义春节活动'))
    assert.ok(!customPriority.includes('>春节<'))

    const plain = engine.renderMarkdown('```Calendar01\nmonth: 2024-02\n```', opts)
    assert.ok(!plain.includes('立春'))
    assert.ok(!plain.includes('春节'))
    assert.ok(!plain.includes('发薪日'))
  })

  await test('ScrollCard01 renders scrollable card with optional tags/footer and no buttons', () => {
    const html = engine.renderMarkdown(
      [
        '```ScrollCard01',
        'title: 服务条款',
        'subtitle: 接受前请阅读以下条款',
        'height: 160',
        'tags: 协议 | 条款',
        'footer: 更新于 2027-01-01',
        '**正文**内容',
        '```',
      ].join('\n'),
      opts
    )
    assert.ok(html.includes('服务条款'))
    assert.ok(html.includes('接受前请阅读以下条款'))
    assert.ok(html.includes('max-height:160px'))
    assert.ok(html.includes('协议'))
    assert.ok(html.includes('条款'))
    assert.ok(html.includes('更新于 2027-01-01'))
    assert.match(html, /<strong[^>]*>正文<\/strong>/)
    assert.ok(!html.includes('<button'))

    const clamped = engine.renderMarkdown(
      '```ScrollCard01\nheight: 9999\ntitle: 高度上限\n正文\n```',
      opts
    )
    assert.ok(clamped.includes('max-height:480px'))
  })

  await test('llms.txt is generated from the registry', () => {
    const file = readFileSync(resolve(webRoot, 'public/llms.txt'), 'utf8').replace(/\r\n/g, '\n')
    assert.equal(file, llmsExport.buildLlmsTxt())
  })
} finally {
  await server.close()
  dom.window.close()
}

if (failed) process.exit(1)
console.log('editor component checks passed')
