import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'F:/Chatty-Go/Development/Moge/docs/design'
const body = readFileSync(join(dir, 'shared-body.html'), 'utf8')
const cssB = readFileSync(join(dir, 'theme-b.css'), 'utf8')
const cssC = readFileSync(join(dir, 'theme-c.css'), 'utf8')

const views = [
  ['dashboard', '概览'],
  ['articles', '文章库'],
  ['editor', '文章编辑器'],
  ['templates', '文章模板'],
  ['images', '图片库'],
  ['drawings', '绘图'],
  ['drawing-editor', '绘图编辑器'],
  ['presets', '样式方案'],
  ['trash', '回收站'],
  ['backup', '导入与备份'],
  ['mcp', 'MCP 接入'],
  ['settings', '设置'],
  ['accounts', '公众号管理'],
  ['login', '登录页'],
]

const tabs = views.map(([key, label]) => `<button class="page-tab${key === 'dashboard' ? ' on' : ''}" data-view="${key}">${label}</button>`).join('')

const script = `
var titles=${JSON.stringify(Object.fromEntries(views))};
var fullViews={editor:1,'drawing-editor':1,login:1};
var shell=document.getElementById('shellApp');
var crumb=document.getElementById('crumbNow');
function show(key){
  document.querySelectorAll('[data-view]').forEach(function(x){x.classList.remove('on')});
  document.querySelectorAll('.view').forEach(function(v){v.classList.remove('on')});
  var b=document.querySelector('[data-view="'+key+'"]');
  if(b) b.classList.add('on');
  var target=document.getElementById(key);
  if(target) target.classList.add('on');
  if(fullViews[key]){
    shell.style.display='none';
  }else{
    shell.style.display='flex';
    if(crumb) crumb.textContent=titles[key]||'';
    document.querySelectorAll('[data-nav]').forEach(function(a){
      a.classList.toggle('active',a.getAttribute('data-nav')===key);
    });
  }
  window.scrollTo({top:0,behavior:'instant'});
}
document.querySelectorAll('[data-view]').forEach(function(b){
  b.addEventListener('click',function(){show(b.getAttribute('data-view'))});
});
document.querySelectorAll('[data-nav]').forEach(function(a){
  a.addEventListener('click',function(e){e.preventDefault();show(a.getAttribute('data-nav'))});
});
document.querySelectorAll('[data-go]').forEach(function(b){
  b.addEventListener('click',function(e){e.preventDefault();show(b.getAttribute('data-go'))});
});
document.querySelectorAll('[data-mcp-tab]').forEach(function(b){
  b.addEventListener('click',function(){
    var key=b.getAttribute('data-mcp-tab');
    document.querySelectorAll('[data-mcp-tab]').forEach(function(x){x.classList.toggle('on',x===b)});
    document.querySelectorAll('[data-mcp-pane]').forEach(function(p){
      p.classList.toggle('on',p.getAttribute('data-mcp-pane')===key);
    });
  });
});
document.querySelectorAll('.img-search').forEach(function(box){
  var sBtn=box.querySelector('.img-search-btn'),input=box.querySelector('.img-search-input'),cBtn=box.querySelector('.img-search-clear');
  function sync(){box.classList.toggle('has-value',!!input.value.trim())}
  function close(){box.classList.remove('open','has-value');sBtn.setAttribute('aria-expanded','false');input.value='';input.tabIndex=-1}
  function open(){box.classList.add('open');sBtn.setAttribute('aria-expanded','true');input.tabIndex=0;setTimeout(function(){input.focus()},140)}
  sBtn.addEventListener('click',function(){box.classList.contains('open')?close():open()});
  cBtn.addEventListener('click',function(){input.value='';sync();input.focus()});
  input.addEventListener('input',sync);
  input.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
  input.addEventListener('blur',function(){if(!input.value.trim())close()});
  document.addEventListener('pointerdown',function(e){
    if(!box.contains(e.target)&&!input.value.trim()&&box.classList.contains('open'))close();
  });
});
var themeBtn=document.getElementById('themeBtn');
themeBtn.addEventListener('click',function(){
  var d=document.body.classList.toggle('dark');
  themeBtn.textContent=d?'切换浅色':'切换深色';
});
`

const notesB = `<section class="notes">
  <div class="note-card"><h2>设计令牌 · 浅色 / 深色</h2><div class="tokens">
    <div class="tok"><span class="sw" style="background:#EFF3F1"></span>#EFF3F1 柔光基底</div>
    <div class="tok"><span class="sw" style="background:#BCEEE3"></span>#BCEEE3 薄荷光场</div>
    <div class="tok"><span class="sw" style="background:#F8D8C8"></span>#F8D8C8 杏桃光场</div>
    <div class="tok"><span class="sw" style="background:#D9D5FA"></span>#D9D5FA 淡紫光场</div>
    <div class="tok"><span class="sw" style="background:#0B5F57"></span>#0B5F57 主色墨青</div>
    <div class="tok"><span class="sw" style="background:#4FD1C0"></span>#4FD1C0 深色主色</div>
    <div class="tok">圆角 16 / 10 / 999</div>
    <div class="tok">模糊 32px / 28px / 20px</div>
  </div></div>
  <div class="note-card"><h2>编辑器全貌与落地要点</h2><ul>
    <li>四区还原 <code>Editor.tsx</code>：顶栏（标题 / 元信息 / 保存状态 / 插入 / 导出 / 发布前检查 / 复制）、左 49 组件面板、中 Markdown 源码 + 格式化工具条 + 字数状态栏 + 可拖分隔 + 手机/PC 预览、右样式设置三标签。</li>
    <li><code>AppShell.tsx</code> 侧栏与顶栏玻璃化；导航激活改玻璃胶囊；同屏 blur 层 ≤ 4，长表格不用 backdrop-filter。</li>
    <li>编辑器画布为柔光场，手机设备框改玻璃高光边；组件卡与色板统一 1px 白色高光描边。</li>
  </ul></div>
</section>`

const notesC = `<section class="notes">
  <div class="note-card"><h2>设计令牌 · 浅色 / 深色</h2><div class="tokens">
    <div class="tok"><span class="sw" style="background:#F8F7F3"></span>#F8F7F3 温纸底</div>
    <div class="tok"><span class="sw" style="background:#F0EDE5"></span>#F0EDE5 侧栏纸</div>
    <div class="tok"><span class="sw" style="background:#0B5F57"></span>#0B5F57 墨青主色</div>
    <div class="tok"><span class="sw" style="background:#C15B3B"></span>#C15B3B 朱砂点缀</div>
    <div class="tok"><span class="sw" style="background:#E6F1EC"></span>#E6F1EC Bento 主卡</div>
    <div class="tok"><span class="sw" style="background:#FBF0E7"></span>#FBF0E7 杏桃块面</div>
    <div class="tok"><span class="sw" style="background:#4FB3A2"></span>#4FB3A2 深色主色</div>
    <div class="tok">圆角 14 / 8 · 衬线标题</div>
  </div></div>
  <div class="note-card"><h2>编辑器全貌与落地要点</h2><ul>
    <li>四区还原 <code>Editor.tsx</code>：顶栏细线纸张感、左组件面板分类折叠 + 星标、中源码区 1px 细线纸张 + 朱砂光标、右样式面板三标签与精选风格卡。</li>
    <li>预览去手机壳改 1px 细线纸张 + 双层纸影；章节标题加朱砂竖线；保留 375/677 宽度切换与手机/PC 视图逻辑。</li>
    <li>概览 KPI 为 5 列 2-1-1-1 非等分 Bento；全站双层柔影、衬线页标题 + 朱砂抬头竖线、细线表头。</li>
  </ul></div>
</section>`

function html({ title, subtitle, css, notes, out }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
${css}
</style>
</head>
<body>
<div class="doc">
  <header class="doc-head">
    <div>
      <div class="eyebrow">MOGE · 14 ROUTES · FULL COVERAGE</div>
      <h1>${title}</h1>
      <p>${subtitle}</p>
    </div>
    <div class="doc-badge"><span class="pill-label">14 页面 · 含编辑器全貌</span><button class="theme-btn" id="themeBtn">切换深色</button></div>
  </header>
  <div class="page-bar"><div class="page-tabs">${tabs}</div><div class="scheme-note"><b>逐页对照：</b>两套稿的页面结构、文案与交互位置完全一致，仅视觉语言不同；文章编辑器按真实四区工作台完整还原。</div></div>
  ${body}
  ${notes}
</div>
<script>${script}</script>
</body>
</html>
`
}

const fileB = html({
  title: '方案 B · 液态玻璃（全页面稿）',
  subtitle: '参考 Apple Liquid Glass / Arc：玻璃只承担侧栏、顶栏、浮层与面板 chrome，正文与编辑区压在 88% 不透明纸面上保证对比度。覆盖全部 14 个路由页面，文章编辑器按顶栏 + 组件面板 + 源码区 + 预览区 + 样式面板四区完整还原。',
  css: cssB,
  notes: notesB,
  out: 'b',
})
const fileC = html({
  title: '方案 C · 刊物便当（全页面稿）',
  subtitle: '参考 Editorial Bento / Craft：温纸白 + 墨青朱砂双色 + 大小错落 Bento + 双层柔影 + 衬线标题。覆盖全部 14 个路由页面，文章编辑器按真实四区还原，去手机壳改细线纸张预览，保留全部控件与状态。',
  css: cssC,
  notes: notesC,
  out: 'c',
})

writeFileSync(join(dir, 'moge-full-b-liquid-glass.html'), fileB, 'utf8')
writeFileSync(join(dir, 'moge-full-c-editorial-bento.html'), fileC, 'utf8')
console.log('B bytes=' + Buffer.byteLength(fileB) + ' C bytes=' + Buffer.byteLength(fileC))
