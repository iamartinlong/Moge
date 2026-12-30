package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	defaultDrawingTitle       = "未命名绘图"
	maxDrawingTitleLen        = 100
	maxDrawingHistoryVersions = 20
)

var (
	ErrDrawingConflict        = errors.New("绘图已在其他窗口更新，请重新加载后再保存")
	ErrInvalidDrawing         = errors.New("绘图场景不是合法的 Excalidraw JSON")
	ErrInvalidDrawingTitle    = errors.New("绘图标题不能超过 100 个字符")
	ErrInvalidDrawingVersion  = errors.New("缺少有效的绘图版本号")
	ErrInvalidDrawingThumb    = errors.New("缩略图必须是 PNG、WebP 或 JPEG 图片")
	ErrDrawingTrashConflict   = errors.New("回收站中已存在同 ID 的绘图，无法移入回收站")
	ErrDrawingRestoreConflict = errors.New("绘图库中已存在同 ID 的绘图，无法恢复")
	defaultDrawingScene       = []byte(`{"type":"excalidraw","version":2,"source":"moge","elements":[],"appState":{},"files":{}}`)
)

// DrawingMeta 是列表与备份清单使用的绘图元数据。
type DrawingMeta struct {
	ID           string `json:"id"`
	Title        string `json:"title"`
	Version      int    `json:"version"`
	ElementCount int    `json:"element_count"`
	SizeBytes    int64  `json:"size_bytes"`
	HasThumbnail bool   `json:"has_thumbnail"`
	CreatedAt    string `json:"created_at"`
	UpdatedAt    string `json:"updated_at"`
}

// Drawing 是绘图详情：元数据 + 标准 Excalidraw 场景 JSON。
type Drawing struct {
	DrawingMeta
	Scene json.RawMessage `json:"scene"`
}

// DrawingTrashItem 是绘图回收站条目：绘图元数据 + 删除时间。
type DrawingTrashItem struct {
	DrawingMeta
	DeletedAt string `json:"deleted_at"`
}

// DrawingVersionMeta 是绘图历史版本元数据。
type DrawingVersionMeta struct {
	Version      int    `json:"version"`
	Title        string `json:"title"`
	SavedAt      string `json:"saved_at"`
	SizeBytes    int64  `json:"size_bytes"`
	ElementCount int    `json:"element_count"`
}

// DrawingVersionDetail 是历史版本详情：元数据 + 场景 JSON。
type DrawingVersionDetail struct {
	DrawingVersionMeta
	Scene json.RawMessage `json:"scene"`
}

const drawingColumns = `id, title, version, element_count, size_bytes, has_thumbnail, created_at, updated_at`
const drawingTrashColumns = drawingColumns + `, deleted_at`

type rowScanner interface {
	Scan(dest ...any) error
}

func scanDrawingMeta(row rowScanner) (DrawingMeta, error) {
	var (
		m         DrawingMeta
		thumbnail int
	)
	if err := row.Scan(&m.ID, &m.Title, &m.Version, &m.ElementCount, &m.SizeBytes, &thumbnail, &m.CreatedAt, &m.UpdatedAt); err != nil {
		return m, err
	}
	m.HasThumbnail = thumbnail != 0
	return m, nil
}

func (s *Store) drawingFile(id string) string {
	return filepath.Join(s.DrawingsDir(), id+".excalidraw")
}

func (s *Store) drawingThumbFile(id string) string {
	return filepath.Join(s.DrawingsDir(), id+".thumb.webp")
}

func (s *Store) drawingTrashFile(id string) string {
	return filepath.Join(s.DrawingsTrashDir(), id+".excalidraw")
}

func (s *Store) drawingTrashThumbFile(id string) string {
	return filepath.Join(s.DrawingsTrashDir(), id+".thumb.webp")
}

func (s *Store) drawingTrashMetaFile(id string) string {
	return filepath.Join(s.DrawingsTrashDir(), id+".meta.json")
}

func (s *Store) drawingHistoryRoot() string {
	return filepath.Join(s.DrawingsDir(), ".history")
}

func (s *Store) drawingHistoryDir(id string) string {
	return filepath.Join(s.drawingHistoryRoot(), id)
}

func (s *Store) drawingVersionFile(id string, version int) string {
	return filepath.Join(s.drawingHistoryDir(id), strconv.Itoa(version)+".excalidraw")
}

func (s *Store) drawingVersionMetaFile(id string, version int) string {
	return filepath.Join(s.drawingHistoryDir(id), strconv.Itoa(version)+".meta.json")
}

func scanDrawingTrashItem(row rowScanner) (DrawingTrashItem, error) {
	var (
		it        DrawingTrashItem
		thumbnail int
	)
	if err := row.Scan(&it.ID, &it.Title, &it.Version, &it.ElementCount, &it.SizeBytes, &thumbnail, &it.CreatedAt, &it.UpdatedAt, &it.DeletedAt); err != nil {
		return it, err
	}
	it.HasThumbnail = thumbnail != 0
	return it, nil
}

func marshalDrawingTrashItem(it DrawingTrashItem) ([]byte, error) {
	return json.MarshalIndent(it, "", "  ")
}

func boolInt(v bool) int {
	if v {
		return 1
	}
	return 0
}

func normalizeDrawingTitle(title string) (string, error) {
	title = strings.Join(strings.Fields(title), " ")
	if title == "" {
		title = defaultDrawingTitle
	}
	if utf8.RuneCountInString(title) > maxDrawingTitleLen {
		return "", ErrInvalidDrawingTitle
	}
	return title, nil
}

// validateDrawingScene 只做服务端必要的基础结构校验，不渲染、不执行场景内容。
func validateDrawingScene(raw []byte) (int, error) {
	var scene struct {
		Type     string            `json:"type"`
		Elements []json.RawMessage `json:"elements"`
	}
	if err := json.Unmarshal(raw, &scene); err != nil {
		return 0, ErrInvalidDrawing
	}
	if scene.Type != "excalidraw" || scene.Elements == nil {
		return 0, ErrInvalidDrawing
	}
	return len(scene.Elements), nil
}

func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

func (s *Store) ListDrawings(q string, limit, offset int) ([]DrawingMeta, int, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if offset < 0 {
		offset = 0
	}
	q = strings.TrimSpace(q)
	where := ""
	var args []any
	if q != "" {
		where = ` WHERE title LIKE ? ESCAPE '\'`
		args = append(args, "%"+escapeLike(q)+"%")
	}
	var total int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM drawings`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	queryArgs := append(append([]any{}, args...), limit, offset)
	rows, err := s.db.Query(`SELECT `+drawingColumns+` FROM drawings`+where+` ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`, queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]DrawingMeta, 0)
	for rows.Next() {
		m, err := scanDrawingMeta(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, m)
	}
	return out, total, rows.Err()
}

func (s *Store) getDrawingMeta(id string) (DrawingMeta, error) {
	if !ValidID(id) {
		return DrawingMeta{}, ErrNotFound
	}
	m, err := scanDrawingMeta(s.db.QueryRow(`SELECT `+drawingColumns+` FROM drawings WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return m, ErrNotFound
	}
	return m, err
}

func (s *Store) GetDrawing(id string) (Drawing, error) {
	m, err := s.getDrawingMeta(id)
	if err != nil {
		return Drawing{}, err
	}
	scene, err := os.ReadFile(s.drawingFile(id))
	if errors.Is(err, fs.ErrNotExist) {
		return Drawing{}, ErrNotFound
	}
	if err != nil {
		return Drawing{}, err
	}
	return Drawing{DrawingMeta: m, Scene: json.RawMessage(scene)}, nil
}

func (s *Store) CreateDrawing(title string, scene json.RawMessage) (Drawing, error) {
	title, err := normalizeDrawingTitle(title)
	if err != nil {
		return Drawing{}, err
	}
	if len(scene) == 0 {
		scene = append(json.RawMessage(nil), defaultDrawingScene...)
	}
	count, err := validateDrawingScene(scene)
	if err != nil {
		return Drawing{}, err
	}
	id := NewID()
	now := s.now()
	data := []byte(scene)
	if err := writeFileAtomic(s.drawingFile(id), data); err != nil {
		return Drawing{}, err
	}
	if _, err := s.db.Exec(`
		INSERT INTO drawings (id, title, version, element_count, size_bytes, has_thumbnail, created_at, updated_at)
		VALUES (?, ?, 1, ?, ?, 0, ?, ?)`,
		id, title, count, len(data), now, now); err != nil {
		_ = os.Remove(s.drawingFile(id))
		return Drawing{}, err
	}
	return Drawing{
		DrawingMeta: DrawingMeta{ID: id, Title: title, Version: 1, ElementCount: count, SizeBytes: int64(len(data)), CreatedAt: now, UpdatedAt: now},
		Scene:       json.RawMessage(append([]byte(nil), data...)),
	}, nil
}

// SaveDrawing 使用 baseVersion 做乐观锁，并在同一事务内完成版本检查、场景落盘与元数据更新。
func (s *Store) SaveDrawing(id, title string, scene json.RawMessage, baseVersion int) (Drawing, error) {
	if !ValidID(id) {
		return Drawing{}, ErrNotFound
	}
	if baseVersion < 1 {
		return Drawing{}, ErrInvalidDrawingVersion
	}
	if len(scene) == 0 {
		return Drawing{}, ErrInvalidDrawing
	}
	title, err := normalizeDrawingTitle(title)
	if err != nil {
		return Drawing{}, err
	}
	count, err := validateDrawingScene(scene)
	if err != nil {
		return Drawing{}, err
	}

	tx, err := s.db.Begin()
	if err != nil {
		return Drawing{}, err
	}
	defer func() { _ = tx.Rollback() }()

	var (
		currentTitle string
		version      int
		createdAt    string
		updatedAt    string
		elementCount int
		hasThumbnail int
	)
	err = tx.QueryRow(`SELECT title, version, created_at, updated_at, element_count, has_thumbnail FROM drawings WHERE id = ?`, id).
		Scan(&currentTitle, &version, &createdAt, &updatedAt, &elementCount, &hasThumbnail)
	if errors.Is(err, sql.ErrNoRows) {
		return Drawing{}, ErrNotFound
	}
	if err != nil {
		return Drawing{}, err
	}
	if version != baseVersion {
		return Drawing{}, ErrDrawingConflict
	}

	// 保存前先把当前场景归档为历史版本，历史文件与清单可被 Reindex 重建。
	oldScene, err := os.ReadFile(s.drawingFile(id))
	if err != nil {
		return Drawing{}, err
	}
	oldVersion := DrawingVersionMeta{
		Version:      version,
		Title:        currentTitle,
		SavedAt:      updatedAt,
		SizeBytes:    int64(len(oldScene)),
		ElementCount: elementCount,
	}
	if oldVersion.SavedAt == "" {
		oldVersion.SavedAt = createdAt
	}
	if err := s.writeDrawingVersion(id, oldVersion, oldScene); err != nil {
		return Drawing{}, err
	}
	if _, err := tx.Exec(`
		INSERT INTO drawing_versions (drawing_id, version, title, saved_at, size_bytes, element_count)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT(drawing_id, version) DO UPDATE SET
			title = excluded.title,
			saved_at = excluded.saved_at,
			size_bytes = excluded.size_bytes,
			element_count = excluded.element_count`,
		id, oldVersion.Version, oldVersion.Title, oldVersion.SavedAt, oldVersion.SizeBytes, oldVersion.ElementCount); err != nil {
		return Drawing{}, err
	}

	data := []byte(scene)
	if err := writeFileAtomic(s.drawingFile(id), data); err != nil {
		return Drawing{}, err
	}
	now := s.now()
	res, err := tx.Exec(`
		UPDATE drawings
		SET title = ?, version = ?, element_count = ?, size_bytes = ?, updated_at = ?,
			has_thumbnail = CASE WHEN ? = 0 THEN 0 ELSE has_thumbnail END
		WHERE id = ? AND version = ?`,
		title, version+1, count, len(data), now, count, id, version)
	if err != nil {
		return Drawing{}, err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return Drawing{}, err
	}
	if affected == 0 {
		return Drawing{}, ErrDrawingConflict
	}
	if err := tx.Commit(); err != nil {
		return Drawing{}, err
	}
	if count == 0 {
		_ = os.Remove(s.drawingThumbFile(id))
	}
	if err := s.pruneDrawingVersions(id); err != nil {
		log.Printf("清理绘图历史版本失败 (%s): %v", id, err)
	}
	return Drawing{
		DrawingMeta: DrawingMeta{
			ID: id, Title: title, Version: version + 1, ElementCount: count, SizeBytes: int64(len(data)),
			HasThumbnail: hasThumbnail != 0 && count > 0, CreatedAt: createdAt, UpdatedAt: now,
		},
		Scene: json.RawMessage(append([]byte(nil), data...)),
	}, nil
}

// RenameDrawing 只改标题，不读取也不重写场景文件；递增版本避免已打开的编辑器静默覆盖新标题。
func (s *Store) RenameDrawing(id, title string) (DrawingMeta, error) {
	if !ValidID(id) {
		return DrawingMeta{}, ErrNotFound
	}
	title, err := normalizeDrawingTitle(title)
	if err != nil {
		return DrawingMeta{}, err
	}
	res, err := s.db.Exec(`UPDATE drawings SET title = ?, version = version + 1, updated_at = ? WHERE id = ?`, title, s.now(), id)
	if err != nil {
		return DrawingMeta{}, err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return DrawingMeta{}, err
	}
	if affected == 0 {
		return DrawingMeta{}, ErrNotFound
	}
	return s.getDrawingMeta(id)
}

// ImportDrawing 供备份恢复使用：保留原 ID、版本与时间戳，缩略图清空等待重新生成。
func (s *Store) ImportDrawing(meta DrawingMeta, scene json.RawMessage) (DrawingMeta, error) {
	if !ValidID(meta.ID) {
		return DrawingMeta{}, fmt.Errorf("非法绘图 id")
	}
	title, err := normalizeDrawingTitle(meta.Title)
	if err != nil {
		return DrawingMeta{}, err
	}
	count, err := validateDrawingScene(scene)
	if err != nil {
		return DrawingMeta{}, err
	}
	if meta.Version < 1 {
		meta.Version = 1
	}
	now := s.now()
	createdAt := strings.TrimSpace(meta.CreatedAt)
	if createdAt == "" {
		createdAt = now
	}
	updatedAt := strings.TrimSpace(meta.UpdatedAt)
	if updatedAt == "" {
		updatedAt = createdAt
	}
	data := []byte(scene)
	if err := writeFileAtomic(s.drawingFile(meta.ID), data); err != nil {
		return DrawingMeta{}, err
	}
	if err := os.Remove(s.drawingThumbFile(meta.ID)); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return DrawingMeta{}, err
	}
	if _, err := s.db.Exec(`
		INSERT INTO drawings (id, title, version, element_count, size_bytes, has_thumbnail, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, 0, ?, ?)
		ON CONFLICT(id) DO UPDATE SET
			title = excluded.title,
			version = excluded.version,
			element_count = excluded.element_count,
			size_bytes = excluded.size_bytes,
			has_thumbnail = 0,
			created_at = excluded.created_at,
			updated_at = excluded.updated_at`,
		meta.ID, title, meta.Version, count, len(data), createdAt, updatedAt); err != nil {
		return DrawingMeta{}, err
	}
	return DrawingMeta{
		ID: meta.ID, Title: title, Version: meta.Version, ElementCount: count, SizeBytes: int64(len(data)),
		HasThumbnail: false, CreatedAt: createdAt, UpdatedAt: updatedAt,
	}, nil
}

// ExportDrawings 返回全部绘图及场景内容，供备份打包使用；场景文件缺失时直接报错，不静默漏打。
func (s *Store) ExportDrawings() ([]Drawing, error) {
	rows, err := s.db.Query(`SELECT ` + drawingColumns + ` FROM drawings ORDER BY created_at ASC, id ASC`)
	if err != nil {
		return nil, err
	}
	metas := make([]DrawingMeta, 0)
	for rows.Next() {
		m, err := scanDrawingMeta(rows)
		if err != nil {
			rows.Close()
			return nil, err
		}
		metas = append(metas, m)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	out := make([]Drawing, 0, len(metas))
	for _, m := range metas {
		scene, err := os.ReadFile(s.drawingFile(m.ID))
		if err != nil {
			return nil, fmt.Errorf("读取绘图 %s 失败: %w", m.ID, err)
		}
		out = append(out, Drawing{DrawingMeta: m, Scene: json.RawMessage(scene)})
	}
	return out, nil
}

func truncateRunes(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	return string([]rune(s)[:max])
}

func (s *Store) DuplicateDrawing(id string) (Drawing, error) {
	orig, err := s.GetDrawing(id)
	if err != nil {
		return Drawing{}, err
	}
	title := truncateRunes(strings.TrimSpace(orig.Title), maxDrawingTitleLen-3) + " 副本"
	dup, err := s.CreateDrawing(title, orig.Scene)
	if err != nil {
		return Drawing{}, err
	}
	if orig.HasThumbnail {
		if data, _, err := s.GetDrawingThumbnail(id); err == nil {
			if err := s.SaveDrawingThumbnail(dup.ID, data); err == nil {
				dup.HasThumbnail = true
			}
		}
	}
	return dup, nil
}

func (s *Store) writeDrawingVersion(id string, meta DrawingVersionMeta, scene []byte) error {
	if !ValidID(id) || meta.Version < 1 {
		return ErrNotFound
	}
	if err := os.MkdirAll(s.drawingHistoryDir(id), 0o755); err != nil {
		return err
	}
	scenePath := s.drawingVersionFile(id, meta.Version)
	if err := writeFileAtomic(scenePath, scene); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(meta, "", "  ")
	if err != nil {
		_ = os.Remove(scenePath)
		return err
	}
	if err := writeFileAtomic(s.drawingVersionMetaFile(id, meta.Version), raw); err != nil {
		_ = os.Remove(scenePath)
		return err
	}
	return nil
}

func (s *Store) pruneDrawingVersions(id string) error {
	rows, err := s.db.Query(`SELECT version FROM drawing_versions WHERE drawing_id = ? ORDER BY version DESC`, id)
	if err != nil {
		return err
	}
	versions := make([]int, 0)
	for rows.Next() {
		var version int
		if err := rows.Scan(&version); err != nil {
			rows.Close()
			return err
		}
		versions = append(versions, version)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()
	if len(versions) <= maxDrawingHistoryVersions {
		return nil
	}
	for _, version := range versions[maxDrawingHistoryVersions:] {
		if _, err := s.db.Exec(`DELETE FROM drawing_versions WHERE drawing_id = ? AND version = ?`, id, version); err != nil {
			return err
		}
		for _, path := range []string{s.drawingVersionFile(id, version), s.drawingVersionMetaFile(id, version)} {
			if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
				return err
			}
		}
	}
	return nil
}

func (s *Store) ListDrawingVersions(id string) ([]DrawingVersionMeta, error) {
	if _, err := s.getDrawingMeta(id); err != nil {
		return nil, err
	}
	rows, err := s.db.Query(`
		SELECT version, title, saved_at, size_bytes, element_count
		FROM drawing_versions WHERE drawing_id = ? ORDER BY version DESC`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]DrawingVersionMeta, 0)
	for rows.Next() {
		var m DrawingVersionMeta
		if err := rows.Scan(&m.Version, &m.Title, &m.SavedAt, &m.SizeBytes, &m.ElementCount); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (s *Store) GetDrawingVersion(id string, version int) (DrawingVersionDetail, error) {
	if _, err := s.getDrawingMeta(id); err != nil {
		return DrawingVersionDetail{}, err
	}
	if version < 1 {
		return DrawingVersionDetail{}, ErrNotFound
	}
	var m DrawingVersionMeta
	err := s.db.QueryRow(`
		SELECT version, title, saved_at, size_bytes, element_count
		FROM drawing_versions WHERE drawing_id = ? AND version = ?`, id, version).
		Scan(&m.Version, &m.Title, &m.SavedAt, &m.SizeBytes, &m.ElementCount)
	if errors.Is(err, sql.ErrNoRows) {
		return DrawingVersionDetail{}, ErrNotFound
	}
	if err != nil {
		return DrawingVersionDetail{}, err
	}
	scene, err := os.ReadFile(s.drawingVersionFile(id, version))
	if errors.Is(err, fs.ErrNotExist) {
		return DrawingVersionDetail{}, ErrNotFound
	}
	if err != nil {
		return DrawingVersionDetail{}, err
	}
	return DrawingVersionDetail{DrawingVersionMeta: m, Scene: json.RawMessage(scene)}, nil
}

// RestoreDrawingVersion 以指定历史版本创建新版本（当前场景也会先归档为历史版本）。
func (s *Store) RestoreDrawingVersion(id string, version, baseVersion int) (Drawing, error) {
	detail, err := s.GetDrawingVersion(id, version)
	if err != nil {
		return Drawing{}, err
	}
	return s.SaveDrawing(id, detail.Title, detail.Scene, baseVersion)
}

// DeleteDrawing 把绘图移入回收站：场景文件、缩略图与元数据清单移入当前公众号 drawings-trash/。
func (s *Store) DeleteDrawing(id string) error {
	m, err := s.getDrawingMeta(id)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(s.DrawingsTrashDir(), 0o755); err != nil {
		return err
	}
	sceneSrc, sceneDst := s.drawingFile(id), s.drawingTrashFile(id)
	thumbSrc, thumbDst := s.drawingThumbFile(id), s.drawingTrashThumbFile(id)
	metaPath := s.drawingTrashMetaFile(id)
	if _, err := os.Stat(sceneDst); err == nil {
		return ErrDrawingTrashConflict
	} else if !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	if _, err := os.Stat(metaPath); err == nil {
		return ErrDrawingTrashConflict
	} else if !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	hasThumb := false
	if _, err := os.Stat(thumbSrc); err == nil {
		hasThumb = true
	} else if !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	if err := os.Rename(sceneSrc, sceneDst); err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return ErrNotFound
		}
		return err
	}
	movedThumb := false
	rollbackFiles := func() {
		if movedThumb {
			_ = os.Rename(thumbDst, thumbSrc)
		}
		_ = os.Rename(sceneDst, sceneSrc)
	}
	if hasThumb {
		if err := os.Rename(thumbSrc, thumbDst); err != nil {
			rollbackFiles()
			return err
		}
		movedThumb = true
	}
	deleted := DrawingTrashItem{DrawingMeta: m, DeletedAt: s.now()}
	deleted.HasThumbnail = hasThumb
	metaBytes, err := marshalDrawingTrashItem(deleted)
	if err != nil {
		rollbackFiles()
		return err
	}
	if err := writeFileAtomic(metaPath, metaBytes); err != nil {
		rollbackFiles()
		return err
	}
	tx, err := s.db.Begin()
	if err != nil {
		_ = os.Remove(metaPath)
		rollbackFiles()
		return err
	}
	defer func() { _ = tx.Rollback() }()
	res, err := tx.Exec(`DELETE FROM drawings WHERE id = ?`, id)
	if err != nil {
		_ = os.Remove(metaPath)
		rollbackFiles()
		return err
	}
	if affected, err := res.RowsAffected(); err != nil || affected == 0 {
		_ = os.Remove(metaPath)
		rollbackFiles()
		if err != nil {
			return err
		}
		return ErrNotFound
	}
	if _, err := tx.Exec(`
		INSERT INTO drawings_trash (id, title, version, element_count, size_bytes, has_thumbnail, created_at, updated_at, deleted_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		deleted.ID, deleted.Title, deleted.Version, deleted.ElementCount, deleted.SizeBytes, boolInt(deleted.HasThumbnail),
		deleted.CreatedAt, deleted.UpdatedAt, deleted.DeletedAt); err != nil {
		_ = os.Remove(metaPath)
		rollbackFiles()
		return err
	}
	if err := tx.Commit(); err != nil {
		_ = os.Remove(metaPath)
		rollbackFiles()
		return err
	}
	return nil
}

func (s *Store) ListDrawingTrash(q string, limit, offset int) ([]DrawingTrashItem, int, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if offset < 0 {
		offset = 0
	}
	q = strings.TrimSpace(q)
	where := ""
	var args []any
	if q != "" {
		where = ` WHERE title LIKE ? ESCAPE '\'`
		args = append(args, "%"+escapeLike(q)+"%")
	}
	var total int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM drawings_trash`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	queryArgs := append(append([]any{}, args...), limit, offset)
	rows, err := s.db.Query(`SELECT `+drawingTrashColumns+` FROM drawings_trash`+where+` ORDER BY deleted_at DESC, id DESC LIMIT ? OFFSET ?`, queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]DrawingTrashItem, 0)
	for rows.Next() {
		it, err := scanDrawingTrashItem(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, it)
	}
	return out, total, rows.Err()
}

// RestoreDrawing 把回收站中的绘图恢复到绘图库，保留原 ID、版本与时间戳。
func (s *Store) RestoreDrawing(id string) (DrawingMeta, error) {
	if !ValidID(id) {
		return DrawingMeta{}, ErrNotFound
	}
	item, err := scanDrawingTrashItem(s.db.QueryRow(`SELECT `+drawingTrashColumns+` FROM drawings_trash WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return DrawingMeta{}, ErrNotFound
	}
	if err != nil {
		return DrawingMeta{}, err
	}
	if _, err := s.getDrawingMeta(id); err == nil {
		return DrawingMeta{}, ErrDrawingRestoreConflict
	} else if !errors.Is(err, ErrNotFound) {
		return DrawingMeta{}, err
	}
	sceneSrc, sceneDst := s.drawingTrashFile(id), s.drawingFile(id)
	thumbSrc, thumbDst := s.drawingTrashThumbFile(id), s.drawingThumbFile(id)
	metaPath := s.drawingTrashMetaFile(id)
	if _, err := os.Stat(sceneSrc); err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return DrawingMeta{}, ErrNotFound
		}
		return DrawingMeta{}, err
	}
	if _, err := os.Stat(sceneDst); err == nil {
		return DrawingMeta{}, ErrDrawingRestoreConflict
	} else if !errors.Is(err, fs.ErrNotExist) {
		return DrawingMeta{}, err
	}
	if err := os.MkdirAll(s.DrawingsDir(), 0o755); err != nil {
		return DrawingMeta{}, err
	}
	if err := os.Rename(sceneSrc, sceneDst); err != nil {
		return DrawingMeta{}, err
	}
	hasThumb := false
	if _, err := os.Stat(thumbSrc); err == nil {
		hasThumb = true
	} else if !errors.Is(err, fs.ErrNotExist) {
		_ = os.Rename(sceneDst, sceneSrc)
		return DrawingMeta{}, err
	}
	movedThumb := false
	rollbackFiles := func() {
		if movedThumb {
			_ = os.Rename(thumbDst, thumbSrc)
		}
		_ = os.Rename(sceneDst, sceneSrc)
	}
	if hasThumb {
		if err := os.Rename(thumbSrc, thumbDst); err != nil {
			rollbackFiles()
			return DrawingMeta{}, err
		}
		movedThumb = true
	}
	item.HasThumbnail = hasThumb
	metaBytes, err := marshalDrawingTrashItem(item)
	if err != nil {
		rollbackFiles()
		return DrawingMeta{}, err
	}
	tx, err := s.db.Begin()
	if err != nil {
		rollbackFiles()
		return DrawingMeta{}, err
	}
	defer func() { _ = tx.Rollback() }()
	res, err := tx.Exec(`DELETE FROM drawings_trash WHERE id = ?`, id)
	if err != nil {
		rollbackFiles()
		return DrawingMeta{}, err
	}
	if affected, err := res.RowsAffected(); err != nil || affected == 0 {
		rollbackFiles()
		if err != nil {
			return DrawingMeta{}, err
		}
		return DrawingMeta{}, ErrNotFound
	}
	if _, err := tx.Exec(`
		INSERT INTO drawings (id, title, version, element_count, size_bytes, has_thumbnail, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		item.ID, item.Title, item.Version, item.ElementCount, item.SizeBytes, boolInt(hasThumb),
		item.CreatedAt, item.UpdatedAt); err != nil {
		rollbackFiles()
		return DrawingMeta{}, err
	}
	if err := os.Remove(metaPath); err != nil && !errors.Is(err, fs.ErrNotExist) {
		rollbackFiles()
		return DrawingMeta{}, err
	}
	if err := tx.Commit(); err != nil {
		rollbackFiles()
		_ = writeFileAtomic(metaPath, metaBytes)
		return DrawingMeta{}, err
	}
	return s.getDrawingMeta(id)
}

// PurgeDrawing 彻底删除回收站中的一条绘图及其场景/缩略图/元数据清单。
func (s *Store) PurgeDrawing(id string) error {
	if !ValidID(id) {
		return ErrNotFound
	}
	var exists int
	err := s.db.QueryRow(`SELECT 1 FROM drawings_trash WHERE id = ?`, id).Scan(&exists)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if err := os.Remove(s.drawingTrashMetaFile(id)); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	res, err := s.db.Exec(`DELETE FROM drawings_trash WHERE id = ?`, id)
	if err != nil {
		return err
	}
	if affected, err := res.RowsAffected(); err != nil {
		return err
	} else if affected == 0 {
		return ErrNotFound
	}
	if _, err := s.db.Exec(`DELETE FROM drawing_versions WHERE drawing_id = ?`, id); err != nil {
		return err
	}
	if err := os.RemoveAll(s.drawingHistoryDir(id)); err != nil {
		return err
	}
	for _, path := range []string{s.drawingTrashFile(id), s.drawingTrashThumbFile(id)} {
		if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return err
		}
	}
	return nil
}

// ClearDrawingTrash 清空当前公众号的绘图回收站，返回清理数量。
func (s *Store) ClearDrawingTrash() (int, error) {
	rows, err := s.db.Query(`SELECT id FROM drawings_trash ORDER BY deleted_at DESC, id DESC`)
	if err != nil {
		return 0, err
	}
	ids := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return 0, err
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return 0, err
	}
	rows.Close()
	cleared := 0
	for _, id := range ids {
		if err := s.PurgeDrawing(id); err != nil {
			return cleared, err
		}
		cleared++
	}
	return cleared, nil
}

// reindexDrawingsTrash 按 drawings-trash/ 下的 *.meta.json + 场景文件重建回收站索引。
func (s *Store) reindexDrawingsTrash() error {
	entries, err := os.ReadDir(s.DrawingsTrashDir())
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	seen := map[string]bool{}
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".meta.json") {
			continue
		}
		id := strings.TrimSuffix(e.Name(), ".meta.json")
		if !ValidID(id) {
			continue
		}
		raw, err := os.ReadFile(filepath.Join(s.DrawingsTrashDir(), e.Name()))
		if err != nil {
			log.Printf("绘图回收站重建：读 %s 失败，本次跳过：%v", e.Name(), err)
			continue
		}
		var item DrawingTrashItem
		if err := json.Unmarshal(raw, &item); err != nil {
			log.Printf("绘图回收站重建：%s 解析失败，本次跳过：%v", e.Name(), err)
			continue
		}
		item.ID = id
		title, err := normalizeDrawingTitle(item.Title)
		if err != nil {
			log.Printf("绘图回收站重建：%s 标题非法，本次跳过", e.Name())
			continue
		}
		item.Title = title
		scene, err := os.ReadFile(s.drawingTrashFile(id))
		if err != nil {
			log.Printf("绘图回收站重建：绘图 %s 缺少场景文件，本次跳过：%v", id, err)
			continue
		}
		count, err := validateDrawingScene(scene)
		if err != nil {
			log.Printf("绘图回收站重建：绘图 %s 场景非法，本次跳过：%v", id, err)
			continue
		}
		item.ElementCount = count
		item.SizeBytes = int64(len(scene))
		if item.Version < 1 {
			item.Version = 1
		}
		if item.CreatedAt == "" {
			item.CreatedAt = s.now()
		}
		if item.UpdatedAt == "" {
			item.UpdatedAt = item.CreatedAt
		}
		if item.DeletedAt == "" {
			if info, statErr := e.Info(); statErr == nil {
				item.DeletedAt = info.ModTime().UTC().Format(time.RFC3339)
			} else {
				item.DeletedAt = s.now()
			}
		}
		_, thumbErr := os.Stat(s.drawingTrashThumbFile(id))
		item.HasThumbnail = thumbErr == nil
		seen[id] = true
		if _, err := s.db.Exec(`
			INSERT INTO drawings_trash (id, title, version, element_count, size_bytes, has_thumbnail, created_at, updated_at, deleted_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				title = excluded.title,
				version = excluded.version,
				element_count = excluded.element_count,
				size_bytes = excluded.size_bytes,
				has_thumbnail = excluded.has_thumbnail,
				created_at = excluded.created_at,
				updated_at = excluded.updated_at,
				deleted_at = excluded.deleted_at`,
			item.ID, item.Title, item.Version, item.ElementCount, item.SizeBytes, boolInt(item.HasThumbnail),
			item.CreatedAt, item.UpdatedAt, item.DeletedAt); err != nil {
			return err
		}
	}
	rows, err := s.db.Query(`SELECT id FROM drawings_trash`)
	if err != nil {
		return err
	}
	orphans := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return err
		}
		if !seen[id] {
			orphans = append(orphans, id)
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()
	for _, id := range orphans {
		if _, err := s.db.Exec(`DELETE FROM drawings_trash WHERE id = ?`, id); err != nil {
			return err
		}
	}
	return nil
}

// reindexDrawingVersions 按 drawings/.history/<id>/*.meta.json 重建历史版本索引。
func (s *Store) reindexDrawingVersions() error {
	root := s.drawingHistoryRoot()
	entries, err := os.ReadDir(root)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	seen := map[string]bool{}
	for _, dirEntry := range entries {
		if !dirEntry.IsDir() {
			continue
		}
		id := dirEntry.Name()
		if !ValidID(id) {
			continue
		}
		files, err := os.ReadDir(filepath.Join(root, id))
		if err != nil {
			log.Printf("绘图历史重建：读目录 %s 失败，本次跳过：%v", id, err)
			continue
		}
		for _, f := range files {
			if f.IsDir() || !strings.HasSuffix(f.Name(), ".meta.json") {
				continue
			}
			version, err := strconv.Atoi(strings.TrimSuffix(f.Name(), ".meta.json"))
			if err != nil || version < 1 {
				continue
			}
			raw, err := os.ReadFile(filepath.Join(root, id, f.Name()))
			if err != nil {
				log.Printf("绘图历史重建：读 %s/%s 失败，本次跳过：%v", id, f.Name(), err)
				continue
			}
			var m DrawingVersionMeta
			if err := json.Unmarshal(raw, &m); err != nil {
				log.Printf("绘图历史重建：%s/%s 解析失败，本次跳过：%v", id, f.Name(), err)
				continue
			}
			m.Version = version
			title, err := normalizeDrawingTitle(m.Title)
			if err != nil {
				log.Printf("绘图历史重建：%s v%d 标题非法，本次跳过", id, version)
				continue
			}
			m.Title = title
			scene, err := os.ReadFile(s.drawingVersionFile(id, version))
			if err != nil {
				log.Printf("绘图历史重建：%s v%d 缺少场景文件，本次跳过：%v", id, version, err)
				continue
			}
			count, err := validateDrawingScene(scene)
			if err != nil {
				log.Printf("绘图历史重建：%s v%d 场景非法，本次跳过：%v", id, version, err)
				continue
			}
			m.ElementCount = count
			m.SizeBytes = int64(len(scene))
			if m.SavedAt == "" {
				if info, statErr := f.Info(); statErr == nil {
					m.SavedAt = info.ModTime().UTC().Format(time.RFC3339)
				} else {
					m.SavedAt = s.now()
				}
			}
			seen[id+"\x00"+strconv.Itoa(version)] = true
			if _, err := s.db.Exec(`
				INSERT INTO drawing_versions (drawing_id, version, title, saved_at, size_bytes, element_count)
				VALUES (?, ?, ?, ?, ?, ?)
				ON CONFLICT(drawing_id, version) DO UPDATE SET
					title = excluded.title,
					saved_at = excluded.saved_at,
					size_bytes = excluded.size_bytes,
					element_count = excluded.element_count`,
				id, version, m.Title, m.SavedAt, m.SizeBytes, m.ElementCount); err != nil {
				return err
			}
		}
	}
	rows, err := s.db.Query(`SELECT drawing_id, version FROM drawing_versions`)
	if err != nil {
		return err
	}
	type versionKey struct {
		id      string
		version int
	}
	orphans := make([]versionKey, 0)
	for rows.Next() {
		var k versionKey
		if err := rows.Scan(&k.id, &k.version); err != nil {
			rows.Close()
			return err
		}
		if !seen[k.id+"\x00"+strconv.Itoa(k.version)] {
			orphans = append(orphans, k)
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()
	for _, k := range orphans {
		if _, err := s.db.Exec(`DELETE FROM drawing_versions WHERE drawing_id = ? AND version = ?`, k.id, k.version); err != nil {
			return err
		}
	}
	return nil
}

func detectDrawingThumbnailType(data []byte) string {
	contentType := http.DetectContentType(data)
	switch contentType {
	case "image/png", "image/jpeg", "image/webp":
		return contentType
	}
	if len(data) >= 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WEBP" {
		return "image/webp"
	}
	return ""
}

func (s *Store) SaveDrawingThumbnail(id string, data []byte) error {
	if _, err := s.getDrawingMeta(id); err != nil {
		return err
	}
	if detectDrawingThumbnailType(data) == "" {
		return ErrInvalidDrawingThumb
	}
	if err := writeFileAtomic(s.drawingThumbFile(id), data); err != nil {
		return err
	}
	_, err := s.db.Exec(`UPDATE drawings SET has_thumbnail = 1 WHERE id = ?`, id)
	return err
}

func (s *Store) GetDrawingThumbnail(id string) ([]byte, string, error) {
	m, err := s.getDrawingMeta(id)
	if err != nil {
		return nil, "", err
	}
	if !m.HasThumbnail {
		return nil, "", ErrNotFound
	}
	data, err := os.ReadFile(s.drawingThumbFile(id))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, "", ErrNotFound
	}
	if err != nil {
		return nil, "", err
	}
	contentType := detectDrawingThumbnailType(data)
	if contentType == "" {
		return nil, "", ErrInvalidDrawingThumb
	}
	return data, contentType, nil
}

func (s *Store) CountDrawings() int {
	var n int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM drawings`).Scan(&n)
	return n
}
