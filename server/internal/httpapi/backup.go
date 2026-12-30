package httpapi

import (
	"archive/zip"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/iamartinlong/Moge/server/internal/store"
)

type snapshot struct {
	Format   string                     `json:"format"`
	Version  string                     `json:"version"`
	Exported string                     `json:"exported_at"`
	Presets  []store.Preset             `json:"presets"`
	Settings map[string]json.RawMessage `json:"settings"`
}

const (
	// 单个文章文件的上限：超过就当坏包拒绝，而不是截断着收下
	maxEntryBytes = 64 << 20
	// 整包解压后的上限与条目数上限：挡住 zip bomb
	maxTotalBytes = 512 << 20
	maxEntries    = 5000
	// 上传的 zip 本身的上限（压缩态）
	maxUploadBytes = 512 << 20
	// 每次导入前都会留一份安全快照，只保留最近这些份
	keepSafetySnapshots = 20
)

// backup 打包 articles/*.md + snapshot.json：索引库不进包，导入时由 Reindex 重建。
// 先落到临时文件再发：否则 ReadDir/读文件失败时，头已经发出去了，
// 客户端会拿到一个"200 的残缺 zip"却以为备份成功。
func (a *API) backup(w http.ResponseWriter, r *http.Request) {
	st := a.store(r)
	name := fmt.Sprintf("moge-backup-%s.zip", time.Now().UTC().Format("20060102-150405"))
	path, err := a.writeZip(st, ".backup-*.zip")
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	defer os.Remove(path)

	f, err := os.Open(path)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	defer f.Close()
	fi, err := f.Stat()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", `attachment; filename="`+name+`"`)
	w.Header().Set("Content-Length", strconv.FormatInt(fi.Size(), 10))
	w.WriteHeader(http.StatusOK)
	if _, err := io.Copy(w, f); err != nil {
		log.Printf("备份传输中断：%v", err)
	}
}

// writeZip 把当前文章与方案/设置快照写进 DataDir 下的一个临时包，返回其路径。
// 调用方负责用完删除（模式形如 ".backup-*.zip"、".safety-*.zip"）。
func (a *API) writeZip(st *store.Store, pattern string) (string, error) {
	out, err := os.CreateTemp(a.accounts.DataDir(), pattern)
	if err != nil {
		return "", err
	}
	path := out.Name()
	if err := a.writeZipTo(st, out); err != nil {
		out.Close()
		os.Remove(path)
		return "", err
	}
	if err := out.Close(); err != nil {
		os.Remove(path)
		return "", fmt.Errorf("快照文件没能落盘: %w", err)
	}
	return path, nil
}

func (a *API) writeZipTo(st *store.Store, out io.Writer) error {
	zw := zip.NewWriter(out)
	entries, err := os.ReadDir(st.ArticlesDir())
	if err != nil {
		return fmt.Errorf("读取文章目录失败: %w", err)
	}
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".md") {
			continue
		}
		src, err := os.Open(filepath.Join(st.ArticlesDir(), e.Name()))
		if err != nil {
			return fmt.Errorf("读取 %s 失败: %w", e.Name(), err)
		}
		fw, err := zw.Create("articles/" + e.Name())
		if err != nil {
			src.Close()
			return err
		}
		if _, err := io.Copy(fw, src); err != nil {
			src.Close()
			return fmt.Errorf("打包 %s 失败: %w", e.Name(), err)
		}
		src.Close()
	}

	drawings, err := st.ExportDrawings()
	if err != nil {
		return fmt.Errorf("读取绘图失败: %w", err)
	}
	drawingManifest := make([]store.DrawingMeta, 0, len(drawings))
	for _, d := range drawings {
		drawingManifest = append(drawingManifest, d.DrawingMeta)
		fw, err := zw.Create("drawings/" + d.ID + ".excalidraw")
		if err != nil {
			return err
		}
		if _, err := fw.Write(d.Scene); err != nil {
			return fmt.Errorf("打包绘图 %s 失败: %w", d.ID, err)
		}
	}
	fw, err := zw.Create("drawings/index.json")
	if err != nil {
		return err
	}
	enc := json.NewEncoder(fw)
	enc.SetIndent("", "  ")
	if err := enc.Encode(drawingManifest); err != nil {
		return fmt.Errorf("写入绘图清单失败: %w", err)
	}

	presets, err := a.accounts.ListPresets()
	if err != nil {
		return fmt.Errorf("读取样式方案失败: %w", err)
	}
	settings, err := a.accounts.ListSettings()
	if err != nil {
		return fmt.Errorf("读取全局设置失败: %w", err)
	}
	fw, err = zw.Create("snapshot.json")
	if err != nil {
		return err
	}
	enc = json.NewEncoder(fw)
	enc.SetIndent("", "  ")
	if err := enc.Encode(snapshot{
		Format: "moge/2", Version: a.version,
		Exported: time.Now().UTC().Format(time.RFC3339), Presets: presets, Settings: settings,
	}); err != nil {
		return fmt.Errorf("写入 snapshot.json 失败: %w", err)
	}
	// zip 的中央目录在 Close 里写，漏掉它就会得到一个打不开的包
	return zw.Close()
}

// importArchive 还原备份包：先给现状留一份安全快照，再落文件、重建索引。
// 语义是「同名覆盖 + 包外文章保留」，而方案与设置是整体替换；响应里会把这两件事都说清。
func (a *API) importArchive(w http.ResponseWriter, r *http.Request) {
	st := a.store(r)
	tmp, err := a.readUpload(w, r)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	defer os.Remove(tmp)

	safety, err := a.snapshotCurrent(st)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, fmt.Errorf("导入前留安全快照失败: %w", err))
		return
	}

	zr, err := zip.OpenReader(tmp)
	if err != nil {
		writeErr(w, http.StatusBadRequest, fmt.Errorf("压缩包打不开: %w", err))
		return
	}
	defer zr.Close()

	if len(zr.File) > maxEntries {
		writeErr(w, http.StatusBadRequest, fmt.Errorf("压缩包条目数 %d 超过上限 %d，拒绝解压", len(zr.File), maxEntries))
		return
	}
	var declared uint64
	for _, f := range zr.File {
		declared += f.UncompressedSize64
	}
	if declared > maxTotalBytes {
		writeErr(w, http.StatusBadRequest, fmt.Errorf("压缩包解压后约 %d 字节，超过上限 %d", declared, maxTotalBytes))
		return
	}

	// 清单可能排在场景文件之后，先单独读一遍，第二遍再按清单 restore。
	drawingManifest := map[string]store.DrawingMeta{}
	for _, f := range zr.File {
		if f.FileInfo().IsDir() || filepath.ToSlash(f.Name) != "drawings/index.json" {
			continue
		}
		rc, err := f.Open()
		if err != nil {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("绘图清单打不开: %w", err))
			return
		}
		var list []store.DrawingMeta
		decErr := json.NewDecoder(io.LimitReader(rc, 4<<20)).Decode(&list)
		rc.Close()
		if decErr != nil {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("绘图清单解析失败: %w", decErr))
			return
		}
		for _, m := range list {
			if store.ValidID(m.ID) {
				drawingManifest[m.ID] = m
			}
		}
	}

	var sn *snapshot
	written := 0
	drawingsWritten := 0
	importedDrawingIDs := make([]string, 0)
	for _, f := range zr.File {
		clean := filepath.ToSlash(f.Name)
		if f.FileInfo().IsDir() {
			continue
		}
		switch {
		case strings.HasPrefix(clean, "drawings/") && strings.HasSuffix(clean, ".excalidraw"):
			rel := strings.TrimPrefix(clean, "drawings/")
			id := strings.TrimSuffix(rel, ".excalidraw")
			if !store.ValidID(id) || strings.ContainsAny(id, `/\`) {
				continue
			}
			data, err := readEntry(f)
			if err != nil {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("绘图 %s 解不出来: %w", id, err))
				return
			}
			meta := drawingManifest[id]
			meta.ID = id
			if _, err := st.ImportDrawing(meta, json.RawMessage(data)); err != nil {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("绘图 %s 无法恢复: %w", id, err))
				return
			}
			drawingsWritten++
			importedDrawingIDs = append(importedDrawingIDs, id)
		case strings.HasPrefix(clean, "articles/") && strings.HasSuffix(clean, ".md"):
			id := strings.TrimSuffix(filepath.Base(clean), ".md")
			if !store.ValidID(id) {
				continue
			}
			data, err := readEntry(f)
			if err != nil {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("文章 %s 解不出来: %w", id, err))
				return
			}
			// 原子落盘：中途失败只会留下旧文件，不会把真相源写成半截
			if err := st.WriteArticleFile(id, data); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			written++
		case clean == "snapshot.json":
			rc, err := f.Open()
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			var s snapshot
			decErr := json.NewDecoder(io.LimitReader(rc, maxEntryBytes)).Decode(&s)
			rc.Close()
			if decErr != nil {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("备份包里的 snapshot.json 解析失败: %w", decErr))
				return
			}
			sn = &s
		}
	}

	if written == 0 && drawingsWritten == 0 && sn == nil {
		writeErr(w, http.StatusBadRequest, fmt.Errorf("包里既没有 articles/*.md、drawings/*.excalidraw 也没有 snapshot.json，不像本工具的备份"))
		return
	}

	// 样式方案与设置是全局共享的：默认只还原当前公众号文章，避免一次账号备份导入
	// 悄悄覆盖所有公众号正在使用的全局配置；只有显式要求时才整体替换。
	restoreConfig := r.URL.Query().Get("restore_config") == "1"
	if !restoreConfig && r.MultipartForm != nil {
		restoreConfig = r.FormValue("restore_config") == "1"
	}
	if sn != nil && restoreConfig {
		if err := a.accounts.ReplacePresets(sn.Presets); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		if err := a.accounts.ReplaceSettings(sn.Settings); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
	}
	if err := st.Reindex(); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	a.pruneSafetySnapshots()
	writeJSON(w, http.StatusOK, map[string]any{
		"imported_articles":    written,
		"article_total":        st.Count(),
		"imported_drawings":    drawingsWritten,
		"imported_drawing_ids": importedDrawingIDs,
		"drawing_total":        st.CountDrawings(),
		"safety_backup":        filepath.Base(safety),
		"config_restored":      sn != nil && restoreConfig,
	})
}

// readEntry 读出单个 zip 条目，超限就报错——以前用 LimitReader 静默截断，
// 等于把一篇被削掉尾巴的正文当成导入成功。
func readEntry(f *zip.File) ([]byte, error) {
	rc, err := f.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	data, err := io.ReadAll(io.LimitReader(rc, maxEntryBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) > maxEntryBytes {
		return nil, fmt.Errorf("单文件超过 %d 字节上限", maxEntryBytes)
	}
	return data, nil
}

func (a *API) readUpload(w http.ResponseWriter, r *http.Request) (string, error) {
	out, err := os.CreateTemp(a.accounts.DataDir(), ".upload-*.zip")
	if err != nil {
		return "", err
	}
	defer out.Close()

	// 在解析 multipart 之前先限制请求体，避免超大 multipart 先把磁盘临时文件写满
	r.Body = http.MaxBytesReader(w, r.Body, int64(maxUploadBytes+(16<<20)))
	// multipart 之外还允许 curl --data-binary @backup.zip 这种直传（冒烟脚本就这么用）
	var src io.Reader = r.Body
	if err := r.ParseMultipartForm(32 << 20); err == nil {
		if f, _, ferr := r.FormFile("archive"); ferr == nil {
			defer f.Close()
			defer r.MultipartForm.RemoveAll()
			src = f
		}
	}

	n, err := io.CopyN(out, src, maxUploadBytes+1)
	if err != nil && err != io.EOF {
		return "", err
	}
	if n > maxUploadBytes {
		return "", fmt.Errorf("压缩包超过 %d 字节上限", maxUploadBytes)
	}
	if n == 0 {
		return "", fmt.Errorf("未收到压缩包（表单字段 archive 或请求体二选一）")
	}
	return out.Name(), nil
}

// snapshotCurrent 给现状留一份可回退的包，文件名精确到纳秒避免同秒撞名
func (a *API) snapshotCurrent(st *store.Store) (string, error) {
	pattern := fmt.Sprintf(".safety-%s-*.zip", time.Now().UTC().Format("20060102-150405"))
	return a.writeZip(st, pattern)
}

func (a *API) pruneSafetySnapshots() {
	matches, err := filepath.Glob(filepath.Join(a.accounts.DataDir(), ".safety-*.zip"))
	if err != nil || len(matches) <= keepSafetySnapshots {
		return
	}
	sort.Strings(matches) // 名字里带 UTC 时间戳，字典序即时间序
	for _, old := range matches[:len(matches)-keepSafetySnapshots] {
		if err := os.Remove(old); err != nil {
			log.Printf("清理旧安全快照失败：%s: %v", old, err)
			continue
		}
		log.Printf("已清理旧安全快照：%s", filepath.Base(old))
	}
}
