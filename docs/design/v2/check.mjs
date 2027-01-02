import { readFileSync } from 'node:fs'

const file = 'F:/Chatty-Go/Development/Moge/docs/design/moge-v2-workbench.html'
const s = readFileSync(file, 'utf8')
const style = s.slice(s.indexOf('<style>') + 7, s.indexOf('</style>'))
const script = s.slice(s.indexOf('<script>') + 8, s.indexOf('</script>'))

// 1. JS 语法
let js = 'OK'
try { new Function(script) } catch (e) { js = 'FAIL ' + e.message }

// 2. 标签配对（忽略自闭合与 void 标签）
const voids = new Set(['meta','link','br','hr','img','input','source','area','base','col','embed','param','track','wbr'])
const body = s.slice(s.indexOf('<body>') + 6, s.lastIndexOf('</body>')).replace(/<script>[\s\S]*?<\/script>/g, '')
const tags = [...body.matchAll(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi)]
const stack = []
const bad = []
for (const m of tags) {
  const raw = m[0], name = m[1].toLowerCase()
  if (voids.has(name) || raw.endsWith('/>')) continue
  if (raw.startsWith('</')) {
    if (stack[stack.length - 1] === name) stack.pop()
    else bad.push('close:' + name + '@' + m.index + ' expected:' + stack[stack.length - 1])
  } else stack.push(name)
}
const tagCheck = stack.length === 0 && bad.length === 0 ? 'OK' : 'FAIL stack=' + stack.join(',') + ' bad=' + bad.join(';')

// 3. class 覆盖
const cssClasses = new Set([...style.matchAll(/\.([a-z][a-z0-9_-]*)/gi)].map(m => m[1]))
const used = new Set()
for (const m of body.matchAll(/\bclass="([^"]+)"/g)) {
  for (const c of m[1].split(/\s+/)) if (c) used.add(c)
}
const missing = [...used].filter(c => !cssClasses.has(c))

// 4. 14 标签 ↔ 14 视图
const viewTabs = [...body.matchAll(/data-view="([^"]+)"/g)].map(m => m[1])
const viewIds = [...body.matchAll(/class="view[^"]*" id="([^"]+)"/g)].map(m => m[1])
const brokenViews = viewTabs.filter(k => !viewIds.includes(k))

// 5. 4 MCP tab ↔ 4 pane
const mcpTabs = [...body.matchAll(/data-mcp-tab="([^"]+)"/g)].map(m => m[1])
const mcpPanes = [...body.matchAll(/data-mcp-pane="([^"]+)"/g)].map(m => m[1])
const brokenMcp = mcpTabs.filter(k => !mcpPanes.includes(k))

// 6. 旧设计语汇与框架约束
const oldMarkers = ['backdrop-filter', '--vermilion', 'scheme-b-light', 'editorial-bento', 'device-notch']
const oldHits = oldMarkers.filter(k => style.includes(k) || body.includes(k))
const shellOk = style.includes('.side{width:260px') && style.includes('.topbar{height:56px')

console.log('js=' + js + ' tags=' + tagCheck)
console.log('classes=' + used.size + ' missing=' + (missing.length ? missing.join(',') : 'none'))
console.log('tabs=' + viewTabs.length + ' views=' + viewIds.length + ' brokenViews=' + (brokenViews.length ? brokenViews.join(',') : 'none'))
console.log('mcpTabs=' + mcpTabs.length + ' mcpPanes=' + mcpPanes.length + ' brokenMcp=' + (brokenMcp.length ? brokenMcp.join(',') : 'none'))
console.log('oldMarkers=' + (oldHits.length ? oldHits.join(',') : 'none') + ' shell260x56=' + shellOk)
