from playwright.sync_api import sync_playwright
import base64, io, os, pathlib, sys, time
from PIL import Image, ImageDraw, ImageFont

BASE = os.environ.get("MOGE_DEMO_URL", "http://127.0.0.1:18200")
OUT_DIR = pathlib.Path(__file__).resolve().parent.parent / "public" / "screenshots"
OUT_DIR.mkdir(parents=True, exist_ok=True)
PASSWORD = "MogeDemo123"
VIEWPORT = {"width": 1500, "height": 920}


def font(size: int):
    for candidate in [
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\msyhbd.ttc",
        r"C:\Windows\Fonts\simhei.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]:
        if os.path.exists(candidate):
            try:
                return ImageFont.truetype(candidate, size)
            except Exception:
                continue
    return ImageFont.load_default()


def make_demo_image(title: str, subtitle: str, size=(900, 620), palette=("0f766e", "5eada2")) -> bytes:
    w, h = size
    img = Image.new("RGB", (w, h), "#f6f8f7")
    px = img.load()
    c1 = tuple(int(palette[0][i : i + 2], 16) for i in (0, 2, 4))
    c2 = tuple(int(palette[1][i : i + 2], 16) for i in (0, 2, 4))
    for y in range(h):
        for x in range(w):
            t = (x / w * 0.65 + y / h * 0.35)
            r = int(c1[0] * (1 - t) + c2[0] * t)
            g = int(c1[1] * (1 - t) + c2[1] * t)
            b = int(c1[2] * (1 - t) + c2[2] * t)
            px[x, y] = (r, g, b)
    draw = ImageDraw.Draw(img, "RGBA")
    draw.ellipse((w - 330, -160, w + 70, 240), fill=(255, 255, 255, 36))
    draw.ellipse((-90, h - 220, 240, h + 110), fill=(255, 255, 255, 28))
    draw.rounded_rectangle((70, 90, w - 70, h - 90), radius=30, fill=(255, 255, 255, 230))
    draw.text((130, 170), title, fill="#0f2f2b", font=font(64))
    draw.text((134, 285), subtitle, fill="#44605b", font=font(32))
    draw.line((134, h - 190, w - 150, h - 190), fill="#c9dcd7", width=3)
    draw.text((134, h - 165), "墨格 MOGE · 素材示例", fill="#7a918b", font=font(26))
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def main():
    avatar_bytes = make_demo_image("墨", "有颜设计", size=(360, 360), palette=("0f766e", "0b5f57"))
    images = {
        "editorial-cover.png": make_demo_image("春日排版", "封面视觉示例", palette=("0f766e", "5eada2")),
        "tea-card.png": make_demo_image("人物专访", "暖棕色卡片", palette=("9a5b2d", "e07a5f")),
        "weekend-poster.png": make_demo_image("周末读书会", "活动预告海报", palette=("3b5bdb", "74c0fc")),
        "misc-note.png": make_demo_image("排版笔记", "配图素材", palette=("2b8a3e", "8ce99a")),
    }
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        ctx = browser.new_context(viewport=VIEWPORT, device_scale_factor=1)
        page = ctx.new_page()

        page.goto(f"{BASE}/login", wait_until="networkidle")
        page.wait_for_timeout(500)
        if page.locator("#confirm").count():
            page.locator("#password").fill(PASSWORD)
            page.locator("#confirm").fill(PASSWORD)
            page.get_by_role("button", name="创建管理员并进入").click()
        else:
            page.locator("#password").fill(PASSWORD)
            page.get_by_role("button", name="登录", exact=True).click()
        page.wait_for_timeout(1200)
        page.wait_for_url("**/dashboard", timeout=10000)

        # 登录页截图（管理员已初始化后，新会话访问 /login 即登录表单）
        login_ctx = browser.new_context(viewport=VIEWPORT, device_scale_factor=1)
        login_page = login_ctx.new_page()
        login_page.goto(f"{BASE}/login", wait_until="networkidle")
        login_page.wait_for_timeout(500)
        login_page.screenshot(path=str(OUT_DIR / "login.jpg"), type="jpeg", quality=84)
        login_ctx.close()

        # 使用页面内 fetch 注入演示数据（驱动真实界面渲染）
        def api(path, method="GET", body=None, headers=None):
            return page.evaluate(
                """async ({ path, method, body, headers }) => {
                  const res = await fetch(path, {
                    method,
                    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(headers || {}) },
                    body: body ? JSON.stringify(body) : undefined,
                    credentials: 'same-origin',
                  });
                  const text = await res.text();
                  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
                  return text ? JSON.parse(text) : null;
                }""",
                {"path": path, "method": method, "body": body, "headers": headers or {}},
            )

        accounts = api("/api/accounts")["items"]
        account = next((a for a in accounts if a["name"] == "有颜设计"), None)
        if account is None:
            account = api("/api/accounts", "POST", {
                "name": "有颜设计", "description": "设计类内容公众号", "color": "#0b7285", "avatar": ""
            })
        aid = account["id"]
        page.evaluate("id => localStorage.setItem('moge-account-id', id)", aid)
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(600)
        hdr = {"X-Account-Id": aid}

        # 头像上传
        avatar_b64 = base64.b64encode(avatar_bytes).decode()
        page.evaluate(
            """async ({ aid, b64 }) => {
              const bin = atob(b64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              const form = new FormData();
              form.append('file', new File([bytes], 'avatar.png', { type: 'image/png' }));
              const res = await fetch(`/api/accounts/${aid}/avatar`, { method: 'POST', body: form, credentials: 'same-origin' });
              if (!res.ok) throw new Error(await res.text());
            }""",
            {"aid": aid, "b64": avatar_b64},
        )

        # 分组与图片
        groups = api("/api/upload-groups", headers=hdr)["items"]
        def ensure_group(name):
            g = next((x for x in groups if x["name"] == name), None)
            if g:
                return g
            created = api("/api/upload-groups", "POST", {"name": name}, headers=hdr)
            groups.append(created)
            return created
        g_cover = ensure_group("封面")
        g_people = ensure_group("人物专访")
        g_misc = ensure_group("配图")

        # 幂等：先清空演示账号已有素材，避免重复运行后出现翻倍卡片
        existing_uploads = api("/api/uploads", headers=hdr)["items"]
        existing_names = [u["name"] for u in existing_uploads]
        if existing_names:
            api("/api/uploads/batch-delete", "POST", {"names": existing_names}, headers=hdr)

        def upload(fname, title, subtitle, group_id="", keywords="", palette=("0f766e", "5eada2")):
            data = make_demo_image(title, subtitle, palette=palette)
            b64 = base64.b64encode(data).decode()
            item = page.evaluate(
                """async ({ b64, fname, groupId, keywords, aid }) => {
                  const bin = atob(b64);
                  const bytes = new Uint8Array(bin.length);
                  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                  const form = new FormData();
                  form.append('file', new File([bytes], fname, { type: 'image/png' }));
                  if (groupId) form.append('group_id', groupId);
                  if (keywords) form.append('keywords', keywords);
                  const res = await fetch('/api/uploads', {
                    method: 'POST', body: form, credentials: 'same-origin', headers: { 'X-Account-Id': aid },
                  });
                  if (!res.ok) throw new Error(await res.text());
                  return res.json();
                }""",
                {"b64": b64, "fname": fname, "groupId": group_id, "keywords": keywords, "aid": aid},
            )
            return item

        img_cover = upload("editorial-cover.png", "春日排版", "封面视觉示例", g_cover["id"], "封面, 春日, 排版", ("0f766e", "5eada2"))
        img_people = upload("tea-card.png", "人物专访", "暖棕色卡片", g_people["id"], "人物, 专访, 暖棕", ("9a5b2d", "e07a5f"))
        img_poster = upload("weekend-poster.png", "周末读书会", "活动预告海报", g_cover["id"], "活动, 海报, 书会", ("3b5bdb", "74c0fc"))
        img_misc = upload("misc-note.png", "排版笔记", "配图素材", "", "笔记, 配图", ("2b8a3e", "8ce99a"))

        # 文章
        articles = api("/api/articles?limit=50", headers=hdr)["items"]
        def ensure_article(title, body, author="墨格编辑", summary="", status="draft"):
            existing = next((a for a in articles if a["title"] == title), None)
            if existing:
                detail = api(f"/api/articles/{existing['id']}", headers=hdr)
                if (
                    detail["body"] != body
                    or detail.get("author") != author
                    or detail.get("summary") != summary
                    or detail.get("status") != status
                ):
                    detail = api(f"/api/articles/{detail['id']}", "PUT", {
                        **detail, "body": body, "author": author, "summary": summary, "status": status,
                    }, headers=hdr)
                    articles[articles.index(existing)] = detail
                return detail
            created = api("/api/articles", "POST", {"title": title, "body": body}, headers=hdr)
            if status != created["status"] or author != created.get("author") or summary != created.get("summary"):
                created = api(f"/api/articles/{created['id']}", "PUT", {
                    **created, "author": author, "summary": summary, "status": status,
                }, headers=hdr)
            articles.append(created)
            return created

        main_body = f"""# 把春天装进公众号

> 一篇推文从灵感到发布，不只是写字，更是把内容的呼吸感排出来。

春天适合轻盈的版式：留白多一点，颜色淡一点，让读者在滑动屏幕时也能感到微风。

## 三个排版小原则

1. **先定层级**：标题、小标题、正文、图注各有节奏
2. **控制颜色**：一篇推文只保留一个主色，其余用中性色
3. **图文有呼吸**：段落之间留出间距，图片配一行说明

![春日排版封面]({img_cover['url']})

## 配图与样式

在墨格中，你可以把常用配色整理成全局样式方案，所有公众号都能直接复用。

```js
const theme = {{ primary: '#0f766e', font: 'PingFang SC' }}
console.log('让排版更简单', theme.primary)
```

| 元素 | 建议 |
| --- | --- |
| 主色 | 每篇只用一个主题色 |
| 字号 | 正文 15-16px 更适合手机阅读 |
| 配图 | 宽度统一、间距一致 |

> 小提示：复制到公众号前，先在手机预览里检查一遍标题换行和图片裁切。
"""
        main_article = ensure_article(
            "把春天装进公众号：墨格排版指南", main_body, author="有颜设计",
            summary="从层级、配色到配图，一篇适合春天主题的公众号排版实战笔记。", status="published",
        )
        ensure_article(
            "三月推文排期与选题清单",
            "# 三月推文排期\n\n- [ ] 春日上新\n- [ ] 用户故事\n- [ ] 周末书单",
            status="draft", summary="三月内容日历草稿，待补充选题。",
        )
        ensure_article(
            "编辑手记：一篇推文的诞生",
            "# 编辑手记\n\n一篇推文从选题到发布往往要经过 **5 轮打磨**。\n\n> 好排版是看不见的。",
            status="published", summary="记录编辑团队的真实工作流与排版心得。",
        )
        ensure_article(
            "活动预告｜周末读书会",
            "# 周末读书会\n\n时间：周六 14:00\n\n地点：城市书房二层\n\n欢迎带着你喜欢的一本书来。",
            status="draft", summary="线下读书会活动预告，可复制到公众号。",
        )

        # MCP 示例令牌（列表中只显示前缀）
        tokens = api("/api/mcp-tokens")["items"]
        if not any(t["name"] == "示例 AI 客户端" for t in tokens):
            api("/api/mcp-tokens", "POST", {
                "name": "示例 AI 客户端", "scopes": ["article:write", "article:read"],
                "account_ids": [aid], "expires_in_days": 30,
            }, headers=hdr)

        # 截图：管理页面
        page.goto(f"{BASE}/dashboard", wait_until="networkidle")
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT_DIR / "dashboard.jpg"), type="jpeg", quality=84)

        page.goto(f"{BASE}/accounts", wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT_DIR / "accounts.jpg"), type="jpeg", quality=84)

        page.goto(f"{BASE}/articles", wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT_DIR / "articles.jpg"), type="jpeg", quality=84)

        page.goto(f"{BASE}/templates", wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT_DIR / "templates.jpg"), type="jpeg", quality=84)

        # 图片库：默认视图
        page.goto(f"{BASE}/images", wait_until="networkidle")
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT_DIR / "images.jpg"), type="jpeg", quality=84)

        # 图片库：选中状态条
        boxes = page.locator('[role="checkbox"]')
        if boxes.count() >= 2:
            boxes.nth(0).click()
            boxes.nth(1).click()
            page.wait_for_timeout(450)
            page.screenshot(path=str(OUT_DIR / "images-selection.jpg"), type="jpeg", quality=84)
            page.get_by_role("button", name="取消选择").click()
            page.wait_for_timeout(200)

        # 图片预览
        page.locator('button[title="点击预览图片"]').first.click()
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT_DIR / "image-preview.jpg"), type="jpeg", quality=84)
        page.get_by_role("dialog").get_by_role("button", name="关闭", exact=True).last.click()
        page.wait_for_timeout(250)

        # 编辑器：隐藏左侧组件面板可选；保留样式面板展示完整工作台
        page.goto(f"{BASE}/design/{main_article['id']}", wait_until="networkidle")
        page.wait_for_timeout(1800)
        # 关闭可能出现的提示 toast 影响
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        page.screenshot(path=str(OUT_DIR / "editor.jpg"), type="jpeg", quality=84)

        # 样式方案页放在编辑器之后截图：编辑器首次打开会创建默认方案
        presets = api("/api/presets")["items"]
        if not any(p["name"] == "春日清新" for p in presets):
            api("/api/presets", "POST", {
                "name": "春日清新",
                "css": "/* 春日清新：适用于生活与设计类文章 */\np { line-height: 1.8; letter-spacing: 0.04em; }",
                "style": {},
            })
        page.goto(f"{BASE}/presets", wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT_DIR / "presets.jpg"), type="jpeg", quality=84)

        page.goto(f"{BASE}/backup", wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT_DIR / "backup.jpg"), type="jpeg", quality=84)

        page.goto(f"{BASE}/mcp-access", wait_until="networkidle")
        page.wait_for_timeout(600)
        page.get_by_role("tab", name="MCP 接入").click()
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT_DIR / "mcp.jpg"), type="jpeg", quality=84)
        page.get_by_role("tab", name="Skills").click()
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT_DIR / "mcp-skills.jpg"), type="jpeg", quality=84)

        page.goto(f"{BASE}/settings", wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT_DIR / "settings.jpg"), type="jpeg", quality=84)

        # 账号切换器展开态
        page.goto(f"{BASE}/dashboard", wait_until="networkidle")
        page.wait_for_timeout(600)
        page.locator('button[aria-label="切换公众号"]').first.click()
        page.wait_for_timeout(350)
        page.screenshot(path=str(OUT_DIR / "account-switcher.jpg"), type="jpeg", quality=84)

        browser.close()
    print("screenshots written to", OUT_DIR)


if __name__ == "__main__":
    main()
