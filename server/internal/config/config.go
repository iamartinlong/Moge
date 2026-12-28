package config

import (
	"flag"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"strings"
)

type Config struct {
	Addr    string
	DataDir string
	Version string
	// AllowPublic 为 true 时监听地址不再限于回环，跨源防护改按 Host 严格比对
	AllowPublic bool
}

// Load 解析启动参数（命令行惯例：进程参数来自 os.Args）。
func Load(version string) (Config, error) {
	fs := flag.NewFlagSet("weditor", flag.ContinueOnError)
	fs.Usage = func() {
		fmt.Fprintln(os.Stderr, "用法: weditor [-addr 127.0.0.1:8199] [-data 目录] [-allow-public]")
		fs.PrintDefaults()
	}
	return parse(fs, version, os.Args[1:])
}

// parse 解析给定参数。未指定 -data 时数据目录落在可执行文件旁边（Windows 双击即用）；
// 显式给了相对路径时按当前工作目录解析（命令行惯例）。
func parse(fs *flag.FlagSet, version string, args []string) (Config, error) {
	addr := fs.String("addr", "127.0.0.1:8199", "监听地址，默认仅回环（本机单用户）")
	data := fs.String("data", envOr("WEDITOR_DATA", ""), "数据目录，默认在可执行文件同级的 data/ 下")
	allowPublic := fs.Bool("allow-public", false, "允许监听非回环地址；不打开时 -addr 填局域网 IP/0.0.0.0 会拒绝启动")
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
	return Config{Addr: *addr, DataDir: dir, Version: version, AllowPublic: *allowPublic}, nil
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
