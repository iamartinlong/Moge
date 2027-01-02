#!/usr/bin/env python3
"""绘图模块端到端回归（生产安全头下的单二进制或已启动的新实例）。

覆盖一期 MVP 与二期 M1：绘图 CRUD、自动保存、手动保存与 Ctrl+S、浏览器后退保存、
beforeunload 提示、图片插入后刷新重开、缩略图、SVG/PNG/JSON 导出、损坏导入拒绝、
保存到图片库、文章内插入绘图、绘图回收站、历史版本、绘图模板、双标签切换公众号隔离、备份恢复、账号切换与生产 CSP。

依赖：Python 3.10+ 与 Playwright（pip install playwright && playwright install chromium）。
默认会自动启动 server/bin/moge(.exe) 并使用全新临时数据目录；
也可用 --base-url 指向一个已启动、尚未初始化管理员的全新实例。

用法：
  python scripts/e2e/drawings_mvp.py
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
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ACCOUNT_HEADER = "X-Account-Id"
TINY_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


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


def run_flow(playwright, base: str, artifacts: Path) -> None:
    browser = playwright.chromium.launch(headless=True)
    try:
        context = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        setup = context.request.post(
            base + "/api/auth/setup", data={"username": "admin", "password": "password123"}
        )
        if setup.status != 201:
            raise RuntimeError(f"该实例不是全新数据目录（setup 返回 {setup.status}），请换用全新实例")

        page = context.new_page()
        console_errors: list[str] = []
        page_errors: list[str] = []
        requests: list[str] = []
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("request", lambda r: requests.append(r.url))

        # 空状态 -> 新建 -> 绘制矩形与中文文字 -> 自动保存
        page.goto(base + "/drawings", wait_until="networkidle")
        assert page.locator("h1").inner_text() == "绘图"
        assert page.get_by_text("还没有绘图").count() == 1

        page.get_by_role("button", name="新建绘图").first.click()
        blank_dlg = page.get_by_role("dialog").filter(has_text="选择空白画布或内置模板")
        blank_dlg.wait_for(timeout=10000)
        blank_dlg.get_by_role("button", name="新建空白绘图").click()
        page.wait_for_url("**/drawings/*/edit", timeout=20000)
        drawing_id = page.url.split("/drawings/")[1].split("/edit")[0]
        page.wait_for_selector(".excalidraw canvas", timeout=30000)
        page.wait_for_timeout(1200)
        title_input = page.locator('input[aria-label="绘图标题"]')
        assert title_input.input_value() == "未命名绘图"

        page.locator('label[title^="矩形"]').click()
        page.mouse.move(360, 260)
        page.mouse.down()
        page.mouse.move(700, 450, steps=8)
        page.mouse.up()
        page.locator('label[title^="文字"]').click()
        page.mouse.click(380, 520)
        page.keyboard.insert_text("架构草图 E2E")
        page.keyboard.press("Escape")
        page.wait_for_timeout(500)

        with page.expect_response(
            lambda r: r.request.method == "PUT" and "/api/drawings/" in r.url and r.status == 200,
            timeout=15000,
        ):
            page.wait_for_timeout(2400)
        page.wait_for_timeout(500)

        with page.expect_response(
            lambda r: r.request.method == "PUT"
            and "/api/drawings/" in r.url
            and r.status == 200
            and b"E2E" in (r.request.post_data_buffer or b""),
            timeout=15000,
        ):
            title_input.fill("E2E 架构草图")
            page.keyboard.press("Tab")

        detail = None
        for _ in range(30):
            detail = context.request.get(base + f"/api/drawings/{drawing_id}").json()
            if detail.get("title") == "E2E 架构草图" and detail.get("has_thumbnail"):
                break
            page.wait_for_timeout(400)
        assert detail and detail["title"] == "E2E 架构草图" and detail["has_thumbnail"]
        element_types = [e.get("type") for e in detail["scene"]["elements"]]
        assert "rectangle" in element_types and "text" in element_types

        # M1：粘贴插入图片，自动保存后刷新重开不丢失
        page.mouse.click(600, 400)
        with page.expect_response(
            lambda r: r.request.method == "PUT"
            and "/api/drawings/" in r.url
            and r.status == 200
            and b'"type":"image"' in (r.request.post_data_buffer or b""),
            timeout=15000,
        ):
            page.evaluate(
                """(b64) => {
                  const bin = atob(b64);
                  const arr = new Uint8Array(bin.length);
                  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                  const file = new File([arr], 'tiny.png', { type: 'image/png' });
                  const dt = new DataTransfer();
                  dt.items.add(file);
                  const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
                  document.dispatchEvent(ev);
                }""",
                TINY_PNG_B64,
            )
        page.reload(wait_until="networkidle")
        page.wait_for_selector(".excalidraw canvas", timeout=30000)
        page.wait_for_timeout(1200)
        reopened = context.request.get(base + f"/api/drawings/{drawing_id}").json()
        assert reopened["scene"].get("files"), "刷新重开后图片文件丢失"
        assert "image" in [e.get("type") for e in reopened["scene"]["elements"]]
        print("PASS M1 插入图片后刷新重开不丢失")

        # M1：保存到图片库（名称 / 分组 / 关键字 / 账号头）
        group = context.request.post(base + "/api/upload-groups", data={"name": "绘图归档"})
        assert group.status == 201, group.text()
        group_id = group.json()["id"]
        page.get_by_role("button", name="导出").click()
        page.get_by_role("menuitem", name="保存到图片库").click()
        dlg = page.get_by_role("dialog")
        dlg.get_by_label("图片名称").fill("E2E 架构草图")
        dlg.get_by_label("图片分组").click()
        page.get_by_role("option", name="绘图归档").click()
        dlg.get_by_label("关键字").fill("E2E绘图")
        with page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/uploads") and r.status == 201,
            timeout=20000,
        ) as upload_resp:
            dlg.get_by_role("button", name="保存到图片库").click()
        saved_item = upload_resp.value.json()
        assert upload_resp.value.request.headers.get(ACCOUNT_HEADER.lower()) == "default"
        assert saved_item["display_name"] == "E2E 架构草图.png"
        assert saved_item["group_id"] == group_id
        assert saved_item["keywords"] == "E2E绘图"
        assert saved_item["url"].startswith("/uploads/default/")
        md_input = dlg.get_by_label("Markdown 引用")
        md_input.wait_for(state="visible", timeout=10000)
        assert md_input.input_value() == f"![E2E 架构草图.png]({saved_item['url']})"
        uploads = context.request.get(base + "/api/uploads").json()["items"]
        assert any(u["name"] == saved_item["name"] and u["group_id"] == group_id for u in uploads)
        dlg.get_by_role("button", name="关闭", exact=True).first.click()
        print("PASS M1 绘图保存到图片库")

        # 导出 .excalidraw / PNG
        page.get_by_role("button", name="导出").click()
        with page.expect_download() as dl_info:
            page.get_by_role("menuitem", name="导出 .excalidraw").click()
        exported_path = artifacts / "export.excalidraw"
        dl_info.value.save_as(exported_path)
        exported = json.loads(exported_path.read_text(encoding="utf-8"))
        assert exported["type"] == "excalidraw" and len(exported["elements"]) >= 2

        page.get_by_role("button", name="导出").click()
        with page.expect_download() as dl_info:
            page.get_by_role("menuitem", name="导出 PNG").click()
        png_path = artifacts / "export.png"
        dl_info.value.save_as(png_path)
        assert png_path.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"

        # 管理页：重命名 / 复制 / 删除
        page.get_by_title("返回绘图列表").click()
        page.wait_for_url("**/drawings", timeout=10000)
        page.wait_for_selector('article:has-text("E2E 架构草图")', timeout=15000)
        page.wait_for_selector("article img", timeout=10000)
        card = page.locator("article", has_text="E2E 架构草图").first
        card.get_by_title("更多操作").click()
        page.get_by_role("menuitem", name="重命名").click()
        dialog = page.get_by_role("dialog")
        dialog.locator("input").fill("E2E 架构草图 已重命名")
        dialog.get_by_role("button", name="保存").click()
        page.wait_for_selector('article:has-text("E2E 架构草图 已重命名")', timeout=10000)

        card = page.locator("article", has_text="E2E 架构草图 已重命名").first
        card.get_by_title("更多操作").click()
        page.get_by_role("menuitem", name="复制").click()
        page.wait_for_selector('article:has-text("副本")', timeout=10000)
        assert page.locator("article").count() == 2
        dup = page.locator("article", has_text="副本").first
        dup.get_by_title("更多操作").click()
        page.get_by_role("menuitem", name="移入回收站").click()
        page.get_by_role("dialog").get_by_role("button", name="移入回收站").click()
        page.wait_for_timeout(600)
        assert page.locator("article").count() == 1

        # 审计 A-01：修改标题后不等待防抖立即浏览器后退，应先保存再离开
        page.locator("article", has_text="E2E 架构草图 已重命名").first.locator("button").first.click()
        page.wait_for_url("**/drawings/*/edit", timeout=10000)
        page.wait_for_selector(".excalidraw canvas", timeout=30000)
        page.wait_for_timeout(1000)
        # M1：手动保存按钮与 Ctrl+S
        editor_title = page.locator('input[aria-label="绘图标题"]')
        editor_title.fill("E2E 手动保存")
        with page.expect_response(
            lambda r: r.request.method == "PUT" and "/api/drawings/" in r.url and r.status == 200,
            timeout=15000,
        ):
            page.get_by_role("button", name="保存", exact=True).click()
        editor_title.fill("E2E 快捷键保存")
        with page.expect_response(
            lambda r: r.request.method == "PUT" and "/api/drawings/" in r.url and r.status == 200,
            timeout=15000,
        ):
            page.keyboard.press("Control+s")
        page.wait_for_timeout(300)
        assert page.get_by_role("button", name="保存", exact=True).is_disabled()
        shortcut_saved = context.request.get(base + f"/api/drawings/{drawing_id}").json()
        assert shortcut_saved["title"] == "E2E 快捷键保存"
        print("PASS M1 手动保存按钮与 Ctrl+S")

        # 审计 A-01：修改标题后不等待防抖立即浏览器后退，应先保存再离开
        editor_title.fill("E2E 浏览器后退已保存")
        page.go_back()
        page.wait_for_url("**/drawings", timeout=15000)
        page.wait_for_selector('article:has-text("E2E 浏览器后退已保存")', timeout=15000)
        after_back = context.request.get(base + f"/api/drawings/{drawing_id}").json()
        assert after_back["title"] == "E2E 浏览器后退已保存"
        print("PASS A-01 浏览器后退先保存再离开")

        # 审计 A-04：损坏的 .excalidraw 不得建库
        bad_path = artifacts / "bad.excalidraw"
        bad_path.write_text(
            json.dumps({"type": "excalidraw", "elements": [123, {"foo": "bar"}], "appState": {}, "files": {}}),
            encoding="utf-8",
        )
        before_cards = page.locator("article").count()
        with page.expect_file_chooser() as fc:
            page.get_by_role("button", name="导入 .excalidraw").first.click()
        fc.value.set_files(bad_path)
        page.wait_for_selector("text=导入失败", timeout=10000)
        page.wait_for_timeout(600)
        assert page.url.endswith("/drawings")
        assert page.locator("article").count() == before_cards
        print("PASS A-04 损坏 .excalidraw 被拒绝")

        # 合法导入：规范化后建库，打开后自动补缩略图；验证 SVG 导出
        with page.expect_file_chooser() as fc:
            page.get_by_role("button", name="导入 .excalidraw").first.click()
        fc.value.set_files(exported_path)
        page.wait_for_url("**/drawings/*/edit", timeout=15000)
        page.wait_for_selector(".excalidraw canvas", timeout=30000)
        page.wait_for_timeout(2500)
        imported_id = page.url.split("/drawings/")[1].split("/edit")[0]
        imported = None
        for _ in range(20):
            imported = context.request.get(base + f"/api/drawings/{imported_id}").json()
            if imported.get("has_thumbnail"):
                break
            page.wait_for_timeout(400)
        assert imported and imported["has_thumbnail"]

        page.get_by_role("button", name="导出").click()
        with page.expect_download() as dl_info:
            page.get_by_role("menuitem", name="导出 SVG").click()
        svg_path = artifacts / "export.svg"
        dl_info.value.save_as(svg_path)
        assert "<svg" in svg_path.read_text(encoding="utf-8")[:2000]
        print("PASS A-02/A-03 导入自动缩略图与 SVG 导出")

        page.get_by_title("返回绘图列表").click()
        page.wait_for_url("**/drawings", timeout=10000)
        page.wait_for_selector('article:has-text("export")', timeout=15000)

        # 审计 A-02：备份恢复后自动重建缩略图
        backup = context.request.get(base + "/api/backup")
        assert backup.status == 200
        backup_path = artifacts / "backup.zip"
        backup_path.write_bytes(backup.body())
        page.goto(base + "/backup", wait_until="networkidle")
        with page.expect_file_chooser() as fc:
            page.get_by_role("button", name="选择备份包").click()
        fc.value.set_files(backup_path)
        page.get_by_role("dialog").get_by_role("button", name="开始导入").click()
        with page.expect_response(
            lambda r: r.request.method == "POST" and "/api/import" in r.url and r.status == 200,
            timeout=30000,
        ):
            pass
        page.wait_for_selector("text=已重建", timeout=30000)
        page.wait_for_timeout(800)
        items = context.request.get(base + "/api/drawings?limit=50").json()["items"]
        assert len(items) == 2 and all(i["has_thumbnail"] for i in items)
        print("PASS A-02 备份恢复后缩略图重建")

        # 账号切换后绘图列表按公众号刷新
        page.goto(base + "/drawings", wait_until="networkidle")
        page.wait_for_selector("article")
        assert page.locator("article").count() == 2
        acc = context.request.post(
            base + "/api/accounts",
            data={"name": "第二公众号", "description": "", "color": "#0369a1", "avatar": ""},
        )
        assert acc.status == 201
        second_account_id = acc.json()["id"]
        page.reload(wait_until="networkidle")
        page.wait_for_selector("article")
        page.locator('[aria-label="切换公众号"]').first.click()
        page.get_by_role("menuitem").filter(has_text="第二公众号").click()
        page.wait_for_url("**/dashboard")
        page.get_by_role("link", name="绘图").click()
        page.wait_for_url("**/drawings")
        page.wait_for_selector("text=还没有绘图")
        page.locator('[aria-label="切换公众号"]').first.click()
        page.get_by_role("menuitem").filter(has_text="我的公众号").click()
        page.wait_for_url("**/dashboard")
        page.get_by_role("link", name="绘图").click()
        page.wait_for_url("**/drawings")
        page.wait_for_selector('article:has-text("E2E")')
        assert page.locator("article").count() == 2
        print("PASS 账号切换列表隔离")

        # M1：双标签页一边编辑一边切换公众号，保存与图片库导出仍写入原账号
        page.locator("article", has_text="E2E").first.locator("button").first.click()
        page.wait_for_url("**/drawings/*/edit", timeout=10000)
        page.wait_for_selector(".excalidraw canvas", timeout=30000)
        page.wait_for_timeout(1000)
        tab_b = context.new_page()
        tab_b.goto(base + "/drawings", wait_until="networkidle")
        tab_b.wait_for_selector("article")
        tab_b.locator('[aria-label="切换公众号"]').first.click()
        tab_b.get_by_role("menuitem").filter(has_text="第二公众号").click()
        tab_b.wait_for_url("**/dashboard")
        page.wait_for_timeout(300)

        tab_title = page.locator('input[aria-label="绘图标题"]')
        tab_title.fill("E2E 跨标签仍写原账号")
        with page.expect_response(
            lambda r: r.request.method == "PUT"
            and f"/api/drawings/{drawing_id}" in r.url
            and r.status == 200,
            timeout=15000,
        ) as cross_save:
            page.get_by_role("button", name="保存", exact=True).click()
        assert cross_save.value.request.headers.get(ACCOUNT_HEADER.lower()) == "default"
        saved_default = context.request.get(
            base + f"/api/drawings/{drawing_id}", headers={ACCOUNT_HEADER: "default"}
        ).json()
        assert saved_default["title"] == "E2E 跨标签仍写原账号"
        second_list = context.request.get(
            base + "/api/drawings?limit=50", headers={ACCOUNT_HEADER: second_account_id}
        ).json()
        assert second_list["total"] == 0

        page.get_by_role("button", name="导出").click()
        page.get_by_role("menuitem", name="保存到图片库").click()
        cross_dlg = page.get_by_role("dialog")
        cross_dlg.get_by_label("图片名称").fill("E2E 跨标签图片")
        with page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/uploads") and r.status == 201,
            timeout=20000,
        ) as cross_upload:
            cross_dlg.get_by_role("button", name="保存到图片库").click()
        assert cross_upload.value.request.headers.get(ACCOUNT_HEADER.lower()) == "default"
        cross_item = cross_upload.value.json()
        assert cross_item["url"].startswith("/uploads/default/")
        cross_dlg.get_by_role("button", name="关闭", exact=True).first.click()
        default_uploads = context.request.get(
            base + "/api/uploads", headers={ACCOUNT_HEADER: "default"}
        ).json()["items"]
        assert any(u["name"] == cross_item["name"] for u in default_uploads)
        second_uploads = context.request.get(
            base + "/api/uploads", headers={ACCOUNT_HEADER: second_account_id}
        ).json()["items"]
        assert not any(u["name"] == cross_item["name"] for u in second_uploads)
        tab_b.close()
        print("PASS M1 双标签切换公众号后保存与导出仍写原账号")

        # 回到原公众号并继续后续检查
        page.get_by_title("返回绘图列表").click()
        page.wait_for_url("**/drawings", timeout=10000)
        page.wait_for_timeout(500)
        page.locator('[aria-label="切换公众号"]').first.click()
        page.get_by_role("menuitem").filter(has_text="我的公众号").click()
        page.wait_for_url("**/dashboard")
        page.get_by_role("link", name="绘图").click()
        page.wait_for_url("**/drawings")
        page.wait_for_selector('article:has-text("E2E 跨标签仍写原账号")', timeout=15000)

        # M1：关闭标签页前有未保存修改时触发 beforeunload 提示
        tab_d = context.new_page()
        tab_d.goto(base + "/drawings", wait_until="networkidle")
        tab_d.wait_for_selector('article:has-text("E2E 跨标签仍写原账号")')
        tab_d.locator("article", has_text="E2E 跨标签仍写原账号").first.locator("button").first.click()
        tab_d.wait_for_url("**/drawings/*/edit", timeout=10000)
        tab_d.wait_for_selector(".excalidraw canvas", timeout=30000)
        tab_d.wait_for_timeout(1200)
        tab_d.locator('input[aria-label="绘图标题"]').fill("E2E 关闭标签提示")
        seen_dialogs: list[str] = []

        def on_unload_dialog(d):
            seen_dialogs.append(d.type)
            try:
                d.dismiss()
            except Exception:
                pass

        tab_d.on("dialog", on_unload_dialog)
        tab_d.close(run_before_unload=True)
        tab_d.wait_for_timeout(500)
        assert [t.strip().lower() for t in seen_dialogs] == ["beforeunload"], [
            ascii(x) for x in seen_dialogs
        ]
        assert not tab_d.is_closed()
        tab_d.close()
        print("PASS M1 关闭标签页 beforeunload 提示")

        # M2：文章编辑器内直接插入绘图（快照图片上传图片库并插入 Markdown）
        article = context.request.post(
            base + "/api/articles",
            headers={ACCOUNT_HEADER: "default"},
            data={"title": "E2E 插入绘图", "body": "开头\n\n"},
        )
        assert article.status == 201, article.text()
        article_id = article.json()["id"]
        empty_drawing = context.request.post(
            base + "/api/drawings",
            headers={ACCOUNT_HEADER: "default"},
            data={"title": "空白画布绘图"},
        )
        assert empty_drawing.status == 201, empty_drawing.text()
        second_drawing = context.request.post(
            base + "/api/drawings",
            headers={ACCOUNT_HEADER: second_account_id},
            data={"title": "第二账号专属绘图"},
        )
        assert second_drawing.status == 201, second_drawing.text()

        article_page = context.new_page()
        article_console_errors: list[str] = []
        article_page_errors: list[str] = []
        article_requests: list[str] = []
        article_page.on(
            "console", lambda m: article_console_errors.append(m.text) if m.type == "error" else None
        )
        article_page.on("pageerror", lambda e: article_page_errors.append(str(e)))
        article_page.on("request", lambda r: article_requests.append(r.url))
        article_page.goto(base + f"/design/{article_id}", wait_until="networkidle")
        article_page.wait_for_selector(".CodeMirror", timeout=20000)
        article_page.wait_for_timeout(1000)
        before_insert_urls = set(article_requests)
        assert not any(
            "/prod-" in u or "DrawingEditor" in u for u in before_insert_urls
        ), [u for u in before_insert_urls if "/prod-" in u]

        article_page.get_by_role("button", name="插入", exact=True).click()
        article_page.get_by_role("menuitem", name="插入绘图").click()
        picker = article_page.get_by_role("dialog")
        picker.get_by_text("插入的是快照").wait_for(timeout=10000)
        picker.locator('button[title="插入绘图「E2E 跨标签仍写原账号」"]').wait_for(timeout=15000)
        assert picker.get_by_text("第二账号专属绘图").count() == 0

        # 空画布绘图：提示失败且不插入正文
        picker.locator('button[title="插入绘图「空白画布绘图」"]').click()
        article_page.wait_for_selector("text=插入绘图失败", timeout=15000)
        assert picker.is_visible()
        assert not any(
            "/api/uploads" in u for u in article_requests if u.endswith("/api/uploads")
        )

        card_btn = picker.locator('button[title="插入绘图「E2E 跨标签仍写原账号」"]')
        with article_page.expect_response(
            lambda r: r.request.method == "POST" and r.url.endswith("/api/uploads") and r.status == 201,
            timeout=30000,
        ) as article_upload:
            with article_page.expect_response(
                lambda r: r.request.method == "PUT"
                and f"/api/articles/{article_id}" in r.url
                and r.status == 200,
                timeout=30000,
            ) as article_put:
                card_btn.click()
        picker.wait_for(state="hidden", timeout=10000)
        snap_item = article_upload.value.json()
        assert article_upload.value.request.headers.get(ACCOUNT_HEADER.lower()) == "default"
        assert snap_item["display_name"] == "E2E 跨标签仍写原账号.png"
        assert snap_item["keywords"] == "绘图"
        assert snap_item["url"].startswith("/uploads/default/")
        markdown_ref = f"![E2E 跨标签仍写原账号]({snap_item['url']})"
        saved_article = None
        for _ in range(20):
            saved_article = context.request.get(
                base + f"/api/articles/{article_id}", headers={ACCOUNT_HEADER: "default"}
            ).json()
            if markdown_ref in saved_article["body"]:
                break
            article_page.wait_for_timeout(300)
        assert saved_article and markdown_ref in saved_article["body"], saved_article
        article_page.locator(f'.preview-paper img[src="{snap_item["url"]}"]').first.wait_for(
            state="visible", timeout=15000
        )
        new_urls = set(article_requests) - before_insert_urls
        assert any("/prod-" in u and u.endswith(".js") for u in new_urls), new_urls
        assert not any(
            "/prod-" in u and u.endswith(".css") for u in set(article_requests)
        ), "文章编辑器不应加载 Excalidraw CSS"

        article_page.reload(wait_until="networkidle")
        article_page.wait_for_selector(".CodeMirror", timeout=20000)
        article_page.wait_for_timeout(800)
        reloaded_article = context.request.get(
            base + f"/api/articles/{article_id}", headers={ACCOUNT_HEADER: "default"}
        ).json()
        assert markdown_ref in reloaded_article["body"]
        article_page.locator(f'.preview-paper img[src="{snap_item["url"]}"]').first.wait_for(
            state="visible", timeout=15000
        )
        assert not article_page_errors, article_page_errors
        assert not [e for e in article_console_errors if "Content Security Policy" in e or "violates" in e]
        print("PASS M2 文章内插入绘图与懒加载验证")

        # M3：绘图回收站（删除/列表/恢复/彻底删除/清空 + 账号隔离）
        m3 = context.request.post(
            base + "/api/drawings",
            headers={ACCOUNT_HEADER: "default"},
            data={"title": "M3 回收站测试"},
        )
        assert m3.status == 201, m3.text()
        m3_item = m3.json()
        m3_id = m3_item["id"]
        thumb_put = context.request.put(
            base + f"/api/drawings/{m3_id}/thumbnail",
            headers={ACCOUNT_HEADER: "default", "Content-Type": "image/png"},
            data=base64.b64decode(TINY_PNG_B64),
        )
        assert thumb_put.status == 204, thumb_put.text()
        assert (
            context.request.delete(
                base + f"/api/drawings/{m3_id}", headers={ACCOUNT_HEADER: "default"}
            ).status
            == 204
        )
        assert (
            context.request.get(
                base + f"/api/drawings/{m3_id}", headers={ACCOUNT_HEADER: "default"}
            ).status
            == 404
        )
        active_search = context.request.get(
            base + "/api/drawings?q=" + urllib.parse.quote("M3 回收站测试"),
            headers={ACCOUNT_HEADER: "default"},
        ).json()
        assert active_search["total"] == 0
        trash_list = context.request.get(
            base + "/api/drawings/trash?q=" + urllib.parse.quote("M3 回收站测试"),
            headers={ACCOUNT_HEADER: "default"},
        ).json()
        assert trash_list["total"] == 1
        trash_item = trash_list["items"][0]
        assert trash_item["id"] == m3_id and trash_item["has_thumbnail"] and trash_item["deleted_at"]
        assert trash_item["version"] == m3_item["version"]
        second_trash = context.request.get(
            base + "/api/drawings/trash", headers={ACCOUNT_HEADER: second_account_id}
        ).json()
        assert second_trash["total"] == 0
        assert (
            context.request.post(
                base + f"/api/drawings/{m3_id}/restore",
                headers={ACCOUNT_HEADER: second_account_id},
            ).status
            == 404
        )
        assert (
            context.request.delete(
                base + f"/api/drawings/{m3_id}/purge",
                headers={ACCOUNT_HEADER: second_account_id},
            ).status
            == 404
        )
        restored_resp = context.request.post(
            base + f"/api/drawings/{m3_id}/restore", headers={ACCOUNT_HEADER: "default"}
        )
        assert restored_resp.status == 200, restored_resp.text()
        restored_meta = restored_resp.json()
        assert restored_meta["id"] == m3_id and restored_meta["has_thumbnail"]
        assert restored_meta["version"] == m3_item["version"]
        assert (
            context.request.get(
                base + f"/api/drawings/{m3_id}/thumbnail",
                headers={ACCOUNT_HEADER: "default"},
            ).status
            == 200
        )
        assert (
            context.request.delete(
                base + f"/api/drawings/{m3_id}", headers={ACCOUNT_HEADER: "default"}
            ).status
            == 204
        )
        assert (
            context.request.delete(
                base + f"/api/drawings/{m3_id}/purge", headers={ACCOUNT_HEADER: "default"}
            ).status
            == 204
        )
        assert (
            context.request.delete(
                base + f"/api/drawings/{m3_id}/purge", headers={ACCOUNT_HEADER: "default"}
            ).status
            == 404
        )
        assert (
            context.request.get(
                base + "/api/drawings/trash?q=" + urllib.parse.quote("M3 回收站测试"),
                headers={ACCOUNT_HEADER: "default"},
            ).json()["total"]
            == 0
        )

        ui_a = context.request.post(
            base + "/api/drawings",
            headers={ACCOUNT_HEADER: "default"},
            data={"title": "M3 界面回收站"},
        ).json()["id"]
        ui_b = context.request.post(
            base + "/api/drawings",
            headers={ACCOUNT_HEADER: "default"},
            data={"title": "M3 清空一"},
        ).json()["id"]
        ui_c = context.request.post(
            base + "/api/drawings",
            headers={ACCOUNT_HEADER: "default"},
            data={"title": "M3 清空二"},
        ).json()["id"]
        page.goto(base + "/drawings", wait_until="networkidle")
        page.wait_for_selector('article:has-text("M3 界面回收站")')
        card = page.locator("article", has_text="M3 界面回收站").first
        card.get_by_title("更多操作").click()
        page.get_by_role("menuitem", name="移入回收站").click()
        move_dlg = page.get_by_role("dialog")
        assert "可在回收站中恢复" in move_dlg.inner_text()
        move_dlg.get_by_role("button", name="移入回收站").click()
        page.wait_for_timeout(700)
        assert page.locator('article:has-text("M3 界面回收站")').count() == 0

        page.get_by_role("button", name="回收站", exact=True).click()
        page.wait_for_selector('article:has-text("M3 界面回收站")', timeout=10000)
        restored_card = page.locator("article", has_text="M3 界面回收站").first
        with page.expect_response(
            lambda r: r.request.method == "POST"
            and f"/api/drawings/{ui_a}/restore" in r.url
            and r.status == 200,
            timeout=15000,
        ):
            restored_card.get_by_role("button", name="恢复").click()
        page.wait_for_timeout(700)
        assert page.locator('article:has-text("M3 界面回收站")').count() == 0
        page.get_by_role("button", name="全部绘图", exact=True).click()
        page.wait_for_selector('article:has-text("M3 界面回收站")', timeout=10000)

        for target_id in [ui_a, ui_b, ui_c]:
            assert (
                context.request.delete(
                    base + f"/api/drawings/{target_id}", headers={ACCOUNT_HEADER: "default"}
                ).status
                == 204
            )
        page.get_by_role("button", name="回收站", exact=True).click()
        page.wait_for_selector('article:has-text("M3 界面回收站")', timeout=10000)
        purge_card = page.locator("article", has_text="M3 界面回收站").first
        purge_card.get_by_role("button", name="彻底删除").click()
        purge_dlg = page.get_by_role("dialog")
        purge_dlg.get_by_role("button", name="彻底删除").click()
        page.wait_for_timeout(700)
        assert page.locator('article:has-text("M3 界面回收站")').count() == 0
        assert (
            context.request.get(
                base + f"/api/drawings/{ui_a}", headers={ACCOUNT_HEADER: "default"}
            ).status
            == 404
        )
        assert page.locator('article:has-text("M3 清空一")').count() == 1
        page.get_by_role("button", name="清空回收站", exact=True).click()
        clear_dlg = page.get_by_role("dialog")
        clear_dlg.get_by_role("button", name="清空回收站").click()
        page.wait_for_selector("text=回收站是空的", timeout=10000)
        assert (
            context.request.get(
                base + "/api/drawings/trash", headers={ACCOUNT_HEADER: "default"}
            ).json()["total"]
            == 0
        )
        print("PASS M3 绘图回收站与账号隔离")

        # M4：绘图历史版本（列表/详情/下载/预览/恢复/冲突/账号隔离）
        scene_a = {
            "type": "excalidraw",
            "version": 2,
            "source": "moge",
            "elements": [{"id": "a1", "type": "rectangle"}],
            "appState": {},
            "files": {},
        }
        scene_b = {
            "type": "excalidraw",
            "version": 2,
            "source": "moge",
            "elements": [{"id": "a1", "type": "rectangle"}, {"id": "b1", "type": "ellipse"}],
            "appState": {},
            "files": {},
        }
        scene_c = {
            "type": "excalidraw",
            "version": 2,
            "source": "moge",
            "elements": [
                {"id": "a1", "type": "rectangle"},
                {"id": "b1", "type": "ellipse"},
                {"id": "c1", "type": "text"},
            ],
            "appState": {},
            "files": {},
        }

        def json_post(method: str, path: str, payload: dict, account: str = "default"):
            return context.request.fetch(
                base + path,
                method=method,
                headers={ACCOUNT_HEADER: account, "Content-Type": "application/json"},
                data=json.dumps(payload),
            )

        m4_created = json_post(
            "POST",
            "/api/drawings",
            {"title": "M4 历史版本绘图", "scene": scene_a},
        )
        assert m4_created.status == 201, m4_created.text()
        m4_id = m4_created.json()["id"]
        m4_save1 = json_post(
            "PUT",
            f"/api/drawings/{m4_id}",
            {"title": "M4 历史版本绘图", "scene": scene_b, "base_version": 1},
        )
        assert m4_save1.status == 200 and m4_save1.json()["version"] == 2, m4_save1.text()
        m4_save2 = json_post(
            "PUT",
            f"/api/drawings/{m4_id}",
            {"title": "M4 标题 v3", "scene": scene_c, "base_version": 2},
        )
        assert m4_save2.status == 200 and m4_save2.json()["version"] == 3, m4_save2.text()
        m4_versions = context.request.get(
            base + f"/api/drawings/{m4_id}/versions", headers={ACCOUNT_HEADER: "default"}
        ).json()
        assert m4_versions["total"] == 2
        assert [it["version"] for it in m4_versions["items"]] == [2, 1]
        assert m4_versions["items"][0]["element_count"] == 2
        assert m4_versions["items"][0]["title"] == "M4 历史版本绘图"
        v1_detail = context.request.get(
            base + f"/api/drawings/{m4_id}/versions/1", headers={ACCOUNT_HEADER: "default"}
        ).json()
        assert v1_detail["title"] == "M4 历史版本绘图"
        assert len(v1_detail["scene"]["elements"]) == 1
        assert (
            context.request.get(
                base + f"/api/drawings/{m4_id}/versions",
                headers={ACCOUNT_HEADER: second_account_id},
            ).status
            == 404
        )
        assert (
            json_post(
                "POST",
                f"/api/drawings/{m4_id}/versions/1/restore",
                {"base_version": 3},
                account=second_account_id,
            ).status
            == 404
        )
        assert (
            json_post(
                "POST",
                f"/api/drawings/{m4_id}/versions/1/restore",
                {"base_version": 1},
            ).status
            == 409
        )
        m4_restore = json_post(
            "POST",
            f"/api/drawings/{m4_id}/versions/1/restore",
            {"base_version": 3},
        )
        assert m4_restore.status == 200, m4_restore.text()
        restored_m4 = m4_restore.json()
        assert restored_m4["version"] == 4 and restored_m4["title"] == "M4 历史版本绘图"
        assert len(restored_m4["scene"]["elements"]) == 1
        assert (
            context.request.get(
                base + f"/api/drawings/{m4_id}/versions", headers={ACCOUNT_HEADER: "default"}
            ).json()["total"]
            == 3
        )

        # UI：历史版本弹窗、预览、下载、恢复与 409 冲突流程
        page.goto(base + f"/drawings/{m4_id}/edit", wait_until="networkidle")
        page.wait_for_selector(".excalidraw canvas", timeout=30000)
        page.wait_for_timeout(1000)
        page.get_by_role("button", name="历史版本").click()
        version_dlg = page.get_by_role("dialog").filter(has_text="保存更新后旧版本会自动归档")
        version_dlg.wait_for(timeout=10000)
        version_dlg.locator('[data-version="3"]').wait_for(timeout=10000)
        version_dlg.locator('[data-version="2"]').wait_for(timeout=10000)
        version_dlg.locator('[data-version="1"]').wait_for(timeout=10000)

        version_dlg.get_by_role("button", name="预览版本 v1").click()
        page.get_by_role("img", name="版本 v1 预览").wait_for(state="visible", timeout=30000)
        with page.expect_download() as v_dl:
            version_dlg.get_by_role("button", name="下载版本 v1").click()
        v_path = artifacts / "history-v1.excalidraw"
        v_dl.value.save_as(v_path)
        v_scene = json.loads(v_path.read_text(encoding="utf-8"))
        assert v_scene["type"] == "excalidraw" and len(v_scene["elements"]) == 1

        version_dlg.get_by_role("button", name="恢复版本 v2").click()
        restore_confirm = page.get_by_role("dialog").filter(has_text="恢复此版本")
        with page.expect_response(
            lambda r: r.request.method == "POST"
            and f"/api/drawings/{m4_id}/versions/2/restore" in r.url
            and r.status == 200,
            timeout=20000,
        ):
            restore_confirm.get_by_role("button", name="恢复此版本").click()
        version_dlg.wait_for(state="hidden", timeout=15000)
        page.wait_for_selector(".excalidraw canvas", timeout=30000)
        page.wait_for_timeout(1200)
        m4_after_restore = context.request.get(
            base + f"/api/drawings/{m4_id}", headers={ACCOUNT_HEADER: "default"}
        ).json()
        assert m4_after_restore["version"] == 5
        assert m4_after_restore["title"] == "M4 历史版本绘图"
        assert len(m4_after_restore["scene"]["elements"]) == 2

        # 外部更新后恢复历史版本 → 409 → 现有版本冲突提示
        page.get_by_role("button", name="历史版本").click()
        version_dlg = page.get_by_role("dialog").filter(has_text="保存更新后旧版本会自动归档")
        version_dlg.locator('[data-version="1"]').wait_for(timeout=10000)
        ext_save = json_post(
            "PUT",
            f"/api/drawings/{m4_id}",
            {"title": "M4 外部更新", "scene": scene_c, "base_version": 5},
        )
        assert ext_save.status == 200
        version_dlg.get_by_role("button", name="恢复版本 v1").click()
        restore_confirm = page.get_by_role("dialog").filter(has_text="恢复此版本")
        with page.expect_response(
            lambda r: r.request.method == "POST"
            and f"/api/drawings/{m4_id}/versions/1/restore" in r.url
            and r.status == 409,
            timeout=20000,
        ):
            restore_confirm.get_by_role("button", name="恢复此版本").click()
        version_dlg.wait_for(state="hidden", timeout=15000)
        page.wait_for_selector("text=已在其他窗口更新", timeout=15000)
        print("PASS M4 绘图历史版本与冲突处理")

        # M5：绘图模板（6 套内置模板、缩略预览、模板新建与保存）
        template_specs = [
            ("流程图", "开始"),
            ("系统架构图", "接入层"),
            ("对比矩阵", "方案 A"),
            ("时间线", "需求"),
            ("组织架构", "负责人"),
            ("发布流程", "版本号"),
        ]
        page.goto(base + "/drawings", wait_until="networkidle")
        page.wait_for_selector("article")
        template_titles: list[str] = []
        for idx, (template_name, expected_text) in enumerate(template_specs):
            page.get_by_role("button", name="新建绘图").first.click()
            template_dlg = page.get_by_role("dialog").filter(has_text="选择空白画布或内置模板")
            template_dlg.wait_for(timeout=10000)
            assert template_dlg.locator('svg[aria-label="模板缩略预览"]').count() == 6
            with page.expect_response(
                lambda r: r.request.method == "POST"
                and r.url.endswith("/api/drawings")
                and r.status == 201,
                timeout=20000,
            ):
                template_dlg.get_by_role(
                    "button", name=f"使用模板「{template_name}」"
                ).click()
            page.wait_for_url("**/drawings/*/edit", timeout=20000)
            page.wait_for_selector(".excalidraw canvas", timeout=30000)
            page.wait_for_timeout(1200)
            template_id = page.url.split("/drawings/")[1].split("/edit")[0]
            detail = None
            for _ in range(30):
                detail = context.request.get(
                    base + f"/api/drawings/{template_id}", headers={ACCOUNT_HEADER: "default"}
                ).json()
                if detail.get("has_thumbnail") and detail.get("element_count", 0) > 0:
                    break
                page.wait_for_timeout(400)
            assert detail and detail["element_count"] > 0 and detail["has_thumbnail"], (
                template_name,
                detail,
            )
            texts = [
                e.get("text") or ""
                for e in detail["scene"]["elements"]
                if e.get("type") == "text"
            ]
            assert any(expected_text in t for t in texts), (template_name, texts)
            if idx == 0:
                page.locator('input[aria-label="绘图标题"]').fill("流程图-已保存")
                with page.expect_response(
                    lambda r: r.request.method == "PUT"
                    and f"/api/drawings/{template_id}" in r.url
                    and r.status == 200,
                    timeout=15000,
                ):
                    page.get_by_role("button", name="保存", exact=True).click()
                template_titles.append("流程图-已保存")
            else:
                template_titles.append(template_name)
            page.get_by_title("返回绘图列表").click()
            page.wait_for_url("**/drawings", timeout=10000)
            page.wait_for_selector(f'article:has-text("{template_titles[-1]}")', timeout=15000)
        for title in template_titles:
            card = page.locator("article", has_text=title).first
            card.wait_for(state="visible", timeout=10000)
            assert card.locator("img").count() >= 1, f"模板绘图卡片缺少缩略图: {title}"
        print("PASS M5 绘图模板与缩略预览")

        # 未登录访问受保护路由回登录页
        anonymous = browser.new_context(viewport={"width": 1000, "height": 700})
        anon_page = anonymous.new_page()
        anon_page.goto(base + "/drawings", wait_until="networkidle")
        anon_page.wait_for_url("**/login**", timeout=5000)
        anonymous.close()

        external = [u for u in requests if not (u.startswith(base) or u.startswith("data:") or u.startswith("blob:"))]
        csp_errors = [e for e in console_errors if "Content Security Policy" in e or "violates" in e]
        assert not page_errors, page_errors
        assert not external, external
        assert not csp_errors, csp_errors[:3]
        print("PASS 生产 CSP 无报错、无外部网络请求")
        print("DRAWINGS E2E PASS")
    finally:
        browser.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="绘图一期 MVP 端到端回归")
    parser.add_argument("--base-url", help="已启动的全新实例地址；省略则自动启动 server/bin/moge")
    parser.add_argument("--keep-artifacts", action="store_true", help="保留临时数据与导出文件")
    args = parser.parse_args()

    try:
        from playwright.sync_api import sync_playwright
    except ImportError as err:
        print("缺少 Python Playwright：pip install playwright && playwright install chromium", file=sys.stderr)
        raise SystemExit(2) from err

    workdir = Path(tempfile.mkdtemp(prefix="moge-drawings-e2e-"))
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
