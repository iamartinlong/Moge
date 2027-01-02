package store

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

type Store struct {
	db       *sql.DB
	dataDir  string
	ftsReady bool
}

const schema = `
CREATE TABLE IF NOT EXISTS articles (
	id          TEXT PRIMARY KEY,
	title       TEXT NOT NULL DEFAULT '',
	summary     TEXT NOT NULL DEFAULT '',
	author      TEXT NOT NULL DEFAULT '',
	status      TEXT NOT NULL DEFAULT 'draft',
	group_name  TEXT NOT NULL DEFAULT '',
	preset_id   TEXT NOT NULL DEFAULT '',
	style_json  TEXT NOT NULL DEFAULT '{}',
	body        TEXT NOT NULL DEFAULT '',
	file        TEXT NOT NULL,
	word_count  INTEGER NOT NULL DEFAULT 0,
	created_at  TEXT NOT NULL,
	updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_articles_updated ON articles(updated_at DESC);
CREATE TABLE IF NOT EXISTS article_groups (
	id          TEXT PRIMARY KEY,
	name        TEXT NOT NULL UNIQUE,
	created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS presets (
	id          TEXT PRIMARY KEY,
	name        TEXT NOT NULL,
	css         TEXT NOT NULL DEFAULT '',
	style_json  TEXT NOT NULL DEFAULT '{}',
	built_in    INTEGER NOT NULL DEFAULT 0,
	created_at  TEXT NOT NULL,
	updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
	key         TEXT PRIMARY KEY,
	value_json  TEXT NOT NULL,
	updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS upload_groups (
	id          TEXT PRIMARY KEY,
	name        TEXT NOT NULL UNIQUE,
	created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS upload_meta (
	name         TEXT PRIMARY KEY,
	display_name TEXT NOT NULL DEFAULT '',
	group_id     TEXT NOT NULL DEFAULT '',
	keywords     TEXT NOT NULL DEFAULT '',
	created_at   TEXT NOT NULL,
	updated_at   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS drawings (
	id            TEXT PRIMARY KEY,
	title         TEXT NOT NULL DEFAULT '',
	version       INTEGER NOT NULL DEFAULT 1,
	element_count INTEGER NOT NULL DEFAULT 0,
	size_bytes    INTEGER NOT NULL DEFAULT 0,
	has_thumbnail INTEGER NOT NULL DEFAULT 0,
	created_at    TEXT NOT NULL,
	updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_drawings_updated ON drawings(updated_at DESC);
CREATE TABLE IF NOT EXISTS drawings_trash (
	id            TEXT PRIMARY KEY,
	title         TEXT NOT NULL DEFAULT '',
	version       INTEGER NOT NULL DEFAULT 1,
	element_count INTEGER NOT NULL DEFAULT 0,
	size_bytes    INTEGER NOT NULL DEFAULT 0,
	has_thumbnail INTEGER NOT NULL DEFAULT 0,
	created_at    TEXT NOT NULL,
	updated_at    TEXT NOT NULL,
	deleted_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_drawings_trash_deleted ON drawings_trash(deleted_at DESC);
CREATE TABLE IF NOT EXISTS drawing_versions (
	drawing_id    TEXT NOT NULL,
	version       INTEGER NOT NULL,
	title         TEXT NOT NULL DEFAULT '',
	saved_at      TEXT NOT NULL,
	size_bytes    INTEGER NOT NULL DEFAULT 0,
	element_count INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (drawing_id, version)
);
CREATE INDEX IF NOT EXISTS idx_drawing_versions_saved ON drawing_versions(drawing_id, saved_at DESC);
`

func Open(dataDir string) (*Store, error) {
	if err := os.MkdirAll(filepath.Join(dataDir, "articles"), 0o755); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Join(dataDir, "trash"), 0o755); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Join(dataDir, "uploads"), 0o755); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Join(dataDir, "drawings"), 0o755); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Join(dataDir, "drawings-trash"), 0o755); err != nil {
		return nil, err
	}
	dsn := "file:" + filepath.ToSlash(filepath.Join(dataDir, "index.db")) +
		"?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	// modernc sqlite 的写入串行化：单用户工具不需要连接池，避免 SQLITE_BUSY 抖动。
	db.SetMaxOpenConns(1)
	s := &Store{db: db, dataDir: dataDir}
	if _, err := db.Exec(schema); err != nil {
		db.Close()
		return nil, fmt.Errorf("初始化索引库失败: %w", err)
	}
	// CREATE TABLE IF NOT EXISTS 不会给已存在的旧库补列，加字段时必须单独 ALTER
	if _, err := db.Exec(`ALTER TABLE articles ADD COLUMN author TEXT NOT NULL DEFAULT ''`); err != nil &&
		!strings.Contains(err.Error(), "duplicate column name") {
		db.Close()
		return nil, fmt.Errorf("升级索引库失败: %w", err)
	}
	if _, err := db.Exec(`ALTER TABLE articles ADD COLUMN body TEXT NOT NULL DEFAULT ''`); err != nil &&
		!strings.Contains(err.Error(), "duplicate column name") {
		db.Close()
		return nil, fmt.Errorf("升级索引库失败: %w", err)
	}
	if _, err := db.Exec(`ALTER TABLE articles ADD COLUMN group_name TEXT NOT NULL DEFAULT ''`); err != nil &&
		!strings.Contains(err.Error(), "duplicate column name") {
		db.Close()
		return nil, fmt.Errorf("升级索引库失败: %w", err)
	}
	if _, err := db.Exec(`CREATE INDEX IF NOT EXISTS idx_articles_group ON articles(group_name)`); err != nil {
		db.Close()
		return nil, fmt.Errorf("升级索引库失败: %w", err)
	}
	if _, err := db.Exec(`ALTER TABLE upload_meta ADD COLUMN keywords TEXT NOT NULL DEFAULT ''`); err != nil &&
		!strings.Contains(err.Error(), "duplicate column name") {
		db.Close()
		return nil, fmt.Errorf("升级索引库失败: %w", err)
	}
	s.ftsReady = probeFTS(db)
	if s.ftsReady {
		if _, err := db.Exec(`CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5(id UNINDEXED, title, body, tokenize='trigram')`); err != nil {
			s.ftsReady = false
		}
	}
	if err := s.Reindex(); err != nil {
		db.Close()
		return nil, err
	}
	return s, nil
}

// trigram 分词器同时支持中文子串检索，unicode61 会把整段中文当成一个词。
func probeFTS(db *sql.DB) bool {
	if _, err := db.Exec(`CREATE VIRTUAL TABLE IF NOT EXISTS fts_probe USING fts5(x, tokenize='trigram')`); err != nil {
		return false
	}
	_, _ = db.Exec(`DROP TABLE fts_probe`)
	return true
}

func (s *Store) Close() error        { return s.db.Close() }
func (s *Store) DataDir() string     { return s.dataDir }
func (s *Store) ArticlesDir() string { return filepath.Join(s.dataDir, "articles") }
func (s *Store) TrashDir() string    { return filepath.Join(s.dataDir, "trash") }
func (s *Store) UploadDir() string   { return filepath.Join(s.dataDir, "uploads") }
func (s *Store) DrawingsDir() string { return filepath.Join(s.dataDir, "drawings") }
func (s *Store) DrawingsTrashDir() string {
	return filepath.Join(s.dataDir, "drawings-trash")
}
func (s *Store) FTSAvailable() bool { return s.ftsReady }
func (s *Store) now() string        { return time.Now().UTC().Format(time.RFC3339) }
