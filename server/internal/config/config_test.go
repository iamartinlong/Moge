package config

import (
	"flag"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func parseArgs(t *testing.T, args ...string) (Config, error) {
	t.Helper()
	// -data 不给的话会落到测试二进制旁边，这里统一指到临时目录
	seen := false
	for _, a := range args {
		if a == "-data" || strings.HasPrefix(a, "-data=") {
			seen = true
		}
	}
	if !seen {
		args = append(args, "-data", filepath.Join(t.TempDir(), "data"))
	}
	t.Setenv("MOGE_DATA", "")
	return parse(flag.NewFlagSet("moge", flag.ContinueOnError), "test", args)
}

func TestLoopbackByDefault(t *testing.T) {
	c, err := parseArgs(t)
	if err != nil {
		t.Fatalf("默认参数应能启动: %v", err)
	}
	if c.Addr != "127.0.0.1:8199" {
		t.Errorf("默认监听回环，实际 %q", c.Addr)
	}
	if c.AllowPublic {
		t.Errorf("默认不该是公开模式")
	}
	if info, err := os.Stat(c.DataDir); err != nil || !info.IsDir() {
		t.Errorf("数据目录应提前建好: %v", err)
	}
}

// 没开 -allow-public 就绑到非回环地址，等于把文章目录暴露给整个网络：拒绝启动
func TestNonLoopbackNeedsOptIn(t *testing.T) {
	for _, addr := range []string{"0.0.0.0:8199", ":8199", "192.168.1.20:8199"} {
		if _, err := parseArgs(t, "-addr", addr); err == nil {
			t.Errorf("%s 应拒绝启动", addr)
		} else if !strings.Contains(err.Error(), "allow-public") {
			t.Errorf("%s 的报错要指出出路，实际 %v", addr, err)
		}
		c, err := parseArgs(t, "-addr", addr, "-allow-public")
		if err != nil {
			t.Errorf("%s 加了 -allow-public 应能启动: %v", addr, err)
			continue
		}
		if !c.AllowPublic {
			t.Errorf("%s 应标记为公开模式", addr)
		}
	}
}

func TestLocalhostNamesAllowed(t *testing.T) {
	for _, addr := range []string{"localhost:8199", "127.0.0.1:8299", "[::1]:8199"} {
		if _, err := parseArgs(t, "-addr", addr); err != nil {
			t.Errorf("%s 属于回环，不该拒绝: %v", addr, err)
		}
	}
}

func TestBadAddrRejected(t *testing.T) {
	for _, addr := range []string{"8199", "127.0.0.1", "http://127.0.0.1:8199"} {
		if _, err := parseArgs(t, "-addr", addr); err == nil {
			t.Errorf("%s 缺少端口，应报错", addr)
		}
	}
}

func TestOpenBrowserFlag(t *testing.T) {
	c, err := parseArgs(t, "-open=false")
	if err != nil {
		t.Fatal(err)
	}
	if c.OpenBrowser {
		t.Errorf("-open=false 应关闭自动打开浏览器")
	}
	c, err = parseArgs(t, "-open=true")
	if err != nil {
		t.Fatal(err)
	}
	if !c.OpenBrowser {
		t.Errorf("-open=true 应开启自动打开浏览器")
	}
	c, err = parseArgs(t, "-addr", "0.0.0.0:8199", "-allow-public", "-open=true")
	if err != nil {
		t.Fatal(err)
	}
	if !c.OpenBrowser {
		t.Errorf("显式 -open=true 在公开监听下也应生效")
	}
	c, err = parseArgs(t, "-addr", "0.0.0.0:8199", "-allow-public")
	if err != nil {
		t.Fatal(err)
	}
	if c.OpenBrowser {
		t.Errorf("未显式指定 -open 时公开监听不应自动打开浏览器")
	}
}

func TestURL(t *testing.T) {
	cases := []struct {
		args []string
		want string
	}{
		{nil, "http://127.0.0.1:8199"},
		{[]string{"-addr", "localhost:8299"}, "http://localhost:8299"},
		{[]string{"-addr", "[::1]:8199"}, "http://[::1]:8199"},
		{[]string{"-addr", "0.0.0.0:8199", "-allow-public"}, "http://127.0.0.1:8199"},
		{[]string{"-addr", ":8199", "-allow-public"}, "http://127.0.0.1:8199"},
	}
	for _, tc := range cases {
		c, err := parseArgs(t, tc.args...)
		if err != nil {
			t.Fatalf("%v: %v", tc.args, err)
		}
		if got := c.URL(); got != tc.want {
			t.Errorf("%v: URL() = %q, want %q", tc.args, got, tc.want)
		}
	}
}

func TestDesktopDefaultDataDir(t *testing.T) {
	t.Setenv("MOGE_DATA", "")
	defaultDir := filepath.Join(t.TempDir(), "desktop-data")
	c, err := parseWithDefaultDataDir(flag.NewFlagSet("moge", flag.ContinueOnError), "test", nil, defaultDir)
	if err != nil {
		t.Fatal(err)
	}
	if c.DataDir != defaultDir {
		t.Errorf("桌面端默认数据目录 = %q, want %q", c.DataDir, defaultDir)
	}
	if info, err := os.Stat(defaultDir); err != nil || !info.IsDir() {
		t.Errorf("桌面端默认数据目录应提前建好: %v", err)
	}
	wd := t.TempDir()
	t.Chdir(wd)
	c, err = parseWithDefaultDataDir(flag.NewFlagSet("moge", flag.ContinueOnError), "test", []string{"-data", "custom"}, defaultDir)
	if err != nil {
		t.Fatal(err)
	}
	if want := filepath.Join(wd, "custom"); c.DataDir != want {
		t.Errorf("-data 应覆盖默认目录，实际 %q，期望 %q", c.DataDir, want)
	}
}

func TestRelativeDataDirResolvesToWorkdir(t *testing.T) {
	wd := t.TempDir()
	t.Chdir(wd)
	c, err := parseArgs(t, "-data", "runtime-data")
	if err != nil {
		t.Fatal(err)
	}
	want := filepath.Join(wd, "runtime-data")
	if c.DataDir != want {
		t.Errorf("相对路径应按工作目录解析，实际 %q 期望 %q", c.DataDir, want)
	}
	if !filepath.IsAbs(c.DataDir) {
		t.Errorf("数据目录要绝对路径，后续 MkdirAll/相对名才不会漂移")
	}
}
