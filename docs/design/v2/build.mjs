import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'F:/Chatty-Go/Development/Moge/docs/design/v2'
const out = 'F:/Chatty-Go/Development/Moge/docs/design/moge-v2-workbench.html'
const css = readFileSync(join(dir, 'workbench.css'), 'utf8')
const body = readFileSync(join(dir, 'body.html'), 'utf8')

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
const tabs = views.map(([k, v]) => `<button class="page-tab${k === 'dashboard' ? ' on' : ''}" data-view="${k}">${v}</button>`).join('')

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
  var t=document.getElementById(key);
  if(t) t.classList.add('on');
  if(fullViews[key]){
    shell.style.display='none';
  }else{
    shell.style.display='flex';
    if(crumb) crumb.textContent=titles[key]||'';
    document.querySelectorAll('[data-nav]').forEach(function(a){
      a.classList.toggle('on',a.getAttribute('data-nav')===key);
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
document.querySelectorAll('.isearch').forEach(function(box){
  var sBtn=box.querySelector('.isearch-btn'),input=box.querySelector('.isearch-input'),cBtn=box.querySelector('.isearch-clear');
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
function singleToggle(nodes,clickNode){
  nodes.forEach(function(n){
    n.addEventListener('click',function(){nodes.forEach(function(x){x.classList.remove('on')});n.classList.add('on');if(clickNode)clickNode(n)});
  });
}
document.querySelectorAll('.ed-scope').forEach(function(g){singleToggle(Array.from(g.querySelectorAll('span')))});
document.querySelectorAll('.chips').forEach(function(g){singleToggle(Array.from(g.querySelectorAll('.chip')))});
document.querySelectorAll('.seg').forEach(function(g){singleToggle(Array.from(g.querySelectorAll('span')))});
document.querySelectorAll('.sk-list').forEach(function(g){singleToggle(Array.from(g.querySelectorAll('.sk')))});
function setDark(on){
  document.body.classList.toggle('dark',on);
  var btn=document.getElementById('themeBtn');
  if(btn) btn.textContent=on?'切换浅色':'切换深色';
  document.querySelectorAll('.theme-opt').forEach(function(o){
    o.classList.toggle('on',o.querySelector('.ts').classList.contains('dark')===on);
  });
}
var themeBtn=document.getElementById('themeBtn');
if(themeBtn) themeBtn.addEventListener('click',function(){setDark(!document.body.classList.contains('dark'))});
document.querySelectorAll('.theme-opt').forEach(function(o){
  o.addEventListener('click',function(){setDark(o.querySelector('.ts').classList.contains('dark'))});
});
`

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MOGE V2 · Slate Workbench（全页面稿）</title>
<style>
${css}
</style>
</head>
<body>
<div class="doc">
  <header class="doc-head">
    <div>
      <div class="doc-tag">MOGE · 14 ROUTES · FULL REBUILD</div>
      <h1>Slate Workbench · 完整重构版</h1>
      <p>冷中性灰工作台 + 群青单色强调；细线、对齐与密度建立层级，不用玻璃、Bento、渐变与装饰性竖线。主框架侧栏 260px / 顶栏 56px 与全部路由、控件位置保持不变。</p>
    </div>
    <div class="doc-badge"><span class="tag">14 页面 · 含编辑器全貌</span><button class="theme-btn" id="themeBtn">切换深色</button></div>
  </header>
  <div class="page-bar"><div class="page-tabs">${tabs}</div><span class="page-note">逐页对照：内容与控件位置与真实代码一致，仅视觉语言整体重构。</span></div>
  ${body}
</div>
<script>${script}</script>
</body>
</html>
`

writeFileSync(out, html, 'utf8')
console.log('v2 bytes=' + Buffer.byteLength(html))
