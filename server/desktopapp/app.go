// Package desktopapp 为桌面壳提供进程内启动墨格服务的最小封装。
// 它复用 CLI 使用的 account/auth/httpapi，不启动浏览器，也不处理命令行参数。
package desktopapp

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/auth"
	"github.com/iamartinlong/Moge/server/internal/config"
	"github.com/iamartinlong/Moge/server/internal/httpapi"
)

// Options 是桌面端启动墨格服务所需的运行期配置。
type Options struct {
	Addr        string
	DataDir     string
	Version     string
	AllowPublic bool
}

// Server 是运行中的墨格本地服务。
type Server struct {
	http     *http.Server
	listener net.Listener
	accounts *account.Service
	auth     *auth.Service
	url      string
	errCh    chan error
	stopOnce sync.Once
	stopErr  error
}

// LoadOptions 解析桌面端启动参数（-addr、-data、MOGE_DATA 等）并应用桌面端约束。
func LoadOptions(version, defaultDataDir string) (Options, error) {
	cfg, err := config.LoadDesktop(version, defaultDataDir)
	if err != nil {
		return Options{}, err
	}
	if cfg.AllowPublic {
		return Options{}, errors.New("桌面端不支持 -allow-public：仅允许监听本机回环地址")
	}
	return Options{
		Addr:        cfg.Addr,
		DataDir:     cfg.DataDir,
		Version:     cfg.Version,
		AllowPublic: false,
	}, nil
}

// Start 打开数据库、监听地址并启动 HTTP 服务。
// 监听采用同步 net.Listen：端口被占用时立即返回错误，不会先创建窗口或打开浏览器。
func Start(opts Options) (*Server, error) {
	if opts.Addr == "" {
		opts.Addr = "127.0.0.1:8199"
	}
	if opts.DataDir == "" {
		return nil, errors.New("数据目录不能为空")
	}
	if opts.AllowPublic {
		return nil, errors.New("桌面端不支持 -allow-public：仅允许监听本机回环地址")
	}

	ln, err := net.Listen("tcp", opts.Addr)
	if err != nil {
		return nil, fmt.Errorf(
			"监听 %s 失败: %w\n端口被占用时请关闭其他墨格实例，或使用 -addr 指定其他端口",
			opts.Addr, err)
	}

	accSvc, err := account.Open(opts.DataDir)
	if err != nil {
		_ = ln.Close()
		return nil, fmt.Errorf("打开数据目录失败: %w", err)
	}
	authSvc, err := auth.Open(opts.DataDir)
	if err != nil {
		_ = accSvc.Close()
		_ = ln.Close()
		return nil, fmt.Errorf("打开认证库失败: %w", err)
	}

	srv := &http.Server{
		Addr:              opts.Addr,
		Handler:           httpapi.New(accSvc, authSvc, opts.Version, httpapi.Options{AllowPublic: opts.AllowPublic}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       5 * time.Minute,
		WriteTimeout:      10 * time.Minute,
		IdleTimeout:       2 * time.Minute,
		MaxHeaderBytes:    1 << 20,
	}
	s := &Server{
		http:     srv,
		listener: ln,
		accounts: accSvc,
		auth:     authSvc,
		url:      config.URLForAddr(ln.Addr().String()),
		errCh:    make(chan error, 1),
	}
	go func() {
		err := srv.Serve(ln)
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			s.errCh <- err
			return
		}
		s.errCh <- nil
	}()
	return s, nil
}

// URL 返回窗口应加载的本机地址。
func (s *Server) URL() string { return s.url }

// Errors 在 HTTP 服务异常退出时返回错误；正常关闭时返回 nil。
func (s *Server) Errors() <-chan error { return s.errCh }

// Stop 优雅关闭 HTTP 服务并关闭数据库连接，可重复调用。
func (s *Server) Stop(ctx context.Context) error {
	s.stopOnce.Do(func() {
		if err := s.http.Shutdown(ctx); err != nil {
			_ = s.http.Close()
			s.stopErr = err
		}
		if err := s.auth.Close(); err != nil && s.stopErr == nil {
			s.stopErr = err
		}
		if err := s.accounts.Close(); err != nil && s.stopErr == nil {
			s.stopErr = err
		}
	})
	return s.stopErr
}
