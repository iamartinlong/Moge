#!/usr/bin/env python3
"""核心功能端到端回归（非绘图）：登录/改密、公众号、文章、编辑器安全、图片库、备份、MCP。

依赖：Python 3.10+ 与 Playwright（pip install playwright && playwright install chromium）。
默认会自动启动 server/bin/moge(.exe) 并使用全新临时数据目录；
也可用 --base-url 指向一个已启动、尚未初始化管理员的全新实例。

用法：
  python scripts/e2e/core_mvp.py
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ACCOUNT_HEADER = "X-Account-Id"
TINY_PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_health(base: str) -> None:
    for _ in range(60):
        try:
            with urllib.request.urlopen(base + "/api/health", timeout=2) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError("服务未就绪: " + base)


def start_server(workdir: Path) -> tuple[subprocess.Popen, str]:
    env_bin = os.environ.get("MOGE_BIN", "").strip()
    candidates = [Path(env_bin)] if env_bin else []
    candidates += [ROOT / "server" / "bin" / "moge.exe", ROOT / "server" / "bin" / "moge"]
    binary = next((p for p in candidates if p.exists()), None)
    if binary is None:
        raise RuntimeError("未找到 server/bin/moge(.exe)，请先执行 bash scripts/build.sh")
    port = free_port()
    data_dir = workdir / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen(
        [str(binary), "-addr", f"127.0.0.1:{port}", "-data", str(data_dir), "-open=false"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    base = f"http://127.0.0.1:{port}"
    wait_health(base)
    return proc, base


def mcp_call(base: str, token: str, method: str, params: dict, req_id: int) -> dict:
    payload = json.dumps({"jsonrpc": "2.0", "id": req_id, "method": method, "params": params}).encode(
        "utf-8"
    )
    req = urllib.request.Request(
        base + "/mcp",
        data=payload,
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as res:
        body = res.read().decode("utf-8").strip()
    if not body:
        return {}
    if body.startswith("data:") or body.startswith("event:"):
        for line in body.splitlines():
            if line.startswith("data:"):
                return json.loads(line[5:].strip())
    return json.loads(body)


def mcp_tool_text(resp: dict) -> str:
    result = resp.get("result") or {}
    parts = []
    for item in result.get("content") or []:
        if item.get("type") == "text":
            parts.append(item.get("text") or "")
    return "\n".join(parts)


def run_flow(playwright, base: str, artifacts: Path) -> None:
    browser = playwright.chromium.launch(headless=True)
    try:
        context = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        page = context.new_page()
        console_errors: list[str] = []
        page_errors: list[str] = []
        requests: list[str] = []
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("request", lambda r: requests.append(r.url))

        # 1. 首次初始化管理员 + 改密 + 重新登录
        page.goto(base + "/login", wait_until="networkidle")
        page.get_by_text("首次使用，设置管理员密码").wait_for(timeout=10000)
        page.locator('input[placeholder="admin"]').fill("admin")
        page.locator('input[placeholder="至少 8 位字符"]').fill("password123")
        page.locator('input[placeholder="再次输入密码"]').fill("password123")
        with page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/auth/setup") and r.status == 201,
            timeout=15000,
        ):
            page.get_by_role("button", name="创建管理员并进入").click()
        page.wait_for_url("**/dashboard", timeout=15000)
        page.get_by_role("heading", name="概览").wait_for(timeout=10000)

        page.goto(base + "/settings", wait_until="networkidle")
        page.locator("#cur-pwd").fill("password123")
        page.locator("#new-pwd").fill("password456")
        page.locator("#confirm-pwd").fill("password456")
        with page.expect_response(
            lambda r: r.request.method == "POST"
            and r.url.endswith("/api/auth/change-password")
            and r.status == 200,
            timeout=15000,
        ):
            page.get_by_role("button", name="更新密码").click()
        assert context.request.post(base + "/api/auth/logout").status in (200, 204)
        page.goto(base + "/login", wait_until="networkidle")
        page.get_by_text("登录你的账号").wait_for(timeout=10000)
        page.locator('input[placeholder="admin"]').fill("admin")
        page.locator('input[placeholder="请输入密码"]').fill("password456")
        with page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/auth/login") and r.status == 200,
            timeout=15000,
        ):
            page.get_by_role("button", name="登录", exact=True).click()
        page.wait_for_url("**/dashboard", timeout=15000)
        print("PASS 首次初始化、改密与登录")

        # 2. 公众号：新建/切换/编辑/隔离/删除归档
        page.locator('[aria-label="切换公众号"]').first.click()
        page.get_by_role("menuitem").filter(has_text="新建公众号").click()
        acc_dlg = page.get_by_role("dialog").filter(has_text="新建公众号")
        acc_dlg.locator('input[placeholder="例如：有颜设计"]').fill("第二公众号")
        acc_dlg.locator('[placeholder="一句话描述这个公众号的定位"]').fill("E2E 隔离测试")
        with page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/accounts") and r.status == 201,
            timeout=15000,
        ) as acc_resp:
            acc_dlg.get_by_role("button", name="创建并切换").click()
        second_account = acc_resp.value.json()
        second_id = second_account["id"]
        page.get_by_text("第二公众号").first.wait_for(timeout=10000)

        page.goto(base + "/articles", wait_until="networkidle")
        page.wait_for_selector("text=还没有文章", timeout=10000)
        page.locator('[aria-label="切换公众号"]').first.click()
        page.get_by_role("menuitem").filter(has_text="我的公众号").click()
        page.wait_for_url("**/dashboard", timeout=10000)

        # 账号页：编辑第二公众号名称，并新建/删除一个临时公众号验证归档删除
        temp_acc = context.request.post(
            base + "/api/accounts",
            data={"name": "临时归档公众号", "description": "", "color": "#0f766e", "avatar": ""},
        )
        assert temp_acc.status == 201, temp_acc.text()
        page.goto(base + "/accounts", wait_until="networkidle")
        second_card = page.locator("div.rounded-xl").filter(has_text="第二公众号").first
        second_card.get_by_title("编辑").click()
        edit_dlg = page.get_by_role("dialog").filter(has_text="编辑公众号")
        edit_dlg.locator('input[placeholder="例如：有颜设计"]').fill("第二公众号-已编辑")
        edit_dlg.get_by_role("button", name="保存", exact=True).click()
        page.get_by_text("第二公众号-已编辑").first.wait_for(timeout=10000)
        temp_card = page.locator("div.rounded-xl").filter(has_text="临时归档公众号").first
        temp_card.get_by_title("删除（归档）").click()
        delete_dlg = page.get_by_role("dialog").filter(has_text="删除公众号")
        delete_dlg.get_by_role("button", name="删除并归档").click()
        page.wait_for_timeout(600)
        assert page.locator("div.rounded-xl").filter(has_text="临时归档公众号").count() == 0
        print("PASS 公众号新建/切换/编辑/删除归档与隔离")

        # 3. 文章编辑、自动保存、XSS 净化、Mermaid 渲染、回收站恢复
        article = context.request.post(
            base + "/api/articles",
            headers={ACCOUNT_HEADER: "default"},
            data={"title": "E2E 核心文章", "body": "初始正文"},
        )
        assert article.status == 201, article.text()
        article_id = article.json()["id"]
        page.goto(base + f"/design/{article_id}", wait_until="networkidle")
        page.wait_for_selector(".CodeMirror", timeout=20000)
        page.wait_for_timeout(600)
        markdown = (
            "# E2E 核心标题\n\n"
            '<img src=x onerror="window.__mogeXss=1">\n\n'
            "正文测试段落\n\n"
            "```mermaid\n"
            "graph TD\n"
            "A[开始] --> B[结束]\n"
            "```\n"
        )
        with page.expect_response(
            lambda r: r.request.method == "PUT"
            and f"/api/articles/{article_id}" in r.url
            and r.status == 200,
            timeout=15000,
        ):
            page.locator(".CodeMirror").click()
            page.keyboard.press("Control+A")
            page.keyboard.insert_text(markdown)
        page.wait_for_selector(".preview-paper svg", timeout=30000)
        preview_html = page.locator(".preview-paper").inner_html()
        assert "onerror" not in preview_html.lower(), preview_html[:500]
        assert page.evaluate("() => window.__mogeXss === undefined")
        saved = None
        for _ in range(20):
            saved = context.request.get(
                base + f"/api/articles/{article_id}", headers={ACCOUNT_HEADER: "default"}
            ).json()
            if "正文测试段落" in saved.get("body", ""):
                break
            page.wait_for_timeout(300)
        assert saved and "正文测试段落" in saved["body"]
        print("PASS 文章自动保存、XSS 净化与 Mermaid 渲染")

        page.goto(base + "/articles", wait_until="networkidle")
        search = page.locator('input[placeholder="搜索标题、摘要或正文…"]')
        search.fill("核心文章")
        page.wait_for_timeout(500)
        page.wait_for_selector('tr:has-text("E2E 核心文章")', timeout=10000)
        article_card = page.locator("tr", has_text="E2E 核心文章").first
        article_card.get_by_title("移到回收站").click()
        page.get_by_role("dialog").filter(has_text="删除文章").get_by_role("button", name="移到回收站").click()
        page.wait_for_timeout(700)
        page.goto(base + "/trash", wait_until="networkidle")
        page.wait_for_selector('tr:has-text("E2E 核心文章")', timeout=10000)
        trash_row = page.locator("tr", has_text="E2E 核心文章").first
        trash_row.get_by_role("button", name="恢复").click()
        page.wait_for_timeout(700)
        page.goto(base + "/articles", wait_until="networkidle")
        page.wait_for_selector('tr:has-text("E2E 核心文章")', timeout=10000)
        print("PASS 文章搜索、回收站与恢复")

        # 4. 图片库：上传、分组、搜索、重命名、预览、批量移动与删除
        tiny_png = base64.b64decode(TINY_PNG_B64)
        page.goto(base + "/images", wait_until="networkidle")
        page.wait_for_selector('button[title="上传图片"]', timeout=10000)
        with page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/uploads") and r.status == 201,
            timeout=20000,
        ):
            page.locator('input[type="file"]').first.set_input_files(
                {"name": "tiny.png", "mimeType": "image/png", "buffer": tiny_png}
            )
        page.wait_for_selector('img[alt="tiny.png"]', timeout=10000)

        page.get_by_role("button", name="新建", exact=True).click()
        group_dlg = page.get_by_role("dialog").filter(has_text="新建分组")
        group_dlg.locator('input[placeholder="例如：封面 / 插图 / 手机图片"]').fill("封面分组")
        group_dlg.get_by_role("button", name="创建", exact=True).click()
        page.get_by_text("封面分组").first.wait_for(timeout=10000)
        group_id = next(
            g["id"]
            for g in context.request.get(base + "/api/upload-groups").json()["items"]
            if g["name"] == "封面分组"
        )
        # 切回全部图片，上传/查看未分组图片
        page.get_by_role("button", name="全部图片").click()
        page.wait_for_selector('img[alt="tiny.png"]', timeout=10000)

        page.get_by_role("button", name="搜索图片").click()
        page.locator('input[placeholder="搜索图片名称或关键字…"]').fill("tiny")
        page.wait_for_timeout(300)
        page.wait_for_selector('img[alt="tiny.png"]', timeout=10000)
        # 名称内联重命名
        page.get_by_title("点击重命名").first.click()
        inline = page.locator('input[maxlength="100"]').last
        inline.fill("封面图")
        inline.press("Enter")
        page.wait_for_timeout(600)
        uploads = context.request.get(base + "/api/uploads").json()["items"]
        assert any(u["display_name"] == "封面图" for u in uploads)
        search_input = page.locator('input[placeholder="搜索图片名称或关键字…"]')
        search_input.fill("")
        page.wait_for_selector('img[alt="封面图"]', timeout=10000)
        # 预览弹窗
        page.get_by_title("点击预览图片").first.click()
        preview_dlg = page.get_by_role("dialog").filter(has_text="封面图")
        preview_dlg.wait_for(timeout=10000)
        page.keyboard.press("Escape")
        # 批量选择并移动到分组
        page.get_by_label("选择图片 封面图").click()
        page.get_by_label("移动到分组").click()
        move_dlg = page.get_by_role("dialog").filter(has_text="移动到分组")
        move_dlg.get_by_role("combobox").click()
        page.get_by_role("option", name="封面分组").click()
        move_dlg.get_by_role("button", name="移动", exact=True).click()
        page.wait_for_timeout(600)
        uploads = context.request.get(base + "/api/uploads").json()["items"]
        item = next(u for u in uploads if u["display_name"] == "封面图")
        assert item["group_id"] == group_id, item
        # 批量删除所选
        page.get_by_label("选择图片 封面图").click()
        page.get_by_label("删除所选").click()
        confirm_del = page.get_by_role("dialog").filter(has_text="删除图片")
        confirm_del.get_by_role("button", name="删除", exact=True).click()
        page.wait_for_timeout(700)
        assert context.request.get(base + "/api/uploads").json()["items"] == []
        print("PASS 图片库上传/分组/搜索/重命名/预览/批量移动与删除")

        # 5. 备份：默认不覆盖全局配置；勾选后恢复全局配置
        preset_before = context.request.post(
            base + "/api/presets",
            data={"name": "E2E 备份前方案", "css": "/* before */", "style": {}},
        )
        assert preset_before.status == 201, preset_before.text()
        preset_before_id = preset_before.json()["id"]
        page.goto(base + "/articles", wait_until="networkidle")
        backup = context.request.get(base + "/api/backup")
        assert backup.status == 200
        backup_path = artifacts / "core-backup.zip"
        backup_path.write_bytes(backup.body())
        assert context.request.delete(base + f"/api/presets/{preset_before_id}").status == 204
        preset_after = context.request.post(
            base + "/api/presets",
            data={"name": "E2E 备份后新增方案", "css": "/* after */", "style": {}},
        )
        assert preset_after.status == 201, preset_after.text()

        def import_backup(restore_config: bool) -> None:
            page.goto(base + "/backup", wait_until="networkidle")
            if restore_config:
                page.get_by_role("checkbox").click()
            with page.expect_file_chooser() as fc:
                page.get_by_role("button", name="选择备份包").click()
            fc.value.set_files(backup_path)
            import_dlg = page.get_by_role("dialog").filter(has_text="导入备份")
            with page.expect_response(
                lambda r: r.request.method == "POST" and r.url.endswith("/api/import") and r.status == 200,
                timeout=30000,
            ) as imp:
                import_dlg.get_by_role("button", name="开始导入").click()
            assert imp.value.json().get("config_restored") == restore_config

        import_backup(False)
        names = [p["name"] for p in context.request.get(base + "/api/presets").json()["items"]]
        assert "E2E 备份后新增方案" in names and "E2E 备份前方案" not in names, names
        import_backup(True)
        names = [p["name"] for p in context.request.get(base + "/api/presets").json()["items"]]
        assert "E2E 备份前方案" in names and "E2E 备份后新增方案" not in names, names
        print("PASS 备份导入（默认保留全局配置 / 勾选恢复配置）")

        # 6. MCP：界面创建令牌（指定默认公众号）并调用工具
        page.goto(base + "/mcp-access", wait_until="networkidle")
        page.get_by_role("button", name="创建访问令牌").first.click()
        token_dlg = page.get_by_role("dialog").filter(has_text="创建访问令牌")
        token_dlg.locator('input[placeholder="例如：Claude Code / Cursor"]').fill("E2E 核心令牌")
        token_dlg.locator("label", has_text="读取文章").locator('button[role="checkbox"]').click()
        create_token_btn = token_dlg.get_by_role("button", name="创建令牌")
        with page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/mcp-tokens") and r.status == 201,
            timeout=15000,
        ):
            create_token_btn.click()
        token_dlg2 = page.get_by_role("dialog").filter(has_text="令牌已创建")
        token_dlg2.wait_for(timeout=10000)
        token_text = token_dlg2.locator(".font-mono .break-all").first.inner_text().strip()
        assert token_text.startswith("mg_pat_"), token_text
        token_dlg2.get_by_role("button", name="我已保存").click()

        init_resp = mcp_call(
            base,
            token_text,
            "initialize",
            {
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": {"name": "moge-core-e2e", "version": "0.1.0"},
            },
            1,
        )
        assert "result" in init_resp, init_resp
        accounts_resp = mcp_call(base, token_text, "tools/call", {"name": "list_accounts", "arguments": {}}, 2)
        accounts_text = mcp_tool_text(accounts_resp)
        assert "共 1 个可操作公众号" in accounts_text or (
            "我的公众号" in accounts_text and "第二公众号-已编辑" not in accounts_text
        ), accounts_text
        create_resp = mcp_call(
            base,
            token_text,
            "tools/call",
            {"name": "create_article", "arguments": {"title": "MCP E2E 文章", "body": "来自 MCP 的正文"}},
            3,
        )
        create_text = mcp_tool_text(create_resp)
        assert "MCP E2E 文章" in create_text or "created" in create_text.lower(), create_text
        arts = context.request.get(
            base + "/api/articles?q=" + "MCP", headers={ACCOUNT_HEADER: "default"}
        ).json()
        assert any(a["title"] == "MCP E2E 文章" for a in arts["items"]), arts
        other_arts = context.request.get(
            base + "/api/articles?limit=50", headers={ACCOUNT_HEADER: second_id}
        ).json()
        assert all(a["title"] != "MCP E2E 文章" for a in other_arts["items"])
        print("PASS MCP 令牌创建与工具调用/账号隔离")

        # 7. 无外部请求、无控制台/CSP 错误
        # 编辑器代码高亮主题目前允许使用默认的 bootcdn highlight.js 样式（已知远程依赖）
        allowed_external = ("https://cdn.bootcdn.net/ajax/libs/highlight.js/",)
        external = [
            u
            for u in requests
            if not (
                u.startswith(base)
                or u.startswith("data:")
                or u.startswith("blob:")
                or any(u.startswith(prefix) for prefix in allowed_external)
            )
        ]
        csp_errors = [e for e in console_errors if "Content Security Policy" in e or "violates" in e]
        assert not page_errors, page_errors
        assert not external, external
        assert not csp_errors, csp_errors[:3]
        print("PASS 无外部请求、无 CSP/控制台错误")
        print("CORE E2E PASS")
    finally:
        browser.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="核心功能端到端回归（非绘图）")
    parser.add_argument("--base-url", help="已启动的全新实例地址；省略则自动启动 server/bin/moge")
    parser.add_argument("--keep-artifacts", action="store_true", help="保留临时数据与导出文件")
    args = parser.parse_args()

    try:
        from playwright.sync_api import sync_playwright
    except ImportError as err:
        print(
            "缺少 Python Playwright：pip install playwright && playwright install chromium",
            file=sys.stderr,
        )
        raise SystemExit(2) from err

    workdir = Path(tempfile.mkdtemp(prefix="moge-core-e2e-"))
    artifacts = workdir / "artifacts"
    artifacts.mkdir(parents=True, exist_ok=True)
    proc: subprocess.Popen | None = None
    base = args.base_url
    try:
        if not base:
            proc, base = start_server(workdir)
        else:
            wait_health(base)
        with sync_playwright() as playwright:
            run_flow(playwright, base.rstrip("/"), artifacts)
        return 0
    finally:
        if proc is not None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except Exception:
                proc.kill()
        if args.keep_artifacts:
            print(f"artifacts: {workdir}")
        else:
            shutil.rmtree(workdir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
