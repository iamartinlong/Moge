package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/auth"
	"github.com/iamartinlong/Moge/server/internal/config"
	"github.com/iamartinlong/Moge/server/internal/console"
	"github.com/iamartinlong/Moge/server/internal/httpapi"
)

var version = "dev"

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		console.ShowError("墨格 MOGE 启动失败", err.Error())
		os.Exit(1)
	}
}

// run 单独抽出来是为了让 defer st.Close() 在所有退出路径上都能跑到：
// 原先各处直接 os.Exit(1)，WAL 来不及 checkpoint，下次启动得靠 Reindex 兜底。
func run() error {
	cfg, err := config.Load(version)
	if err != nil {
		return fmt.Errorf("启动参数错误: %w", err)
	}
	accSvc, err := account.Open(cfg.DataDir)
	if err != nil {
		return fmt.Errorf("打开数据目录失败: %w", err)
	}
	defer accSvc.Close()
	fts := false
	if st, err := accSvc.StoreFor(""); err == nil {
		fts = st.FTSAvailable()
	}
	authSvc, err := auth.Open(cfg.DataDir)
	if err != nil {
		return fmt.Errorf("打开认证库失败: %w", err)
	}
	defer authSvc.Close()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	srv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           httpapi.New(accSvc, authSvc, cfg.Version, httpapi.Options{AllowPublic: cfg.AllowPublic}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       5 * time.Minute,
		WriteTimeout:      10 * time.Minute,
		IdleTimeout:       2 * time.Minute,
		MaxHeaderBytes:    1 << 20,
	}
	ln, err := net.Listen("tcp", cfg.Addr)
	if err != nil {
		return fmt.Errorf("监听 %s 失败: %w\n端口被占用时换一个：moge -addr 127.0.0.1:8299", cfg.Addr, err)
	}
	defer ln.Close()

	url := cfg.URL()
	fmt.Printf("墨格 MOGE %s  数据目录: %s  全文检索: %v\n打开 %s\n", cfg.Version, cfg.DataDir, fts, url)

	errCh := make(chan error, 1)
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
			return
		}
		errCh <- nil
	}()

	if cfg.OpenBrowser {
		go func() {
			if err := openBrowser(url); err != nil {
				fmt.Fprintf(os.Stderr, "自动打开浏览器失败: %v\n请手动访问 %s\n", err, url)
			}
		}()
	}

	select {
	case err := <-errCh:
		if err != nil {
			return fmt.Errorf("监听 %s 失败: %w\n端口被占用时换一个：moge -addr 127.0.0.1:8299", cfg.Addr, err)
		}
		return nil
	case <-ctx.Done():
		// 收手时要等请求收尾，否则 SQLite 的 WAL 可能留下未落盘事务
		fmt.Println("正在停止…")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := srv.Shutdown(shutdownCtx); err != nil {
			return fmt.Errorf("停止超时: %w", err)
		}
	}
	return nil
}
