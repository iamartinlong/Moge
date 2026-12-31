package store

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/iamartinlong/Moge/server/internal/doc"
)

var (
	ErrNotFound      = errors.New("记录不存在")
	ErrInvalidStatus = errors.New("文章状态只能是 draft 或 published")
)

var idPattern = regexp.MustCompile(`^[0-9A-Za-z_-]{6,64}$`)

type Meta struct {
	ID        string         `json:"id"`
	Title     string         `json:"title"`
	Summary   string         `json:"summary"`
	Author    string         `json:"author"`
	Status    string         `json:"status"`
	Group     string         `json:"group"`
	PresetID  string         `json:"preset_id"`
	Style     map[string]any `json:"style"`
	WordCount int            `json:"word_count"`
	CreatedAt string         `json:"created_at"`
	UpdatedAt string         `json:"updated_at"`
}

type Detail struct {
	Meta
	Body string `json:"body"`
}

// NewID 生成时间前缀 + 随机后缀的 id：文件名安全、可按名字排序、无需额外依赖。
func NewID() string {
	buf := make([]byte, 4)
	if _, err := rand.Read(buf); err != nil {
		return fmt.Sprintf("%s-%09d", time.Now().UTC().Format("20060102150405"), time.Now().Nanosecond())
	}
	return time.Now().UTC().Format("20060102150405") + "-" + hex.EncodeToString(buf)
}

func ValidID(id string) bool { return idPattern.MatchString(id) }

func (s *Store) articleFile(id string) string {
	return filepath.Join(s.ArticlesDir(), id+".md")
}

// wordCount 是近似字数：正文里的非空白字符数（中文按字计）。
func wordCount(md string) int {
	n := 0
	for _, r := range md {
		if r == ' ' || r == '\t' || r == '\n' || r == '\r' {
			continue
		}
		n++
	}
	return n
}

const metaColumns = `articles.id, articles.title, articles.summary, articles.author, articles.status, articles.group_name, articles.preset_id, articles.style_json, articles.word_count, articles.created_at, articles.updated_at`

func (s *Store) scanMeta(rows *sql.Rows) (Meta, error) {
	var (
		m       Meta
		author  sql.NullString
		group   sql.NullString
		preset  sql.NullString
		style   string
		created sql.NullString
	)
	if err := rows.Scan(&m.ID, &m.Title, &m.Summary, &author, &m.Status, &group, &preset, &style, &m.WordCount, &created, &m.UpdatedAt); err != nil {
		return m, err
	}
	m.Author = author.String
	m.Group = group.String
	m.PresetID = preset.String
	m.CreatedAt = created.String
	m.Style = map[string]any{}
	if style != "" {
		_ = json.Unmarshal([]byte(style), &m.Style)
	}
	return m, nil
}

func (s *Store) List(query string, limit, offset int) ([]Meta, int, error) {
	return s.ListFiltered(query, "", "", limit, offset)
}

// ListFiltered 支持按状态（all/draft/published）与分组过滤（all/__ungrouped__/分组名），供文章库标签页分页使用。
func (s *Store) ListFiltered(query, status, group string, limit, offset int) ([]Meta, int, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if offset < 0 {
		offset = 0
	}
	var (
		conds   []string
		args    []any
		from    = "FROM articles"
		orderBy = "ORDER BY articles.updated_at DESC"
	)
	if status == "draft" || status == "published" {
		conds = append(conds, "articles.status = ?")
		args = append(args, status)
	}
	switch group {
	case "", "all":
	case "__ungrouped__":
		conds = append(conds, "articles.group_name = ''")
	default:
		conds = append(conds, "articles.group_name = ?")
		args = append(args, group)
	}
	switch {
	case query == "":
	case s.ftsReady && utf8.RuneCountInString(query) >= 3:
		from = "FROM articles JOIN articles_fts ON articles_fts.id = articles.id"
		conds = append(conds, "articles_fts MATCH ?")
		args = append(args, `"`+strings.ReplaceAll(query, `"`, `""`)+`"`)
		orderBy = "ORDER BY bm25(articles_fts)"
	default:
		escaped := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(query)
		conds = append(conds, `(articles.title LIKE ? ESCAPE '\' OR articles.summary LIKE ? ESCAPE '\' OR articles.id LIKE ? ESCAPE '\' OR articles.body LIKE ? ESCAPE '\')`)
		like := "%" + escaped + "%"
		args = append(args, like, like, like, like)
	}
	where := ""
	if len(conds) > 0 {
		where = "WHERE " + strings.Join(conds, " AND ")
	}

	var total int
	if err := s.db.QueryRow(`SELECT COUNT(*) `+from+` `+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.Query(`SELECT `+metaColumns+` `+from+` `+where+" "+orderBy+` LIMIT ? OFFSET ?`, append(append([]any{}, args...), limit, offset)...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	items := make([]Meta, 0, limit)
	for rows.Next() {
		m, err := s.scanMeta(rows)
		if err != nil {
			return nil, 0, err
		}
		items = append(items, m)
	}
	return items, total, rows.Err()
}

// Get 的元信息以文件里的 front matter 为准，索引只提供 created_at/updated_at
// （这两个值文件里没有，且只由服务端生成）。索引行缺失或落后于文件时都不能影响返回值，
// 否则「文件写成功、索引更新失败」的那次保存会在读取时把正文留下、标题退回旧值。
func (s *Store) Get(id string) (Detail, error) {
	if !ValidID(id) {
		return Detail{}, ErrNotFound
	}
	raw, err := os.ReadFile(s.articleFile(id))
	if errors.Is(err, fs.ErrNotExist) {
		return Detail{}, ErrNotFound
	}
	if err != nil {
		return Detail{}, err
	}
	a, err := doc.Decode(raw)
	if err != nil {
		return Detail{}, err
	}
	a.ID = id
	a = normalize(a)
	if a.Status == "" {
		a.Status = "draft"
	}
	if a.Style == nil {
		a.Style = map[string]any{}
	}

	times, err := s.metaOf(id)
	if err != nil {
		return Detail{}, err
	}
	if times.ID == "" {
		// 索引缺行：顺手补一次，让这篇文章重新出现在列表和检索里
		times, err = s.indexFromFile(id, a)
		if err != nil {
			return Detail{}, err
		}
	}
	m := Meta{
		ID:        id,
		Title:     a.Title,
		Summary:   a.Summary,
		Author:    a.Author,
		Status:    a.Status,
		Group:     a.Group,
		PresetID:  a.PresetID,
		Style:     a.Style,
		WordCount: wordCount(a.Body),
		CreatedAt: times.CreatedAt,
		UpdatedAt: times.UpdatedAt,
	}
	return Detail{Meta: m, Body: a.Body}, nil
}

func (s *Store) metaOf(id string) (Meta, error) {
	row := s.db.QueryRow(`SELECT `+metaColumns+` FROM articles WHERE id = ?`, id)
	var (
		m       Meta
		author  sql.NullString
		group   sql.NullString
		preset  sql.NullString
		style   string
		created sql.NullString
	)
	err := row.Scan(&m.ID, &m.Title, &m.Summary, &author, &m.Status, &group, &preset, &style, &m.WordCount, &created, &m.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return Meta{}, nil
	}
	if err != nil {
		return Meta{}, err
	}
	m.Author = author.String
	m.Group = group.String
	m.PresetID = preset.String
	m.CreatedAt = created.String
	m.Style = map[string]any{}
	_ = json.Unmarshal([]byte(style), &m.Style)
	return m, nil
}

// 微信公众号对元信息有硬限制：标题 64 字、摘要 120 字、作者 8 字。
// 超了就截断而不是报错——自动保存正在写这篇正文，报错等于丢内容。
const (
	maxTitle   = 64
	maxSummary = 120
	maxAuthor  = 8
	maxGroup   = 24
)

func clampText(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max])
}

func normalize(a doc.Article) doc.Article {
	a.Title = clampText(strings.TrimSpace(a.Title), maxTitle)
	if a.Title == "" {
		a.Title = "未命名文章"
	}
	a.Summary = clampText(a.Summary, maxSummary)
	a.Author = clampText(strings.TrimSpace(a.Author), maxAuthor)
	a.Group = clampText(strings.TrimSpace(a.Group), maxGroup)
	if a.Group == "all" || a.Group == "__ungrouped__" {
		a.Group = ""
	}
	return a
}

// normalizeDetail 把 Meta 的元信息收敛到微信能接受的长度
func normalizeDetail(m Meta) Meta {
	a := normalize(doc.Article{Title: m.Title, Summary: m.Summary, Author: m.Author, Group: m.Group})
	m.Title, m.Summary, m.Author, m.Group = a.Title, a.Summary, a.Author, a.Group
	return m
}

func (s *Store) indexFromFile(id string, a doc.Article) (Meta, error) {
	now := s.now()
	a = normalize(a)
	if a.Status == "" {
		a.Status = "draft"
	}
	styleJSON, err := json.Marshal(a.Style)
	if err != nil {
		return Meta{}, err
	}
	if a.Style == nil {
		styleJSON = []byte("{}")
	}
	if err := s.ensureArticleGroup(a.Group); err != nil {
		return Meta{}, err
	}
	_, err = s.db.Exec(`
		INSERT INTO articles (id, title, summary, author, status, group_name, preset_id, style_json, body, file, word_count, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(id) DO UPDATE SET
			title = excluded.title, summary = excluded.summary, author = excluded.author, status = excluded.status,
			group_name = excluded.group_name,
			preset_id = excluded.preset_id, style_json = excluded.style_json, body = excluded.body,
			file = excluded.file, word_count = excluded.word_count`,
		id, a.Title, a.Summary, a.Author, a.Status, a.Group, a.PresetID, string(styleJSON), a.Body, filepath.Base(s.articleFile(id)), wordCount(a.Body), now, now)
	if err != nil {
		return Meta{}, err
	}
	if err := s.indexText(id, a.Title, a.Body); err != nil {
		return Meta{}, err
	}
	return s.metaOf(id)
}

func (s *Store) Create(title, body string) (Detail, error) {
	return s.Save(Detail{
		Meta: Meta{ID: NewID(), Title: title, Status: "draft", Style: map[string]any{}},
		Body: body,
	})
}

// Save 先落文件再更新索引：文件是唯一真相源，索引坏了可以 Reindex 重建。
func (s *Store) Save(d Detail) (Detail, error) {
	if !ValidID(d.ID) {
		return Detail{}, fmt.Errorf("非法文章 id")
	}
	d.Meta = normalizeDetail(d.Meta)
	if d.Status == "" {
		d.Status = "draft"
	}
	if d.Status != "draft" && d.Status != "published" {
		return Detail{}, ErrInvalidStatus
	}
	if d.Style == nil {
		d.Style = map[string]any{}
	}
	var existing string
	err := s.db.QueryRow(`SELECT created_at FROM articles WHERE id = ?`, d.ID).Scan(&existing)
	if errors.Is(err, sql.ErrNoRows) {
		existing = s.now()
	} else if err != nil {
		return Detail{}, err
	}

	if err := s.ensureArticleGroup(d.Group); err != nil {
		return Detail{}, err
	}
	a := doc.Article{ID: d.ID, Title: d.Title, Summary: d.Summary, Author: d.Author, Status: d.Status, Group: d.Group, PresetID: d.PresetID, Style: d.Style, Body: d.Body}
	if err := writeFileAtomic(s.articleFile(d.ID), a.Encode()); err != nil {
		return Detail{}, err
	}
	d.WordCount = wordCount(d.Body)
	d.CreatedAt = existing
	d.UpdatedAt = s.now()

	styleJSON, err := json.Marshal(d.Style)
	if err != nil {
		return Detail{}, err
	}
	fileName := filepath.Base(s.articleFile(d.ID))
	if _, err := s.db.Exec(`
		INSERT INTO articles (id, title, summary, author, status, group_name, preset_id, style_json, body, file, word_count, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(id) DO UPDATE SET
			title = excluded.title,
			summary = excluded.summary,
			author = excluded.author,
			status = excluded.status,
			group_name = excluded.group_name,
			preset_id = excluded.preset_id,
			style_json = excluded.style_json,
			body = excluded.body,
			file = excluded.file,
			word_count = excluded.word_count,
			updated_at = excluded.updated_at`,
		d.ID, d.Title, d.Summary, d.Author, d.Status, d.Group, d.PresetID, string(styleJSON), d.Body, fileName, d.WordCount, d.CreatedAt, d.UpdatedAt); err != nil {
		return Detail{}, err
	}
	if err := s.indexText(d.ID, d.Title, d.Body); err != nil {
		return Detail{}, err
	}
	return d, nil
}

// WriteArticleFile 供导入流程原子落一篇 md：id 必须合法，包里的条目名因此无法穿越出文章目录。
func (s *Store) WriteArticleFile(id string, data []byte) error {
	if !ValidID(id) {
		return fmt.Errorf("非法文章 id")
	}
	return writeFileAtomic(s.articleFile(id), data)
}

func (s *Store) indexText(id, title, body string) error {
	if !s.ftsReady {
		return nil
	}
	if _, err := s.db.Exec(`DELETE FROM articles_fts WHERE id = ?`, id); err != nil {
		return err
	}
	_, err := s.db.Exec(`INSERT INTO articles_fts (id, title, body) VALUES (?, ?, ?)`, id, title, body)
	return err
}

func (s *Store) Delete(id string) error {
	if !ValidID(id) {
		return ErrNotFound
	}
	src := s.articleFile(id)
	if err := os.MkdirAll(s.TrashDir(), 0o755); err != nil {
		return err
	}
	dst := filepath.Join(s.TrashDir(), id+".md")
	if _, statErr := os.Stat(src); statErr == nil {
		// 删除改为移入回收站，误删后可从回收站恢复
		_ = os.Remove(dst)
		if err := os.Rename(src, dst); err != nil {
			return err
		}
	} else if !errors.Is(statErr, fs.ErrNotExist) {
		return statErr
	}
	if s.ftsReady {
		if _, err := s.db.Exec(`DELETE FROM articles_fts WHERE id = ?`, id); err != nil {
			return err
		}
	}
	_, err := s.db.Exec(`DELETE FROM articles WHERE id = ?`, id)
	return err
}

// Reindex 以 data/articles 下的文件为准重建索引：启动自愈，也是导入后的收尾动作。
func (s *Store) Reindex() error {
	entries, err := os.ReadDir(s.ArticlesDir())
	if err != nil {
		return err
	}
	seen := map[string]bool{}
	for _, e := range entries {
		if e.IsDir() || filepath.Ext(e.Name()) != ".md" {
			continue
		}
		id := strings.TrimSuffix(e.Name(), ".md")
		if !ValidID(id) {
			continue
		}
		seen[id] = true
		raw, err := os.ReadFile(filepath.Join(s.ArticlesDir(), e.Name()))
		if err != nil {
			log.Printf("索引重建：读 %s 失败，本次跳过：%v", e.Name(), err)
			continue
		}
		a, err := doc.Decode(raw)
		if err != nil {
			log.Printf("索引重建：%s 的 front matter 解析失败，本次跳过（文件未改动）：%v", e.Name(), err)
			continue
		}
		if a.ID == "" {
			a.ID = id
		}
		a = normalize(a)
		m, err := s.metaOf(id)
		if err != nil {
			return err
		}
		if m.ID == "" {
			if _, err := s.indexFromFile(id, a); err != nil {
				return err
			}
			continue
		}
		styleJSON, err := json.Marshal(a.Style)
		if err != nil {
			return err
		}
		if a.Style == nil {
			styleJSON = []byte("{}")
		}
		status := a.Status
		if status != "draft" && status != "published" {
			status = "draft"
		}
		if err := s.ensureArticleGroup(a.Group); err != nil {
			return err
		}
		// author/body/group_name 必须一起回写：这里漏过一列，导入还原后列表里的作者、分组或短词搜索就会停留在旧值上
		if _, err := s.db.Exec(`
			UPDATE articles SET title = ?, summary = ?, author = ?, status = ?, group_name = ?, preset_id = ?, style_json = ?, body = ?, word_count = ?, file = ?
			WHERE id = ?`,
			a.Title, a.Summary, a.Author, status, a.Group, a.PresetID, string(styleJSON), a.Body, wordCount(a.Body), e.Name(), id); err != nil {
			return err
		}
		if err := s.indexText(id, a.Title, a.Body); err != nil {
			return err
		}
	}
	rows, err := s.db.Query(`SELECT id FROM articles`)
	if err != nil {
		return err
	}
	orphans := []string{}
	for rows.Next() {
		var id string
		if rows.Scan(&id) == nil && !seen[id] {
			orphans = append(orphans, id)
		}
	}
	rows.Close()
	for _, id := range orphans {
		if !ValidID(id) {
			continue
		}
		if _, err := os.Stat(s.articleFile(id)); errors.Is(err, fs.ErrNotExist) {
			if _, err := s.db.Exec(`DELETE FROM articles WHERE id = ?`, id); err != nil {
				return err
			}
			if s.ftsReady {
				if _, err := s.db.Exec(`DELETE FROM articles_fts WHERE id = ?`, id); err != nil {
					return err
				}
			}
		}
	}
	if err := s.reindexDrawingsTrash(); err != nil {
		return err
	}
	if err := s.reindexDrawingVersions(); err != nil {
		return err
	}
	return nil
}

func (s *Store) Count() int {
	var n int
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM articles`).Scan(&n)
	return n
}

func writeFileAtomic(path string, data []byte) error {
	dir := filepath.Dir(path)
	// 数据目录可能在运行期间被移走（手工清理、杀毒软件），写之前补一次。
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	// 临时名必须唯一：固定名会让同一篇文章的两次并发保存互相踩写同一个 .tmp
	tmp, err := os.CreateTemp(dir, "."+filepath.Base(path)+".tmp-*")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	defer func() { _ = os.Remove(tmpName) }()
	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		return err
	}
	// 不 fsync 的话断电可以留下一个截断的空文件，重命名照样把旧正文盖掉
	if err := tmp.Sync(); err != nil {
		_ = tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmpName, path)
}
