import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'F:/Chatty-Go/Development/Moge/docs/design'
for (const name of ['moge-full-b-liquid-glass.html', 'moge-full-c-editorial-bento.html']) {
  const s = readFileSync(join(dir, name), 'utf8')
  const i = s.indexOf('<script>')
  const j = s.indexOf('</script>', i)
  new Function(s.slice(i + 8, j))
  const css = s.slice(s.indexOf('<style>') + 7, s.indexOf('</style>'))
  const html = s.slice(s.indexOf('</style>') + 8, i)
  const used = new Set()
  let pos = 0
  while ((pos = html.indexOf('class="', pos)) !== -1) {
    const end = html.indexOf('"', pos + 7)
    for (const tok of html.slice(pos + 7, end).split(/\s+/)) {
      if (tok && !tok.includes('{')) used.add(tok)
    }
    pos = end + 1
  }
  const missing = []
  for (const tok of used) {
    if (!css.includes('.' + tok)) missing.push(tok)
  }
  const tabs = []
  let tp = 0
  while ((tp = html.indexOf('data-view="', tp)) !== -1) {
    const end = html.indexOf('"', tp + 11)
    tabs.push(html.slice(tp + 11, end))
    tp = end + 1
  }
  const viewIds = new Set()
  let vp = 0
  while ((vp = html.indexOf('class="view', vp)) !== -1) {
    const tagEnd = html.indexOf('>', vp)
    const m = html.slice(vp, tagEnd).match(/id="([^"]+)"/)
    if (m) viewIds.add(m[1])
    vp = tagEnd
  }
  const brokenTabs = tabs.filter((t) => !viewIds.has(t))
  const mcpTabs = []
  let mp = 0
  while ((mp = html.indexOf('data-mcp-tab="', mp)) !== -1) {
    const end = html.indexOf('"', mp + 14)
    mcpTabs.push(html.slice(mp + 14, end))
    mp = end + 1
  }
  const mcpPanes = []
  let mpp = 0
  while ((mpp = html.indexOf('data-mcp-pane="', mpp)) !== -1) {
    const end = html.indexOf('"', mpp + 15)
    mcpPanes.push(html.slice(mpp + 15, end))
    mpp = end + 1
  }
  const brokenMcp = mcpTabs.filter((t) => !mcpPanes.includes(t))
  console.log(name, 'js=OK', 'classes=' + used.size, 'missing=' + (missing.length ? missing.join(',') : 'none'), 'tabs=' + tabs.length, 'views=' + viewIds.size, 'brokenTabs=' + (brokenTabs.length ? brokenTabs.join(',') : 'none'), 'mcpTabs=' + mcpTabs.length, 'mcpPanes=' + mcpPanes.length, 'brokenMcp=' + (brokenMcp.length ? brokenMcp.join(',') : 'none'))
}
