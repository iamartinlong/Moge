import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'F:/Chatty-Go/Development/Moge/docs/design/folio'
const out = 'F:/Chatty-Go/Development/Moge/docs/design/moge-editor-folio.html'
const css = readFileSync(join(dir, 'editor.css'), 'utf8')
const body = readFileSync(join(dir, 'editor.html'), 'utf8')

const script = `
function single(nodes){
  nodes.forEach(function(n){
    n.addEventListener('click',function(){nodes.forEach(function(x){x.classList.remove('on')});n.classList.add('on')});
  });
}
single(Array.from(document.querySelectorAll('.sp-scope span')));
single(Array.from(document.querySelectorAll('#styList .sty')));
single(Array.from(document.querySelectorAll('#themeSeg span')));
single(Array.from(document.querySelectorAll('#swRow i')));
single(Array.from(document.querySelectorAll('#sizeSeg span')));
single(Array.from(document.querySelectorAll('#styleTabs span')));
single(Array.from(document.querySelectorAll('#viewSeg span')));
document.querySelectorAll('#viewSeg span').forEach(function(s,i){
  s.addEventListener('click',function(){
    document.getElementById('previewFolio').classList.toggle('phone',i===0);
  });
});
var ed=document.getElementById('ed');
var tl=document.getElementById('toggleLeft'),tr=document.getElementById('toggleRight');
tl.addEventListener('click',function(){var h=ed.classList.toggle('hide-left');tl.classList.toggle('on',!h)});
tr.addEventListener('click',function(){var h=ed.classList.toggle('hide-right');tr.classList.toggle('on',!h)});
var it=document.getElementById('indentToggle');
it.addEventListener('click',function(){it.classList.toggle('on')});
var deckBtn=document.getElementById('deckBtn');
deckBtn.addEventListener('click',function(){
  var light=document.body.classList.toggle('light-deck');
  deckBtn.textContent=light?'切回暗色工具台':'切换浅色工具台';
});
`

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MOGE · 文章编辑器对开稿纸重构版</title>
<style>
${css}
</style>
</head>
<body>
<div class="doc">
  <header class="doc-head">
    <div>
      <div class="doc-tag">MOGE · ARTICLE EDITOR · FULL REBUILD</div>
      <h1>对开稿纸工作台 · 文章编辑器重构版</h1>
      <p>暗色工具台包围暖白对开稿纸：左页 Markdown 源码、右页成稿预览，共享同一页眉与页脚基线，视线从左向右连续流动。顶栏、49 组件、格式化工具条、样式面板全部按真实 Editor.tsx 保留。</p>
    </div>
    <div class="doc-acts"><button class="doc-btn" id="deckBtn">切换浅色工具台</button></div>
  </header>
  ${body}
</div>
<script>${script}</script>
</body>
</html>
`

writeFileSync(out, html, 'utf8')
console.log('folio bytes=' + Buffer.byteLength(html))
