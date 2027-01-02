package store

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/iamartinlong/Moge/server/internal/doc"
)

func TestArticleGroupCRUDAndAssignment(t *testing.T) {
	s := newStore(t)

	if _, err := s.CreateArticleGroup("  "); !errors.Is(err, ErrInvalidArticleGroup) {
		t.Fatalf("空分组名应拒绝，实际 %v", err)
	}
	if _, err := s.CreateArticleGroup(strings.Repeat("组", 25)); !errors.Is(err, ErrInvalidArticleGroup) {
		t.Fatalf("超长分组名应拒绝，实际 %v", err)
	}
	tech, err := s.CreateArticleGroup(" 技术 ")
	if err != nil {
		t.Fatalf("CreateArticleGroup: %v", err)
	}
	if tech.Name != "技术" {
		t.Fatalf("分组名应去除首尾空格，实际 %q", tech.Name)
	}
	if _, err := s.CreateArticleGroup("技术"); !errors.Is(err, ErrArticleGroupExists) {
		t.Fatalf("重名分组应拒绝，实际 %v", err)
	}

	first, err := s.Create("第一篇", "正文一")
	if err != nil {
		t.Fatal(err)
	}
	second, err := s.Create("第二篇", "正文二")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.SetArticleGroup(first.ID, "不存在"); !errors.Is(err, ErrArticleGroupNotFound) {
		t.Fatalf("不存在的分组应拒绝，实际 %v", err)
	}
	updated, err := s.SetArticleGroup(first.ID, "技术")
	if err != nil {
		t.Fatalf("SetArticleGroup: %v", err)
	}
	if updated.Group != "技术" {
		t.Fatalf("返回文章分组应为技术，实际 %q", updated.Group)
	}
	raw, err := os.ReadFile(filepath.Join(s.ArticlesDir(), first.ID+".md"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(raw), "group: 技术") {
		t.Fatalf("front matter 应写入分组: %s", raw)
	}
	if got, err := s.Get(second.ID); err != nil || got.Group != "" {
		t.Fatalf("未分组文章 group 应为空: %+v err=%v", got, err)
	}

	grouped, total, err := s.ListFiltered("", "", "技术", 10, 0)
	if err != nil || total != 1 || len(grouped) != 1 || grouped[0].ID != first.ID {
		t.Fatalf("按分组过滤应命中 1 篇: total=%d items=%+v err=%v", total, grouped, err)
	}
	ungrouped, total, err := s.ListFiltered("", "", "__ungrouped__", 10, 0)
	if err != nil || total != 1 || len(ungrouped) != 1 || ungrouped[0].ID != second.ID {
		t.Fatalf("未分组过滤应命中 1 篇: total=%d items=%+v err=%v", total, ungrouped, err)
	}
	all, total, err := s.ListFiltered("", "", "all", 10, 0)
	if err != nil || total != 2 || len(all) != 2 {
		t.Fatalf("all 应返回全部 2 篇: total=%d items=%+v err=%v", total, all, err)
	}

	groups, err := s.ListArticleGroups()
	if err != nil || len(groups) != 1 || groups[0].Name != "技术" || groups[0].Count != 1 {
		t.Fatalf("分组列表/计数不对: %+v err=%v", groups, err)
	}

	renamed, err := s.RenameArticleGroup(tech.ID, "工程")
	if err != nil {
		t.Fatalf("RenameArticleGroup: %v", err)
	}
	if renamed.Name != "工程" || renamed.Count != 1 {
		t.Fatalf("重命名结果不对: %+v", renamed)
	}
	got, err := s.Get(first.ID)
	if err != nil || got.Group != "工程" {
		t.Fatalf("重命名后文章分组应更新: %+v err=%v", got, err)
	}
	raw, _ = os.ReadFile(filepath.Join(s.ArticlesDir(), first.ID+".md"))
	if !strings.Contains(string(raw), "group: 工程") || strings.Contains(string(raw), "group: 技术") {
		t.Fatalf("重命名后 front matter 应更新: %s", raw)
	}
	if items, total, _ := s.ListFiltered("", "", "技术", 10, 0); total != 0 || len(items) != 0 {
		t.Fatalf("旧分组名不应再命中: %+v", items)
	}

	if err := s.DeleteArticleGroup(tech.ID); err != nil {
		t.Fatalf("DeleteArticleGroup: %v", err)
	}
	got, err = s.Get(first.ID)
	if err != nil || got.Group != "" {
		t.Fatalf("删除分组后文章应回到未分组: %+v err=%v", got, err)
	}
	if groups, _ := s.ListArticleGroups(); len(groups) != 0 {
		t.Fatalf("删除后分组列表应为空: %+v", groups)
	}
	if s.Count() != 2 {
		t.Fatalf("删除分组不应删除文章，实际 %d", s.Count())
	}
}

func TestReindexRegistersGroupsFromFrontMatter(t *testing.T) {
	s := newStore(t)
	id := NewID()
	a := doc.Article{ID: id, Title: "导入文章", Status: "draft", Group: "导入组", Body: "正文"}
	if err := s.WriteArticleFile(id, a.Encode()); err != nil {
		t.Fatal(err)
	}
	if err := s.Reindex(); err != nil {
		t.Fatalf("Reindex: %v", err)
	}
	groups, err := s.ListArticleGroups()
	if err != nil || len(groups) != 1 || groups[0].Name != "导入组" || groups[0].Count != 1 {
		t.Fatalf("重建索引应从 front matter 注册分组: %+v err=%v", groups, err)
	}
	got, err := s.Get(id)
	if err != nil || got.Group != "导入组" {
		t.Fatalf("重建后文章分组不对: %+v err=%v", got, err)
	}
}
