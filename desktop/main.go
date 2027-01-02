// MOGE 桌面端：使用 MyGo 系统窗口承载现有墨格 Web 前端与本地 HTTP 服务。
package main

import (
	"context"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/egoist/mygo"
	"github.com/iamartinlong/Moge/server/desktopapp"
)

func main() {
	app := mygo.App

	// 单实例锁必须在监听 8199 之前获取；第二次启动应聚焦已有窗口而不是抢占端口。
	if !app.RequestSingleInstanceLock() {
		return
	}

	var win *mygo.Window
	app.OnSecondInstance(func(args []string, workingDir string) {
		if win != nil {
			win.Restore()
			win.Show()
			win.Focus()
		}
	})

	version := app.Version()
	if version == "" {
		version = "dev"
	}

	userDataDir, err := app.Path(mygo.PathUserData)
	if err != nil {
		showStartupError(app, "无法获取用户数据目录", err)
		return
	}
	setupLog(userDataDir)

	opts, err := desktopapp.LoadOptions(version, filepath.Join(userDataDir, "data"))
	if err != nil {
		showStartupError(app, "启动参数错误", err)
		return
	}
	srv, err := desktopapp.Start(opts)
	if err != nil {
		showStartupError(app, "墨格 MOGE 启动失败", err)
		return
	}
	log.Printf("墨格 MOGE 桌面端 %s 启动: %s (数据目录: %s)", version, srv.URL(), opts.DataDir)

	app.WhenReady(func() {
		win = mygo.NewWindow(mygo.WindowOptions{
			Title:           "墨格 MOGE",
			Width:           1440,
			Height:          900,
			MinWidth:        1024,
			MinHeight:       700,
			StateKey:        "main",
			BackgroundColor: "light-dark(#f6f8f7, #0f1514)",
		})
		page := win.Page()
		page.OnConsoleMessage(func(m mygo.ConsoleMessage) {
			if m.Level == mygo.ConsoleError || m.Level == mygo.ConsoleWarn {
				log.Printf("[page:%s] %s (%s:%d)", m.Level, m.Text, m.URL, m.Line)
			}
		})
		page.OnDidFailLoad(func(loadErr *mygo.LoadError) {
			log.Printf("页面加载失败: %v", loadErr)
		})
		page.LoadURL(srv.URL())

		go func() {
			if err := <-srv.Errors(); err != nil && !errors.Is(err, http.ErrServerClosed) {
				log.Printf("HTTP 服务异常退出: %v", err)
				mygo.Dialog.Error("墨格 MOGE 服务异常", err.Error())
				app.Quit()
			}
		}()
	})

	app.OnQuit(func() {
		stopServer(srv)
	})

	runErr := app.Run()
	stopServer(srv)
	if runErr != nil {
		log.Printf("桌面端异常退出: %v", runErr)
	}
}

// showStartupError 在事件循环就绪后显示原生错误对话框并退出。
// 打包后的桌面应用没有控制台窗口，直接 log.Fatal 会让用户看不到失败原因。
func showStartupError(app *mygo.Application, title string, cause error) {
	log.Printf("%s: %v", title, cause)
	app.WhenReady(func() {
		mygo.Dialog.Error(title, cause.Error())
		app.Quit()
	})
	if err := app.Run(); err != nil {
		log.Printf("显示启动错误对话框失败: %v", err)
	}
}

func stopServer(srv *desktopapp.Server) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Stop(ctx); err != nil {
		log.Printf("关闭墨格服务出错: %v", err)
	}
}

func setupLog(userDataDir string) {
	logDir := filepath.Join(userDataDir, "logs")
	if err := os.MkdirAll(logDir, 0o755); err != nil {
		return
	}
	logPath := filepath.Join(logDir, "desktop.log")
	// 控制日志体积：超过 2MB 时在下次启动轮转一份 .old，避免长期运行无限增长。
	if info, err := os.Stat(logPath); err == nil && info.Size() > 2<<20 {
		_ = os.Remove(logPath + ".old")
		_ = os.Rename(logPath, logPath+".old")
	}
	f, err := os.OpenFile(logPath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return
	}
	log.SetOutput(io.MultiWriter(os.Stderr, f))
}
