package config

import (
	"flag"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/iamartinlong/Moge/server/internal/console"
)

type Config struct {
	Addr    string
	DataDir string
	Version string
	// AllowPublic 为 true 时监听地址不再限于回环，跨源防护改按 Host 严格比对
	AllowPublic bool
	// OpenBrowser 为 true 时服务监听成功后自动用系统默认浏览器打开页面
	OpenBrowser bool
}

// URL 返回在浏览器中访问当前实例的地址；监听通配地址时回退到本机回环地址。
func (c Config) URL() string {
	host, port, err := net.SplitHostPort(c.Addr)
	if err != nil {
		return "http://" + c.Addr
	}
	if host == "" || host == "0.0.0.0" || host == "::" {
		host = "127.0.0.1"
	}
	return "http://" + net.JoinHostPort(host, port)
}

// Load 解析启动参数（命令行惯例：进程参数来自 os.Args）。
func Load(version string) (Config, error) {
	fs := flag.NewFlagSet("moge", flag.ContinueOnError)
	fs.Usage = func() {
		fmt.Fprintln(os.Stderr, "用法: moge [-addr 127.0.0.1:8199] [-data 目录] [-allow-public] [-open=false]")
		fs.PrintDefaults()
	}
	return parse(fs, version, os.Args[1:])
}

// parse 解析给定参数。未指定 -data 时数据目录落在可执行文件旁边（Windows 双击即用）；
// 显式给了相对路径时按当前工作目录解析（命令行惯例）。
func parse(fs *flag.FlagSet, version string, args []string) (Config, error) {
	addr := fs.String("addr", "127.0.0.1:8199", "监听地址，默认仅回环（本机单用户）")
	data := fs.String("data", envOr("MOGE_DATA", ""), "数据目录，默认在可执行文件同级的 data/ 下")
	allowPublic := fs.Bool("allow-public", false, "允许监听非回环地址；不打开时 -addr 填局域网 IP/0.0.0.0 会拒绝启动")
	openBrowser := fs.Bool("open", defaultOpenBrowser(), "启动成功后自动打开浏览器（双击启动默认开启；命令行/服务可用 -open=false 关闭）")
	if err := fs.Parse(args); err != nil {
		return Config{}, err
	}

	host, _, err := net.SplitHostPort(*addr)
	if err != nil {
		return Config{}, fmt.Errorf("监听地址 %q 不合法（应形如 127.0.0.1:8199）: %w", *addr, err)
	}
	if !*allowPublic && !isLoopback(host) {
		return Config{}, fmt.Errorf(
			"监听地址 %q 不是回环地址：文章和数据目录会被整个网络访问到。"+
				"确实要给局域网用再加 -allow-public", *addr)
	}
	openSet := false
	fs.Visit(func(f *flag.Flag) {
		if f.Name == "open" {
			openSet = true
		}
	})
	if !openSet && !isLoopback(host) {
		*openBrowser = false
	}

	dir := *data
	if dir == "" {
		dir = filepath.Join(exeDir(), "data")
	} else if !filepath.IsAbs(dir) {
		abs, err := filepath.Abs(dir)
		if err != nil {
			return Config{}, err
		}
		dir = abs
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return Config{}, err
	}
	return Config{
		Addr:        *addr,
		DataDir:     dir,
		Version:     version,
		AllowPublic: *allowPublic,
		OpenBrowser: *openBrowser,
	}, nil
}

// defaultOpenBrowser 双击/桌面交互启动时默认自动打开浏览器；服务、CI 与脚本默认关闭。
func defaultOpenBrowser() bool {
	if console.IsDoubleClickLaunch() {
		return true
	}
	switch runtime.GOOS {
	case "windows":
		return false
	case "darwin":
		return os.Getenv("SSH_CONNECTION") == "" && os.Getenv("CI") == ""
	default:
		return os.Getenv("DISPLAY") != "" || os.Getenv("WAYLAND_DISPLAY") != ""
	}
}

func isLoopback(host string) bool {
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(strings.Trim(host, "[]"))
	return ip != nil && ip.IsLoopback()
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func exeDir() string {
	exe, err := os.Executable()
	if err != nil {
		if wd, werr := os.Getwd(); werr == nil {
			return wd
		}
		return "."
	}
	return filepath.Dir(exe)
}
