import { readFileSync } from 'node:fs'

const file = 'F:/Chatty-Go/Development/Moge/docs/design/moge-editor-folio.html'
const s = readFileSync(file, 'utf8')
const style = s.slice(s.indexOf('<style>') + 7, s.indexOf('</style>'))
const script = s.slice(s.indexOf('<script>') + 8, s.indexOf('</script>'))
const body = s.slice(s.indexOf('<body>') + 6, s.lastIndexOf('</body>')).replace(/<script>[\s\S]*?<\/script>/g, '')

let js = 'OK'
try { new Function(script) } catch (e) { js = 'FAIL ' + e.message }

const voids = new Set(['meta','link','br','hr','img','input','source','area','base','col','embed','param','track','wbr'])
const tags = [...body.matchAll(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi)]
const stack = [], bad = []
for (const m of tags) {
  const raw = m[0], name = m[1].toLowerCase()
  if (voids.has(name) || raw.endsWith('/>')) continue
  if (raw.startsWith('</')) {
    if (stack[stack.length - 1] === name) stack.pop()
    else bad.push('close:' + name + '@' + m.index + ' expected:' + stack[stack.length - 1])
  } else stack.push(name)
}
const tagCheck = stack.length === 0 && bad.length === 0 ? 'OK' : 'FAIL stack=' + stack.join(',') + ' bad=' + bad.join(';')

const cssClasses = new Set([...style.matchAll(/\.([a-z][a-z0-9_-]*)/gi)].map(m => m[1]))
const used = new Set()
for (const m of body.matchAll(/\bclass="([^"]+)"/g)) for (const c of m[1].split(/\s+/)) if (c) used.add(c)
const missing = [...used].filter(c => !cssClasses.has(c))

const oldMarkers = ['backdrop-filter', '--vermilion', 'device-notch', 'pdevice', 'ed-canvas', 'ed-split']
const oldHits = oldMarkers.filter(k => style.includes(k) || body.includes(k))

console.log('js=' + js + ' tags=' + tagCheck)
console.log('classes=' + used.size + ' missing=' + (missing.length ? missing.join(',') : 'none'))
console.log('oldMarkers=' + (oldHits.length ? oldHits.join(',') : 'none'))
console.log('controls: title=' + body.includes('ed-title') + ' copy=' + body.includes('复制到公众号') + ' tabs=' + (body.match(/sp-scope/g) || []).length + ' styles=' + (body.match(/class="sty/g) || []).length)
