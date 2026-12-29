package account

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/iamartinlong/Moge/server/internal/store"
)

func TestLegacyMigrationAndIsolation(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "data")
	// 构造旧版单库结构：index.db + articles/ + trash/ + uploads/
	legacyStore, err := store.Open(dir)
	if err != nil {
		t.Fatalf("store.Open: %v", err)
	}
	article, err := legacyStore.Create("旧文章", "迁移前的正文")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := legacyStore.SavePreset(store.Preset{Name: "旧方案", CSS: "p{color:red}", Style: map[string]any{"theme": "default"}}); err != nil {
		t.Fatal(err)
	}
	if err := legacyStore.Close(); err != nil {
		t.Fatal(err)
	}

	svc, err := Open(dir)
	if err != nil {
		t.Fatalf("account.Open: %v", err)
	}
	defer svc.Close()

	items, err := svc.ListAccounts()
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 || items[0].ID != defaultAccountID || items[0].Name != "我的公众号" {
		t.Fatalf("应创建默认公众号并迁移旧数据: %+v", items)
	}
	if _, err := os.Stat(filepath.Join(dir, "articles")); !os.IsNotExist(err) {
		t.Errorf("旧版 articles 目录应已迁走: %v", err)
	}
	defStore, err := svc.StoreFor(defaultAccountID)
	if err != nil {
		t.Fatal(err)
	}
	got, err := defStore.Get(article.ID)
	if err != nil || got.Title != "旧文章" {
		t.Fatalf("旧文章应迁入默认公众号: %+v err=%v", got, err)
	}
	presets, err := svc.ListPresets()
	if err != nil || len(presets) != 1 || presets[0].Name != "旧方案" {
		t.Fatalf("旧样式方案应迁移为全局方案: %+v err=%v", presets, err)
	}

	// 新建公众号后数据隔离
	other, err := svc.CreateAccount(AccountInput{Name: "第二个公众号", Description: "测试", Color: "#0369a1"})
	if err != nil {
		t.Fatalf("CreateAccount: %v", err)
	}
	otherStore, err := svc.StoreFor(other.ID)
	if err != nil {
		t.Fatal(err)
	}
	if otherStore.Count() != 0 {
		t.Errorf("新公众号应为空，实际 %d 篇", otherStore.Count())
	}
	if _, err := otherStore.Create("另一篇", "正文"); err != nil {
		t.Fatal(err)
	}
	if otherStore.Count() != 1 || defStore.Count() != 1 {
		t.Errorf("两个公众号应各自只有 1 篇文章: other=%d default=%d", otherStore.Count(), defStore.Count())
	}
	if _, err := svc.CreateAccount(AccountInput{Name: "第二个公众号"}); !errors.Is(err, ErrAccountNameExists) {
		t.Errorf("重名应报错，实际 %v", err)
	}

	// 删除采用归档策略
	if err := svc.DeleteAccount(other.ID); err != nil {
		t.Fatalf("DeleteAccount: %v", err)
	}
	if _, err := svc.StoreFor(other.ID); !errors.Is(err, ErrAccountNotFound) {
		t.Errorf("删除后 StoreFor 应找不到: %v", err)
	}
	archived, err := filepath.Glob(filepath.Join(dir, "archived-accounts", other.ID+"-*"))
	if err != nil || len(archived) != 1 {
		t.Errorf("应归档到 archived-accounts: %v %v", archived, err)
	}
	if _, err := os.Stat(filepath.Join(archived[0], "articles")); err != nil {
		t.Errorf("归档目录应保留文章: %v", err)
	}
	if err := svc.DeleteAccount(defaultAccountID); !errors.Is(err, ErrLastAccount) {
		t.Errorf("最后一个公众号不可删除，实际 %v", err)
	}

	// 重启后保持已有公众号，不重复迁移
	if err := svc.Close(); err != nil {
		t.Fatal(err)
	}
	svc2, err := Open(dir)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	defer svc2.Close()
	items2, err := svc2.ListAccounts()
	if err != nil || len(items2) != 1 || items2[0].ID != defaultAccountID {
		t.Errorf("重启后账号列表应保持: %+v err=%v", items2, err)
	}
	if svc2.TotalArticles() != 1 {
		t.Errorf("重启后默认公众号应有 1 篇文章，实际 %d", svc2.TotalArticles())
	}
}
