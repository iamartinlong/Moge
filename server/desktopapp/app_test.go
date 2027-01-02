package desktopapp

import (
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestLoadOptionsRejectsPublic(t *testing.T) {
	oldArgs := os.Args
	t.Cleanup(func() { os.Args = oldArgs })
	t.Setenv("MOGE_DATA", "")
	os.Args = []string{"moge-desktop", "-addr", "0.0.0.0:8199", "-allow-public", "-data", t.TempDir()}
	if _, err := LoadOptions("test", filepath.Join(t.TempDir(), "data")); err == nil {
		t.Fatal("桌面端应拒绝 -allow-public")
	} else if !strings.Contains(err.Error(), "allow-public") {
		t.Errorf("错误信息应说明桌面端限制: %v", err)
	}
}

func freeAddr(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := ln.Addr().String()
	_ = ln.Close()
	return addr
}

func TestStartRejectsAllowPublic(t *testing.T) {
	if _, err := Start(Options{
		Addr:        freeAddr(t),
		DataDir:     t.TempDir(),
		Version:     "test",
		AllowPublic: true,
	}); err == nil {
		t.Fatal("桌面端 Start 应拒绝 AllowPublic")
	} else if !strings.Contains(err.Error(), "allow-public") {
		t.Errorf("错误信息应说明桌面端限制: %v", err)
	}
}

func TestStartHealthAndStop(t *testing.T) {
	addr := freeAddr(t)
	srv, err := Start(Options{
		Addr:    addr,
		DataDir: t.TempDir(),
		Version: "1.2.3-desktop",
	})
	if err != nil {
		t.Fatal(err)
	}
	if srv.URL() != "http://"+addr {
		t.Errorf("URL() = %q, want %q", srv.URL(), "http://"+addr)
	}

	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get(srv.URL() + "/api/health")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("health status = %d", resp.StatusCode)
	}
	var health struct {
		Status  string `json:"status"`
		Version string `json:"version"`
		SPA     bool   `json:"spa_served"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&health); err != nil {
		t.Fatal(err)
	}
	if health.Status != "ok" || health.Version != "1.2.3-desktop" || !health.SPA {
		t.Errorf("health = %+v", health)
	}

	// 首页应直接返回内嵌 SPA，供桌面窗口加载。
	resp2, err := client.Get(srv.URL() + "/")
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp2.Body)
	_ = resp2.Body.Close()
	if resp2.StatusCode != http.StatusOK || !strings.Contains(string(body), "墨格 MOGE") {
		t.Errorf("首页返回异常: status=%d body=%q", resp2.StatusCode, string(body[:min(len(body), 120)]))
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Stop(ctx); err != nil {
		t.Fatalf("Stop: %v", err)
	}
	if err := srv.Stop(ctx); err != nil {
		t.Fatalf("重复 Stop 应安全: %v", err)
	}
	if _, err := client.Get(srv.URL() + "/api/health"); err == nil {
		t.Error("Stop 后服务不应继续监听")
	}
}

func TestStartPortConflict(t *testing.T) {
	addr := freeAddr(t)
	first, err := Start(Options{Addr: addr, DataDir: t.TempDir(), Version: "test"})
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = first.Stop(ctx)
	}()

	if _, err := Start(Options{Addr: addr, DataDir: t.TempDir(), Version: "test"}); err == nil {
		t.Fatal("端口已占用时应返回错误")
	} else if !strings.Contains(err.Error(), "监听") || !strings.Contains(err.Error(), "端口") {
		t.Errorf("错误信息应指出端口冲突与处理方式: %v", err)
	}

	// 冲突失败后不应影响已有服务。
	resp, err := http.Get(first.URL() + "/api/health")
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Errorf("已有服务状态 = %d", resp.StatusCode)
	}
}
