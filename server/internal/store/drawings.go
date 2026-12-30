package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"
)

const (
	defaultDrawingTitle = "未命名绘图"
	maxDrawingTitleLen  = 100
)

var (
	ErrDrawingConflict       = errors.New("绘图已在其他窗口更新，请重新加载后再保存")
	ErrInvalidDrawing        = errors.New("绘图场景不是合法的 Excalidraw JSON")
	ErrInvalidDrawingTitle   = errors.New("绘图标题不能超过 100 个字符")
	ErrInvalidDrawingVersion = errors.New("缺少有效的绘图版本号")
	ErrInvalidDrawingThumb   = errors.New("缩略图必须是 PNG、WebP 或 JPEG 图片")
	defaultDrawingScene      = []byte(`{"type":"excalidraw","version":2,"source":"moge","elements":[],"appState":{},"files":{}}`)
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

const drawingColumns = `id, title, version, element_count, size_bytes, has_thumbnail, created_at, updated_at`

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
		hasThumbnail int
	)
	err = tx.QueryRow(`SELECT title, version, created_at, has_thumbnail FROM drawings WHERE id = ?`, id).
		Scan(&currentTitle, &version, &createdAt, &hasThumbnail)
	if errors.Is(err, sql.ErrNoRows) {
		return Drawing{}, ErrNotFound
	}
	if err != nil {
		return Drawing{}, err
	}
	if version != baseVersion {
		return Drawing{}, ErrDrawingConflict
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

func (s *Store) DeleteDrawing(id string) error {
	if _, err := s.getDrawingMeta(id); err != nil {
		return err
	}
	for _, path := range []string{s.drawingFile(id), s.drawingThumbFile(id)} {
		if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return err
		}
	}
	_, err := s.db.Exec(`DELETE FROM drawings WHERE id = ?`, id)
	return err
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
