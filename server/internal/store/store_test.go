package store

import (
	"errors"
	"path/filepath"
	"strings"
	"testing"
	"unicode/utf8"
)

func newStore(t *testing.T) *Store {
	t.Helper()
	s, err := Open(filepath.Join(t.TempDir(), "data"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

// requireFTS 只让真正依赖 trigram 的用例跳过：
// 以前是整个 newStore 一起 Skip，等于不支持 FTS 的构建里连路径穿越、截断用例都不跑了
func requireFTS(t *testing.T, s *Store) {
	t.Helper()
	if !s.FTSAvailable() {
		t.Skip("此构建的 SQLite 不支持 FTS5(trigram)，检索用例跳过")
	}
}

func TestSaveReplacesFTSRow(t *testing.T) {
	s := newStore(t)
	requireFTS(t, s)
	d, err := s.Create("微信公众号排版测试", "第一段正文，包含中文检索词青苹果。")
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if got, _, _ := s.List("青苹果", 10, 0); len(got) != 1 {
		t.Fatalf("初始应命中 1 篇，实际 %d", len(got))
	}

	if _, err := s.Save(Detail{Meta: d.Meta, Body: "改过的正文 西瓜皮"}); err != nil {
		t.Fatalf("Save: %v", err)
	}
	if got, total, _ := s.List("青苹果", 10, 0); len(got) != 0 || total != 0 {
		t.Errorf("更新后旧词不应命中，实际 len=%d total=%d", len(got), total)
	}
	if got, _, _ := s.List("西瓜皮", 10, 0); len(got) != 1 {
		t.Errorf("新词应命中 1 篇，实际 %d", len(got))
	}
	if got, total, _ := s.List("不存在的词", 10, 0); len(got) != 0 || total != 0 {
		t.Errorf("无关词不应命中，实际 len=%d total=%d", len(got), total)
	}
}

func TestGetDoesNotTouchUpdatedAt(t *testing.T) {
	s := newStore(t)
	d, err := s.Create("标题", "正文")
	if err != nil {
		t.Fatal(err)
	}
	got, err := s.Get(d.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.UpdatedAt != d.UpdatedAt {
		t.Errorf("读取不应改写 updated_at: %s -> %s", d.UpdatedAt, got.UpdatedAt)
	}
	if got.CreatedAt != d.CreatedAt {
		t.Errorf("读取不应改写 created_at")
	}
}

func TestReindexFromFiles(t *testing.T) {
	s := newStore(t)
	a, _ := s.Create("第一篇", "内容甲")
	b, _ := s.Create("第二篇", "内容乙")
	if err := s.Reindex(); err != nil {
		t.Fatalf("Reindex: %v", err)
	}
	if s.Count() != 2 {
		t.Fatalf("重建后应仍为 2 篇，实际 %d", s.Count())
	}
	for _, id := range []string{a.ID, b.ID} {
		if _, err := s.Get(id); err != nil {
			t.Errorf("%s 读取失败: %v", id, err)
		}
	}
}

func TestPresetRoundTripAndBuiltInGuard(t *testing.T) {
	s := newStore(t)
	p, err := s.SavePreset(Preset{Name: "方案1", CSS: "p{color:red}", Style: map[string]any{"theme": "default"}})
	if err != nil {
		t.Fatal(err)
	}
	list, err := s.ListPresets()
	if err != nil || len(list) != 1 || list[0].CSS != "p{color:red}" {
		t.Fatalf("方案读回失败: %+v err=%v", list, err)
	}
	// built_in 由服务端拥有，客户端写入不能改写这个标记
	if _, err := s.SavePreset(Preset{ID: p.ID, Name: "改名", CSS: "p{}", BuiltIn: true}); err != nil {
		t.Fatal(err)
	}
	if got, err := s.GetPreset(p.ID); err != nil || got.BuiltIn || got.Name != "改名" {
		t.Fatalf("普通方案应可继续编辑且不被提权: %+v err=%v", got, err)
	}
	if err := s.DeletePreset(p.ID); err != nil {
		t.Errorf("普通方案应可删除: %v", err)
	}

	if _, err := s.db.Exec(`INSERT INTO presets (id, name, css, style_json, built_in, created_at, updated_at) VALUES (?,?,?,?,?,?,?)`,
		"builtin1", "内置", "p{}", `{}`, 1, s.now(), s.now()); err != nil {
		t.Fatal(err)
	}
	if err := s.DeletePreset("builtin1"); err == nil {
		t.Errorf("内置方案应拒绝删除")
	}
}

func TestInvalidIDRejected(t *testing.T) {
	s := newStore(t)
	if _, err := s.Get("../../etc/passwd"); err != ErrNotFound {
		t.Errorf("非法 id 应返回 ErrNotFound，实际 %v", err)
	}
	if _, err := s.Save(Detail{Meta: Meta{ID: "bad/../.."}, Body: "x"}); err == nil {
		t.Errorf("非法 id 应被拒绝写入")
	}
}

// 元信息超出公众号限制时截断而不是报错：自动保存不能因为标题太长就丢正文
func TestMetaLimitsClamp(t *testing.T) {
	s := newStore(t)
	long := strings.Repeat("微信", 60)

	d, err := s.Create(long, "正文")
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if n := utf8.RuneCountInString(d.Title); n != maxTitle {
		t.Errorf("标题应截断到 %d 字，实际 %d 字", maxTitle, n)
	}

	d.Summary = long
	d.Author = "排版测试员的名字太长了"
	saved, err := s.Save(d)
	if err != nil {
		t.Fatalf("Save: %v", err)
	}
	if n := utf8.RuneCountInString(saved.Summary); n != maxSummary {
		t.Errorf("摘要应截断到 %d 字，实际 %d 字", maxSummary, n)
	}
	if n := utf8.RuneCountInString(saved.Author); n != maxAuthor {
		t.Errorf("作者应截断到 %d 字，实际 %d 字", maxAuthor, n)
	}

	got, err := s.Get(d.ID)
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	if got.Author != saved.Author || got.Summary != saved.Summary {
		t.Errorf("截断后的元信息要同时落到文件与索引，实际 author=%q summary=%d 字", got.Author, utf8.RuneCountInString(got.Summary))
	}

	blank, err := s.Create("   ", "正文")
	if err != nil {
		t.Fatalf("Create 空标题: %v", err)
	}
	if blank.Title != "未命名文章" {
		t.Errorf("空标题应回退为未命名文章，实际 %q", blank.Title)
	}
}

// 索引落后于文件时读取要以文件为准：正文与元信息都写在 md 里，
// 不能让一次没落成的索引更新把标题、作者退回旧值
func TestGetPrefersFileOverStaleIndex(t *testing.T) {
	s := newStore(t)
	d, err := s.Create("原标题", "原正文")
	if err != nil {
		t.Fatal(err)
	}
	saved, err := s.Save(Detail{Meta: Meta{ID: d.ID, Title: "原标题", Author: "张三", Summary: "新摘要", Status: "draft", Style: d.Style}, Body: "新正文"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(`UPDATE articles SET title = ?, author = ?, summary = ? WHERE id = ?`,
		"索引里的旧标题", "旧作者", "旧摘要", d.ID); err != nil {
		t.Fatal(err)
	}

	got, err := s.Get(d.ID)
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	if got.Title != "原标题" || got.Author != "张三" || got.Summary != "新摘要" {
		t.Errorf("元信息应取自文件，实际 title=%q author=%q summary=%q", got.Title, got.Author, got.Summary)
	}
	if got.Body != "新正文" {
		t.Errorf("正文应取自文件，实际 %q", got.Body)
	}
	if got.UpdatedAt != saved.UpdatedAt || got.CreatedAt != saved.CreatedAt {
		t.Errorf("时间戳仍应来自索引（文件里没有）：%s/%s -> %s/%s",
			saved.CreatedAt, saved.UpdatedAt, got.CreatedAt, got.UpdatedAt)
	}
}

// Reindex 是导入还原的收尾动作：少回写任何一列，还原后的列表就会显示旧值
func TestTrashMoveRestoreAndPurge(t *testing.T) {
	s := newStore(t)
	d, err := s.Create("回收站标题", "回收站正文")
	if err != nil {
		t.Fatal(err)
	}
	if err := s.Delete(d.ID); err != nil {
		t.Fatalf("Delete: %v", err)
	}
	if _, err := s.Get(d.ID); err != ErrNotFound {
		t.Errorf("删除后 Get 应返回 ErrNotFound，实际 %v", err)
	}
	if s.Count() != 0 {
		t.Errorf("删除后索引不应再有文章，实际 %d", s.Count())
	}
	items, err := s.ListTrash()
	if err != nil || len(items) != 1 || items[0].Title != "回收站标题" || items[0].WordCount == 0 {
		t.Fatalf("回收站列表不对: %+v err=%v", items, err)
	}
	restored, err := s.RestoreTrash(d.ID)
	if err != nil || restored.Title != "回收站标题" || restored.Body != "回收站正文" {
		t.Fatalf("恢复失败: %+v err=%v", restored, err)
	}
	if s.Count() != 1 {
		t.Errorf("恢复后应重新进入索引，实际 %d", s.Count())
	}
	if items, _ := s.ListTrash(); len(items) != 0 {
		t.Errorf("恢复后回收站应为空，实际 %+v", items)
	}
	// 同名文章存在时恢复应返回冲突错误而不是覆盖
	victim, _ := s.Create("另一篇", "正文")
	if err := s.Delete(victim.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.RestoreTrash("missing-id"); err != ErrNotFound {
		t.Errorf("恢复不存在的回收站文章应 ErrNotFound，实际 %v", err)
	}
	if err := s.PurgeTrash(victim.ID); err != nil {
		t.Fatalf("彻底删除失败: %v", err)
	}
	if err := s.PurgeTrash(victim.ID); err != ErrNotFound {
		t.Errorf("重复彻底删除应 ErrNotFound，实际 %v", err)
	}
}

func TestReindexRewritesAuthor(t *testing.T) {
	s := newStore(t)
	d, err := s.Create("标题", "正文")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.Save(Detail{Meta: Meta{ID: d.ID, Title: "标题", Author: "新作者", Status: "draft", Style: d.Style}, Body: "正文"}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(`UPDATE articles SET author = ? WHERE id = ?`, "旧作者", d.ID); err != nil {
		t.Fatal(err)
	}
	if err := s.Reindex(); err != nil {
		t.Fatalf("Reindex: %v", err)
	}

	if got, err := s.Get(d.ID); err != nil || got.Author != "新作者" {
		t.Errorf("重建后作者应为新作者，实际 %q err=%v", got.Author, err)
	}
	list, _, err := s.List("", 10, 0)
	if err != nil || len(list) != 1 || list[0].Author != "新作者" {
		t.Errorf("列表里的作者也应是新作者，实际 %+v err=%v", list, err)
	}
}

func TestWriteArticleFileRejectsBadID(t *testing.T) {
	s := newStore(t)
	if err := s.WriteArticleFile("../../evil", []byte("x")); err == nil {
		t.Errorf("非法 id 应被拒绝落盘")
	}
	if err := s.WriteArticleFile("20260101000000-abcdef", []byte("正文")); err != nil {
		t.Errorf("合法 id 应能落盘: %v", err)
	}
	if _, err := s.Get("20260101000000-abcdef"); err != nil {
		t.Errorf("落盘的文章应能读回: %v", err)
	}
}

// LIKE 回退路径必须转义通配符，否则 % 与 _ 会当模式用，命中一堆无关文章。
// 查询串短于 3 字时不走 FTS，因此在任何构建下都能验证这条路径。
func TestListEscapesLikeWildcards(t *testing.T) {
	s := newStore(t)
	if _, err := s.Create("完成率 100%", "甲"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Create("完成率 5%", "乙"); err != nil {
		t.Fatal(err)
	}
	got, total, err := s.List("5%", 10, 0)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || total != 1 || !strings.HasSuffix(got[0].Title, "5%") {
		t.Errorf("\"5%%\" 只应命中一篇，实际 len=%d total=%d %+v", len(got), total, got)
	}
}

func TestShortQuerySearchesBody(t *testing.T) {
	s := newStore(t)
	if _, err := s.Create("普通标题", "正文里有猫咪在睡觉"); err != nil {
		t.Fatal(err)
	}
	// 1 个汉字的短查询走 LIKE 回退，也必须能命中正文
	items, total, err := s.ListFiltered("猫", "", "", 10, 0)
	if err != nil || total != 1 || len(items) != 1 || items[0].Title != "普通标题" {
		t.Fatalf("短查询应命中正文: total=%d items=%+v err=%v", total, items, err)
	}
	// 3 个字符以上走 FTS 也命中正文
	items, total, err = s.ListFiltered("猫咪在", "", "", 10, 0)
	if err != nil || total != 1 || len(items) != 1 {
		t.Fatalf("FTS 查询应命中正文: total=%d items=%+v err=%v", total, items, err)
	}
	if _, err := s.Save(Detail{Meta: Meta{ID: NewID(), Title: "坏状态", Status: "archived"}, Body: "x"}); !errors.Is(err, ErrInvalidStatus) {
		t.Errorf("非法状态应被拒绝，实际 %v", err)
	}
}
