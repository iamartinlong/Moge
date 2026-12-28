package webapp

import (
	"embed"
	"io/fs"
	"net/http"
	"path"
	"strings"
)

//go:embed all:dist
var dist embed.FS

// Handler 返回内嵌 SPA 的处理器：命中文件就直发，未命中的非资源路径回落到 index.html，
// 这样单二进制直接跑 hash 路由或 history 路由都不需要在 Nginx 里配 try_files。
func Handler() (http.Handler, error) {
	sub, err := fs.Sub(dist, "dist")
	if err != nil {
		return nil, err
	}
	if _, err := fs.Stat(sub, "index.html"); err != nil {
		return nil, err
	}
	fileServer := http.FileServer(http.FS(sub))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upath := path.Clean("/" + strings.TrimPrefix(r.URL.Path, "/"))
		if upath == "/" {
			upath = "/index.html"
		}
		// 内嵌文件没有可比的 Last-Modified，浏览器只能启发式缓存：
		// 不给头的话换版本后仍会拿旧 index.html，用户看到的就是旧界面，还以为是页面坏了
		if strings.HasPrefix(upath, "/assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
		if f, err := sub.Open(strings.TrimPrefix(upath, "/")); err == nil {
			f.Close()
			fileServer.ServeHTTP(w, r)
			return
		}
		if path.Ext(upath) != "" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		http.ServeFileFS(w, r, sub, "index.html")
	}), nil
}
