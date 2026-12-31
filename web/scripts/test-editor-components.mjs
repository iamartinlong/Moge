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

  await test('registry keys are unique and cover current 49 components', () => {
    const list = registry.packagesComponentList
    assert.equal(list.length, 49)
    assert.equal(registry.componentCount, 49)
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
