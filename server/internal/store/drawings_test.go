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
