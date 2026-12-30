package store

import (
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
)

const sampleDrawingScene = `{"type":"excalidraw","version":2,"source":"moge","elements":[{"id":"r1","type":"rectangle"}],"appState":{"viewBackgroundColor":"#ffffff"},"files":{}}`

func TestDrawingCRUDVersionConflictAndSearch(t *testing.T) {
	s := newStore(t)
	created, err := s.CreateDrawing("  架构  草图 ", json.RawMessage(sampleDrawingScene))
	if err != nil {
		t.Fatalf("CreateDrawing: %v", err)
	}
	if created.Title != "架构 草图" || created.Version != 1 || created.ElementCount != 1 {
		t.Fatalf("创建结果不符: %+v", created)
	}
	if _, err := os.Stat(s.drawingFile(created.ID)); err != nil {
		t.Fatalf("场景文件未落盘: %v", err)
	}

	got, err := s.GetDrawing(created.ID)
	if err != nil || string(got.Scene) != sampleDrawingScene {
		t.Fatalf("读回场景失败: %+v err=%v", got, err)
	}

	updatedScene := `{"type":"excalidraw","version":2,"source":"moge","elements":[{"id":"r1"},{"id":"r2"},{"id":"r3"}],"appState":{},"files":{}}`
	saved, err := s.SaveDrawing(created.ID, "新标题", json.RawMessage(updatedScene), 1)
	if err != nil {
		t.Fatalf("SaveDrawing: %v", err)
	}
	if saved.Version != 2 || saved.ElementCount != 3 || saved.Title != "新标题" {
		t.Fatalf("保存结果不符: %+v", saved)
	}
	if _, err := s.SaveDrawing(created.ID, "旧版本", json.RawMessage(updatedScene), 1); !errors.Is(err, ErrDrawingConflict) {
		t.Fatalf("旧版本保存应冲突，实际 %v", err)
	}
	got, _ = s.GetDrawing(created.ID)
	if string(got.Scene) != updatedScene || got.Version != 2 {
		t.Fatalf("冲突保存不应覆盖场景: %+v", got)
	}

	// LIKE 通配符必须按字面搜索
	if _, err := s.CreateDrawing("完成度 100%_方案", nil); err != nil {
		t.Fatal(err)
	}
	if items, total, err := s.ListDrawings("100%_", 10, 0); err != nil || total != 1 || len(items) != 1 {
		t.Fatalf("字面搜索失败: items=%+v total=%d err=%v", items, total, err)
	}
	if _, total, _ := s.ListDrawings("不存在", 10, 0); total != 0 {
		t.Fatalf("无关关键词不应命中")
	}
}

func TestDrawingDuplicateImportExportThumbnailDelete(t *testing.T) {
	s := newStore(t)
	created, err := s.CreateDrawing(strings.Repeat("长", 100), json.RawMessage(sampleDrawingScene))
	if err != nil {
		t.Fatal(err)
	}
	thumb := []byte("\x89PNG\r\n\x1a\n" + "rest-of-image")
	if err := s.SaveDrawingThumbnail(created.ID, thumb); err != nil {
		t.Fatalf("SaveDrawingThumbnail: %v", err)
	}
	if err := s.SaveDrawingThumbnail(created.ID, []byte("not image")); !errors.Is(err, ErrInvalidDrawingThumb) {
		t.Fatalf("非法缩略图应拒绝，实际 %v", err)
	}
	dup, err := s.DuplicateDrawing(created.ID)
	if err != nil {
		t.Fatal(err)
	}
	if dup.ID == created.ID || !strings.HasSuffix(dup.Title, " 副本") || len([]rune(dup.Title)) != 100 || !dup.HasThumbnail {
		t.Fatalf("复制结果不符: %+v", dup)
	}
	if _, _, err := s.GetDrawingThumbnail(dup.ID); err != nil {
		t.Fatalf("复制后缩略图应存在: %v", err)
	}

	exported, err := s.ExportDrawings()
	if err != nil || len(exported) != 2 {
		t.Fatalf("导出绘图失败: len=%d err=%v", len(exported), err)
	}
	if _, err := s.ImportDrawing(DrawingMeta{ID: created.ID, Title: "导入标题", Version: 7, CreatedAt: "2026-01-01T00:00:00Z", UpdatedAt: "2026-01-02T00:00:00Z"}, json.RawMessage(sampleDrawingScene)); err != nil {
		t.Fatalf("ImportDrawing: %v", err)
	}
	imported, err := s.GetDrawing(created.ID)
	if err != nil {
		t.Fatal(err)
	}
	if imported.Title != "导入标题" || imported.Version != 7 || imported.HasThumbnail {
		t.Fatalf("导入元数据不符: %+v", imported)
	}
	if _, _, err := s.GetDrawingThumbnail(created.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("导入后旧缩略图应清空，实际 %v", err)
	}
	if _, err := s.ImportDrawing(DrawingMeta{ID: "../evil"}, json.RawMessage(sampleDrawingScene)); err == nil {
		t.Fatalf("非法 ID 不应导入")
	}

	if err := s.DeleteDrawing(dup.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.GetDrawing(dup.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("删除后应不存在，实际 %v", err)
	}
	if _, err := os.Stat(s.drawingThumbFile(dup.ID)); !os.IsNotExist(err) {
		t.Fatalf("删除后缩略图文件应清理: %v", err)
	}
	if err := s.DeleteDrawing("missing-id"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("删除不存在记录应返回 ErrNotFound，实际 %v", err)
	}
}

func TestDrawingTrashRestorePurgeReindexAndClear(t *testing.T) {
	s := newStore(t)
	created, err := s.CreateDrawing("回收站 100%_草图", json.RawMessage(sampleDrawingScene))
	if err != nil {
		t.Fatal(err)
	}
	thumb := []byte("\x89PNG\r\n\x1a\n" + "thumb")
	if err := s.SaveDrawingThumbnail(created.ID, thumb); err != nil {
		t.Fatal(err)
	}
	saved, err := s.SaveDrawing(created.ID, "回收站 100%_草图", json.RawMessage(sampleDrawingScene), 1)
	if err != nil || saved.Version != 2 {
		t.Fatalf("SaveDrawing: %+v err=%v", saved, err)
	}

	// 移入回收站：活动列表/导出不可见，文件移入 drawings-trash/
	if err := s.DeleteDrawing(created.ID); err != nil {
		t.Fatalf("DeleteDrawing: %v", err)
	}
	if _, err := s.GetDrawing(created.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("回收站中的绘图不应可读: %v", err)
	}
	if _, err := os.Stat(s.drawingFile(created.ID)); !os.IsNotExist(err) {
		t.Fatalf("活动场景文件应移走: %v", err)
	}
	if _, err := os.Stat(s.drawingTrashFile(created.ID)); err != nil {
		t.Fatalf("回收站场景文件应存在: %v", err)
	}
	if _, err := os.Stat(s.drawingTrashThumbFile(created.ID)); err != nil {
		t.Fatalf("回收站缩略图应随绘图移入: %v", err)
	}
	if _, err := os.Stat(s.drawingTrashMetaFile(created.ID)); err != nil {
		t.Fatalf("回收站元数据清单应存在: %v", err)
	}
	if exported, err := s.ExportDrawings(); err != nil || len(exported) != 0 {
		t.Fatalf("备份导出不应包含回收站绘图: len=%d err=%v", len(exported), err)
	}
	items, total, err := s.ListDrawingTrash("", 10, 0)
	if err != nil || total != 1 || len(items) != 1 {
		t.Fatalf("回收站列表异常: total=%d items=%+v err=%v", total, items, err)
	}
	it := items[0]
	if it.ID != created.ID || it.Title != "回收站 100%_草图" || it.Version != 2 || !it.HasThumbnail || it.DeletedAt == "" {
		t.Fatalf("回收站条目字段不符: %+v", it)
	}
	if found, total, err := s.ListDrawingTrash("100%_", 10, 0); err != nil || total != 1 || len(found) != 1 {
		t.Fatalf("回收站字面搜索失败: total=%d err=%v", total, err)
	}
	if _, total, _ := s.ListDrawingTrash("不存在", 10, 0); total != 0 {
		t.Fatalf("回收站无关关键词不应命中")
	}
	if err := s.DeleteDrawing(created.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("重复移入回收站应返回 ErrNotFound，实际 %v", err)
	}

	// Reindex 可从 drawings-trash/ 元数据清单重建索引
	if _, err := s.db.Exec(`DELETE FROM drawings_trash`); err != nil {
		t.Fatal(err)
	}
	if err := s.Reindex(); err != nil {
		t.Fatalf("Reindex: %v", err)
	}
	rebuilt, total, err := s.ListDrawingTrash("回收站", 10, 0)
	if err != nil || total != 1 || len(rebuilt) != 1 {
		t.Fatalf("Reindex 未重建回收站条目: total=%d items=%+v err=%v", total, rebuilt, err)
	}
	if rebuilt[0].ID != created.ID || rebuilt[0].Title != "回收站 100%_草图" || rebuilt[0].Version != 2 || !rebuilt[0].HasThumbnail || rebuilt[0].DeletedAt == "" {
		t.Fatalf("Reindex 重建字段不符: %+v", rebuilt[0])
	}

	// 恢复：保留版本、场景与缩略图
	restored, err := s.RestoreDrawing(created.ID)
	if err != nil {
		t.Fatalf("RestoreDrawing: %v", err)
	}
	if restored.ID != created.ID || restored.Version != 2 || !restored.HasThumbnail || restored.Title != "回收站 100%_草图" {
		t.Fatalf("恢复元数据不符: %+v", restored)
	}
	detail, err := s.GetDrawing(created.ID)
	if err != nil || string(detail.Scene) != sampleDrawingScene {
		t.Fatalf("恢复后场景不符: %+v err=%v", detail, err)
	}
	if _, _, err := s.GetDrawingThumbnail(created.ID); err != nil {
		t.Fatalf("恢复后缩略图应可用: %v", err)
	}
	if items, total, _ := s.ListDrawingTrash("", 10, 0); total != 0 || len(items) != 0 {
		t.Fatalf("恢复后回收站应为空: %+v", items)
	}
	if _, err := os.Stat(s.drawingTrashMetaFile(created.ID)); !os.IsNotExist(err) {
		t.Fatalf("恢复后回收站元数据清单应清理: %v", err)
	}
	if _, err := s.RestoreDrawing(created.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("恢复不存在记录应 ErrNotFound，实际 %v", err)
	}

	// 恢复冲突：活动绘图已有同 ID
	if err := s.DeleteDrawing(created.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.ImportDrawing(DrawingMeta{ID: created.ID, Title: "覆盖恢复冲突", Version: 5}, json.RawMessage(sampleDrawingScene)); err != nil {
		t.Fatal(err)
	}
	if _, err := s.RestoreDrawing(created.ID); !errors.Is(err, ErrDrawingRestoreConflict) {
		t.Fatalf("同 ID 冲突应返回 ErrDrawingRestoreConflict，实际 %v", err)
	}

	// 彻底删除与清空回收站
	if err := s.PurgeDrawing(created.ID); err != nil {
		t.Fatalf("PurgeDrawing: %v", err)
	}
	if _, err := os.Stat(s.drawingTrashFile(created.ID)); !os.IsNotExist(err) {
		t.Fatalf("彻底删除后场景文件应清理: %v", err)
	}
	if err := s.PurgeDrawing(created.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("重复彻底删除应 ErrNotFound，实际 %v", err)
	}
	active, err := s.CreateDrawing("保留的活动绘图", nil)
	if err != nil {
		t.Fatal(err)
	}
	first, _ := s.CreateDrawing("清空一", nil)
	second, _ := s.CreateDrawing("清空二", nil)
	for _, id := range []string{first.ID, second.ID} {
		if err := s.DeleteDrawing(id); err != nil {
			t.Fatal(err)
		}
	}
	cleared, err := s.ClearDrawingTrash()
	if err != nil || cleared != 2 {
		t.Fatalf("ClearDrawingTrash: cleared=%d err=%v", cleared, err)
	}
	if items, total, _ := s.ListDrawingTrash("", 10, 0); total != 0 || len(items) != 0 {
		t.Fatalf("清空后回收站应为空: %+v", items)
	}
	if _, err := s.GetDrawing(active.ID); err != nil {
		t.Fatalf("清空回收站不应影响活动绘图: %v", err)
	}
}

func TestDrawingHistoryVersionsRestorePruneReindexAndPurge(t *testing.T) {
	s := newStore(t)
	sceneB := `{"type":"excalidraw","version":2,"source":"moge","elements":[{"id":"r1","type":"rectangle"},{"id":"r2","type":"ellipse"}],"appState":{},"files":{}}`
	sceneC := `{"type":"excalidraw","version":2,"source":"moge","elements":[{"id":"r1"},{"id":"r2"},{"id":"r3"}],"appState":{},"files":{}}`
	created, err := s.CreateDrawing("历史版本绘图", json.RawMessage(sampleDrawingScene))
	if err != nil {
		t.Fatal(err)
	}
	if versions, err := s.ListDrawingVersions(created.ID); err != nil || len(versions) != 0 {
		t.Fatalf("新绘图不应有历史版本: %v err=%v", versions, err)
	}
	if _, err := s.SaveDrawing(created.ID, "历史版本绘图", json.RawMessage(sceneB), 1); err != nil {
		t.Fatalf("保存 v2: %v", err)
	}
	if _, err := s.SaveDrawing(created.ID, "标题 v3", json.RawMessage(sceneC), 2); err != nil {
		t.Fatalf("保存 v3: %v", err)
	}
	versions, err := s.ListDrawingVersions(created.ID)
	if err != nil || len(versions) != 2 {
		t.Fatalf("应有 2 个历史版本: len=%d err=%v", len(versions), err)
	}
	if versions[0].Version != 2 || versions[0].Title != "历史版本绘图" || versions[0].ElementCount != 2 || versions[0].SizeBytes <= 0 || versions[0].SavedAt == "" {
		t.Fatalf("v2 元数据不符: %+v", versions[0])
	}
	if versions[1].Version != 1 || versions[1].ElementCount != 1 || versions[1].Title != "历史版本绘图" {
		t.Fatalf("v1 元数据不符: %+v", versions[1])
	}
	v1, err := s.GetDrawingVersion(created.ID, 1)
	if err != nil || string(v1.Scene) != sampleDrawingScene || v1.Version != 1 {
		t.Fatalf("读取 v1 场景不符: %+v err=%v", v1, err)
	}
	v2, err := s.GetDrawingVersion(created.ID, 2)
	if err != nil || string(v2.Scene) != sceneB {
		t.Fatalf("读取 v2 场景不符: err=%v", err)
	}
	if _, err := s.GetDrawingVersion(created.ID, 99); !errors.Is(err, ErrNotFound) {
		t.Fatalf("不存在的版本应 ErrNotFound，实际 %v", err)
	}
	if _, err := s.GetDrawingVersion(created.ID, 0); !errors.Is(err, ErrNotFound) {
		t.Fatalf("非法版本号应 ErrNotFound，实际 %v", err)
	}

	// 恢复历史版本：冲突检测 + 生成新版本 + 当前场景归档
	if _, err := s.RestoreDrawingVersion(created.ID, 1, 1); !errors.Is(err, ErrDrawingConflict) {
		t.Fatalf("恢复旧 base_version 应冲突，实际 %v", err)
	}
	restored, err := s.RestoreDrawingVersion(created.ID, 1, 3)
	if err != nil {
		t.Fatalf("RestoreDrawingVersion: %v", err)
	}
	if restored.Version != 4 || restored.Title != "历史版本绘图" || string(restored.Scene) != sampleDrawingScene || restored.ElementCount != 1 {
		t.Fatalf("恢复结果不符: %+v", restored)
	}
	versions, _ = s.ListDrawingVersions(created.ID)
	if len(versions) != 3 || versions[0].Version != 3 || versions[0].ElementCount != 3 || versions[0].Title != "标题 v3" {
		t.Fatalf("恢复后应归档 v3: %+v", versions)
	}

	// Reindex 可从 history 目录重建版本索引
	if _, err := s.db.Exec(`DELETE FROM drawing_versions`); err != nil {
		t.Fatal(err)
	}
	if err := s.Reindex(); err != nil {
		t.Fatalf("Reindex: %v", err)
	}
	rebuilt, err := s.ListDrawingVersions(created.ID)
	if err != nil || len(rebuilt) != 3 || rebuilt[0].Version != 3 || rebuilt[2].Version != 1 {
		t.Fatalf("Reindex 版本索引重建失败: %+v err=%v", rebuilt, err)
	}
	if detail, err := s.GetDrawingVersion(created.ID, 1); err != nil || string(detail.Scene) != sampleDrawingScene {
		t.Fatalf("Reindex 后历史场景读取失败: err=%v", err)
	}

	// 移入回收站保留历史；彻底删除清理历史
	if err := s.DeleteDrawing(created.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.ListDrawingVersions(created.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("回收站中的绘图不应可查历史版本，实际 %v", err)
	}
	if _, err := s.RestoreDrawing(created.ID); err != nil {
		t.Fatal(err)
	}
	if versions, err := s.ListDrawingVersions(created.ID); err != nil || len(versions) != 3 {
		t.Fatalf("从回收站恢复后历史版本应保留: %v err=%v", versions, err)
	}
	if err := s.DeleteDrawing(created.ID); err != nil {
		t.Fatal(err)
	}
	if err := s.PurgeDrawing(created.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(s.drawingHistoryDir(created.ID)); !os.IsNotExist(err) {
		t.Fatalf("彻底删除后历史目录应清理: %v", err)
	}
	if err := s.Reindex(); err != nil {
		t.Fatal(err)
	}

	// 保留最近 20 个版本
	prune, err := s.CreateDrawing("裁剪历史", nil)
	if err != nil {
		t.Fatal(err)
	}
	for v := 1; v <= 25; v++ {
		if _, err := s.SaveDrawing(prune.ID, "裁剪历史", json.RawMessage(sampleDrawingScene), v); err != nil {
			t.Fatalf("保存 v%d: %v", v, err)
		}
	}
	trimmed, err := s.ListDrawingVersions(prune.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(trimmed) != maxDrawingHistoryVersions {
		t.Fatalf("应保留 %d 个版本，实际 %d", maxDrawingHistoryVersions, len(trimmed))
	}
	if trimmed[0].Version != 25 || trimmed[len(trimmed)-1].Version != 6 {
		t.Fatalf("裁剪后版本范围应为 25..6: 首=%d 尾=%d", trimmed[0].Version, trimmed[len(trimmed)-1].Version)
	}
	if _, err := os.Stat(s.drawingVersionFile(prune.ID, 1)); !os.IsNotExist(err) {
		t.Fatalf("最旧版本 v1 文件应清理: %v", err)
	}
	if _, err := os.Stat(s.drawingVersionFile(prune.ID, 6)); err != nil {
		t.Fatalf("保留范围内 v6 文件应存在: %v", err)
	}
}

func TestDrawingValidation(t *testing.T) {
	s := newStore(t)
	if _, err := s.CreateDrawing(strings.Repeat("长", 101), nil); !errors.Is(err, ErrInvalidDrawingTitle) {
		t.Fatalf("超长标题应拒绝，实际 %v", err)
	}
	for _, scene := range []string{`not-json`, `{"type":"other","elements":[]}`, `{"type":"excalidraw"}`, `{"type":"excalidraw","elements":null}`} {
		if _, err := s.CreateDrawing("x", json.RawMessage(scene)); !errors.Is(err, ErrInvalidDrawing) {
			t.Errorf("非法场景 %q 应拒绝，实际 %v", scene, err)
		}
	}
	created, err := s.CreateDrawing("", nil)
	if err != nil {
		t.Fatal(err)
	}
	if created.Title != defaultDrawingTitle || created.ElementCount != 0 {
		t.Fatalf("空白绘图的默认值不符: %+v", created)
	}
	if _, err := s.SaveDrawing(created.ID, "x", json.RawMessage(sampleDrawingScene), 0); !errors.Is(err, ErrInvalidDrawingVersion) {
		t.Fatalf("缺少版本号应拒绝，实际 %v", err)
	}
}
