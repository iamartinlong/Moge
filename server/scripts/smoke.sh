#!/usr/bin/env bash
# 墨格 MOGE 后端接口冒烟测试。
# 用法：先起服务，再 bash server/scripts/smoke.sh [base]
# 注意：所有含中文的请求体/查询串一律走文件，不放在 argv —— Git Bash 会把非 ASCII
#       参数按活动代码页（简中机器是 CP936）交给 Windows 原生 curl.exe，导致乱码误判。
#       而 mingw curl 认不出 name@/f/... 这种 POSIX 路径（会静默当成空数据，检索等于没带 q），
#       所以文件参数一律先经 wpath 转成 F:/... 形式。
set -u
SRCDIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
BIN="${WEDITOR_BIN:-$SRCDIR/bin/weditor.exe}"
D="$SRCDIR/.tmp-smoke"
rm -rf "$D"; mkdir -p "$D"
# 每次跑都用全新的数据目录：上一轮留下的文章会让检索断言假性失败
DATA="$D/data"
PORT="${PORT:-18085}"
B="${1:-http://127.0.0.1:$PORT/api}"
wpath() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
npath() { if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
zip_list() {
  if command -v unzip >/dev/null 2>&1; then unzip -l "$1" 2>/dev/null
  elif command -v python3 >/dev/null 2>&1; then python3 -m zipfile -l "$1" 2>/dev/null
  elif command -v python >/dev/null 2>&1; then python -m zipfile -l "$1" 2>/dev/null
  fi
}

if [ $# -eq 0 ]; then
  "$BIN" -addr "127.0.0.1:$PORT" -data "$(npath "$DATA")" >"$D/server.log" 2>&1 &
  SRV=$!
  trap 'kill $SRV 2>/dev/null' EXIT
  for i in $(seq 1 30); do curl -s -m 2 "$B/health" >/dev/null 2>&1 && break; sleep 1; done
fi
pass=0; fail=0
ok()  { echo "PASS  $1"; pass=$((pass+1)); }
bad() { echo "FAIL  $1"; echo "      $2"; fail=$((fail+1)); }
has() { case "$2" in *"$1"*) ok "$3";; *) bad "$3" "缺少片段: $1 — 实际: $(printf '%s' "${2:0:200}" | cat -v)";; esac; }

j() { printf '%s' "$2" > "$D/$1"; }            # j <名字> <内容> -> 写 JSON 载荷文件
post() { curl -sS -X POST "$B$1" -H 'Content-Type: application/json' --data-binary "@$(wpath "$D/$2")"; }
put()  { curl -sS -X PUT  "$B$1" -H 'Content-Type: application/json' --data-binary "@$(wpath "$D/$2")"; }
# qsearch <词> -> 中文检索走 --data-urlencode name@file
qsearch() { printf '%s' "$1" > "$D/q.txt"; curl -sS -G "$B/articles" --data-urlencode "q@$(wpath "$D/q.txt")"; }

for i in $(seq 1 30); do curl -s -m 2 "$B/health" >/dev/null 2>&1 && break; sleep 1; done
H=$(curl -s "$B/health")
has '"status":"ok"' "$H" "health 可访问"
has '"fts":true' "$H" "SQLite FTS5(trigram) 可用"
# health 不再回传数据目录绝对路径：页面里不需要它，泄漏出去等于告诉别人文件在哪
case "$H" in
  *data_dir*) bad "health 不应含 data_dir" "实际: $H";;
  *) ok "health 未泄漏数据目录";;
esac
# 自己起服务时数据目录就是 $DATA；传入 base 时无法得知，相关断言自动跳过
DATA_DIR="$DATA"
[ $# -eq 0 ] || DATA_DIR=""

# 初始化管理员账号并保存 Cookie；后续所有 curl 自动带登录态
j setup.json '{"username":"admin","password":"smoke-test-pass"}'
command curl -sS -c "$D/cookies.txt" -X POST "$B/auth/setup" -H 'Content-Type: application/json' --data-binary "@$(wpath "$D/setup.json")" >"$D/setup.out"
grep -q '"token"' "$D/setup.out" && ok "首次启动设置管理员并签发 JWT" || bad "首次设置管理员" "$(cat "$D/setup.out")"
curl() { command curl -b "$D/cookies.txt" "$@"; }

j a1.json '{"title":"微信公众号排版测试","body":"第一段正文，包含中文检索词青苹果。"}'
ID=$(post /articles a1.json | sed -nE 's/.*"id":"([^"]+)".*/\1/p')
[ -n "$ID" ] && ok "创建文章 id=$ID" || bad "创建文章" "$(post /articles a1.json)"
has "$ID" "$(curl -s "$B/articles?limit=5")" "列表包含新文章"

G=$(curl -s "$B/articles/$ID")
has '微信公众号排版测试' "$G" "UTF-8 中文标题原样返回"
has '第一段正文' "$G" "读取正文"

j a2.json '{"title":"改过的标题","summary":"摘要内容","status":"draft","style":{"color":"#07c160","size":"17px"},"body":"改过的正文 西瓜皮"}'
U=$(put "/articles/$ID" a2.json)
has '改过的标题' "$U" "更新标题（UTF-8 保真）"
has '"color":"#07c160"' "$U" "文章级 style 落库"
has '西瓜皮' "$(curl -s "$B/articles/$ID")" "正文已覆盖"

# 磁盘文件是真相源：md 里应能直接 grep 到中文与 front matter
if [ -n "$DATA_DIR" ]; then
  MD="$DATA_DIR/accounts/default/articles/$ID.md"
  if [ -f "$MD" ]; then
    grep -q 'title: 改过的标题' "$MD" && ok "磁盘 md 含 front matter 标题" || bad "磁盘 md 标题" "$(head -8 "$MD" | cat -v)"
    grep -q '西瓜皮' "$MD" && ok "磁盘 md 含正文" || bad "磁盘 md 正文" "$(head -8 "$MD" | cat -v)"
  else
    bad "磁盘 md 文件存在" "未找到 $MD"
  fi
fi

has '"total":0' "$(qsearch '青苹果')" "旧正文关键词已失效"
has '"total":1' "$(qsearch '西瓜皮')" "trigram 命中正文新词"
has '"total":1' "$(qsearch '改过')" "短词走 LIKE 命中标题"
has '"total":0' "$(qsearch '不存在的词')" "无命中返回空"

CODE=$(curl -s -o /dev/null -w '%{http_code}' "$B/articles/..%2F..%2Fx")
[ "$CODE" = "404" ] && ok "路径穿越 id 被拒(404)" || bad "路径穿越 id" "HTTP $CODE"
CODE=$(curl -s -o /dev/null -w '%{http_code}' "$B/articles/nonexistent123")
[ "$CODE" = "404" ] && ok "不存在的文章 404" || bad "不存在的文章" "HTTP $CODE"

# ---- 跨源写防护：服务只听回环，但浏览器里任何页面都能盲发请求到 127.0.0.1 ----
code() { curl -s -o "$D/last.txt" -w '%{http_code}' "$@"; }
PUTA="/articles/$ID"
j a2b.json '{"title":"跨源试探","summary":"摘要内容","status":"draft","style":{},"body":"改过的正文 西瓜皮"}'
C=$(code -X PUT "$B$PUTA" -H 'Content-Type: application/json' -H 'Origin: http://evil.example' --data-binary "@$(wpath "$D/a2b.json")")
[ "$C" = "403" ] && ok "外站 Origin 的写请求被拒(403)" || bad "外站 Origin 写" "HTTP $C $(cat "$D/last.txt")"
C=$(code -X PUT "$B$PUTA" -H 'Content-Type: application/json' -H 'Sec-Fetch-Site: cross-site' --data-binary "@$(wpath "$D/a2b.json")")
[ "$C" = "403" ] && ok "Sec-Fetch-Site: cross-site 被拒(403)" || bad "cross-site 写" "HTTP $C"
C=$(code -X DELETE "$B/articles/$ID" -H 'Host: evil.example')
[ "$C" = "403" ] && ok "非回环 Host（DNS rebinding 形态）被拒(403)" || bad "伪造 Host 写" "HTTP $C"
C=$(code -X POST "$B/import" -H 'Origin: http://evil.example' --data-binary "@$(wpath "$D/a2b.json")")
[ "$C" = "403" ] && ok "跨源 import 上传被拒(403)" || bad "跨源 import" "HTTP $C"
# 本机页面（vite 5173 也是回环主机）与无 Origin 的脚本必须照常能写
C=$(code -X PUT "$B$PUTA" -H 'Content-Type: application/json' -H 'Origin: http://localhost:5173' --data-binary "@$(wpath "$D/a2b.json")")
[ "$C" = "200" ] && ok "回环 Origin 的写请求放行(200)" || bad "回环 Origin 写" "HTTP $C $(cat "$D/last.txt")"
C=$(code -X PUT "$B$PUTA" -H 'Content-Type: application/json' -H 'Sec-Fetch-Site: same-origin' --data-binary "@$(wpath "$D/a2b.json")")
[ "$C" = "200" ] && ok "同源写请求放行(200)" || bad "同源写" "HTTP $C"

# ---- Reindex 要回写 author：漏掉这一列时，导入还原后列表里的作者会停在旧值 ----
j a4.json '{"title":"索引重建验证","summary":"摘要","author":"排版测试员","status":"draft","style":{},"body":"正文 C"}'
RID=$(post /articles a4.json | sed -nE 's/.*"id":"([^"]+)".*/\1/p')
j a5.json '{"title":"索引重建验证","summary":"摘要","author":"新作者名","status":"draft","style":{},"body":"正文 C"}'
put "/articles/$RID" a5.json >/dev/null
post /reindex a5.json >/dev/null   # 占位 body 无碍：reindex 不读请求体
LIST=$(curl -s "$B/articles?limit=50")
has '"author":"新作者名"' "$LIST" "Reindex 后列表里的作者已更新"

j p1.json '{"name":"方案1","css":"p{color:red}","style":{"theme":"default"}}'
P=$(post /presets p1.json)
PID=$(printf '%s' "$P" | sed -nE 's/.*"id":"([^"]+)".*/\1/p')
[ -n "$PID" ] && ok "创建样式方案" || bad "创建样式方案" "$P"
PL=$(curl -s "$B/presets")
has '方案1' "$PL" "样式方案名称 UTF-8 保真"
has 'color:red' "$PL" "样式方案 CSS 保真"
j p2.json '{"name":"待删方案","css":"p{color:blue}"}'
DID=$(post /presets p2.json | sed -nE 's/.*"id":"([^"]+)".*/\1/p')
[ "$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$B/presets/$DID")" = "204" ] && ok "删除自定义样式方案" || bad "删除样式方案" "非 204"
[ "$(curl -s "$B/presets" | grep -c '待删方案')" = "0" ] && ok "删除后列表不再含该方案" || bad "删除后列表" "仍能查到待删方案"

S=$(curl -s -X PUT "$B/settings" -H 'Content-Type: application/json' -d '{"theme":"dark","size":"17px"}')
has '"theme":"dark"' "$S" "全局设置写入"
has '"size":"17px"' "$(curl -s "$B/settings")" "全局设置读回"

BK="$D/bk.zip"
curl -s -o "$BK" "$B/backup"
zip_list "$BK" | grep -q "$ID.md" && ok "backup 含文章文件" || bad "backup" "没有 $ID.md：$(zip_list "$BK" | head -4)"
zip_list "$BK" | grep -q 'snapshot.json' && ok "backup 含 snapshot.json" || bad "backup snapshot" "$(zip_list "$BK" | head -4)"

curl -s -X DELETE "$B/articles/$ID" >/dev/null
has '"total":0' "$(qsearch '西瓜皮')" "删除后检索不到"
# 包里有几篇就该还原几篇：写死篇数会让前面新增的用例把这个断言带崩
EXPECT=$(zip_list "$BK" | grep -c 'articles/.*\.md')
IMP=$(curl -sS -X POST "$B/import" -F "archive=@$(wpath "$BK")")
case "$IMP" in
  *"\"imported_articles\":$EXPECT"*) ok "import 还原包内全部 $EXPECT 篇";;
  *) bad "import 篇数" "期望 $EXPECT 篇 — 实际: $IMP";;
esac
G2=$(curl -s "$B/articles/$ID")
has '西瓜皮' "$G2" "import 后正文一致"
has '方案1' "$(curl -s "$B/presets")" "import 后样式方案回来"

# 备份包要声明真实字节数：没有 Content-Length 时半截包也会被当成成功下载
CL=$(curl -s -D - -o "$D/bk2.zip" "$B/backup" | tr -d '\r' | sed -nE 's/^Content-Length: ([0-9]+)$/\1/p')
SZ=$(wc -c < "$D/bk2.zip" | tr -d ' ')
[ -n "$CL" ] && [ "$CL" = "$SZ" ] && ok "backup 的 Content-Length 与实际字节一致($CL)" || bad "backup Content-Length" "头=$CL 实际=$SZ"

# 坏包必须报错，不能静默收下（以前 LimitReader 会把超长文章截断着导入）
C=$(code -X POST "$B/import" -H 'Content-Type: application/zip' --data '这不是压缩包')
[ "$C" = "400" ] && ok "非 zip 请求体报 400" || bad "非 zip 导入" "HTTP $C"
C=$(code -X POST "$B/import" -H 'Content-Type: application/zip' --data '')
[ "$C" = "400" ] && ok "空包体报 400（不是静默成功）" || bad "空包体" "HTTP $C"

# MCP 访问令牌：创建后应返回只展示一次的明文令牌
j tok.json '{"name":"smoke","scopes":["article:write"],"expires_in_days":30}'
TOKJSON=$(post /mcp-tokens tok.json)
has '"token":"mg_pat_' "$TOKJSON" "创建 MCP 访问令牌"
has '"scopes":["article:write"]' "$TOKJSON" "MCP 令牌权限范围正确"

# 无凭据访问受保护接口必须 401
C=$(command curl -s -o /dev/null -w '%{http_code}' "$B/articles")
[ "$C" = "401" ] && ok "未登录访问文章接口被拒(401)" || bad "未登录访问" "HTTP $C"

j a3.json '{"title":"第二篇","body":"正文 B"}'
post /articles a3.json >/dev/null
[ "$(curl -s "$B/articles?limit=5" | grep -o '"id"' | wc -l)" -ge 2 ] && ok "支持多篇文章并存" || bad "支持多篇文章" "列表不足 2 篇"

# 文件是真相源：把数据目录复制一份、只删索引库，新进程应能完全自愈
if [ -n "$DATA_DIR" ]; then
  HEAL="$D/heal"
  rm -rf "$HEAL"; mkdir -p "$HEAL"
  cp -r "$DATA_DIR/." "$HEAL/" 2>/dev/null
  rm -f "$HEAL/accounts/default/index.db" "$HEAL/accounts/default/index.db-wal" "$HEAL/accounts/default/index.db-shm"
  HB=http://127.0.0.1:18082/api
  nohup "$BIN" -addr 127.0.0.1:18082 -data "$(npath "$HEAL")" >"$D/heal.log" 2>&1 &
  HPID=$!
  for i in $(seq 1 30); do curl -s -m 2 "$HB/health" >/dev/null 2>&1 && break; sleep 1; done
  HL=$(curl -s "$HB/articles?limit=10")
  EXPECTED=$(ls "$HEAL/accounts/default/articles"/*.md 2>/dev/null | wc -l | tr -d ' ')
  TOTAL=$(printf '%s' "$HL" | sed -nE 's/.*"total":([0-9]+).*/\1/p')
  [ -n "$TOTAL" ] && [ "$TOTAL" = "$EXPECTED" ] && ok "删除索引后凭 md 文件自愈（$EXPECTED 篇全回）" || bad "自愈" "期望 $EXPECTED 篇，实际: ${HL:0:200}"
  kill $HPID 2>/dev/null
fi

echo "----- 通过 $pass / 失败 $fail -----"
[ "$fail" -eq 0 ]
