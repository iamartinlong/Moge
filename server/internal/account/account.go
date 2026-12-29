// Package account 管理公众号工作区与全局样式方案/设置。
//
// 持久化分两层：
//   - data/app.db：公众号注册表、全局样式方案、全局设置（独立于文章索引，不会因重建索引丢失）
//   - data/accounts/<id>/：每个公众号独立的文章、回收站、图片与索引库
package account

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	_ "modernc.org/sqlite"

	"github.com/iamartinlong/Moge/server/internal/store"
)

var (
	ErrAccountNotFound     = errors.New("公众号不存在")
	ErrAccountNameExists   = errors.New("公众号名称已存在")
	ErrLastAccount         = errors.New("至少需要保留一个公众号")
	ErrInvalidAccount      = errors.New("公众号名称需为 1-32 个字符")
	ErrInvalidPresetName   = errors.New("样式方案名称需为 1-100 个字符")
	ErrBuiltInPresetDelete = errors.New("内置样式方案不可删除")
)

type Account struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Description  string `json:"description"`
	Color        string `json:"color"`
	Avatar       string `json:"avatar"`
	CreatedAt    string `json:"created_at"`
	UpdatedAt    string `json:"updated_at"`
	ArticleCount int    `json:"article_count"`
}

type AccountInput struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Color       string `json:"color"`
	Avatar      string `json:"avatar"`
}

const defaultAccountID = "default"
const defaultColor = "#0f766e"

const schema = `
CREATE TABLE IF NOT EXISTS accounts (
	id          TEXT PRIMARY KEY,
	name        TEXT NOT NULL UNIQUE,
	description TEXT NOT NULL DEFAULT '',
	color       TEXT NOT NULL DEFAULT '#0f766e',
	avatar      TEXT NOT NULL DEFAULT '',
	created_at  TEXT NOT NULL,
	updated_at  TEXT NOT NULL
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
`

type Service struct {
	db        *sql.DB
	dataDir   string
	mu        sync.Mutex
	stores    map[string]*store.Store
	openLocks sync.Map // accountID -> *sync.Mutex，避免打开慢 Store 时阻塞其它账号
}

func now() string { return time.Now().UTC().Format(time.RFC3339) }

func Open(dataDir string) (*Service, error) {
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Join(dataDir, "accounts"), 0o755); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Join(dataDir, "avatars"), 0o755); err != nil {
		return nil, err
	}
	dsn := "file:" + filepath.ToSlash(filepath.Join(dataDir, "app.db")) +
		"?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(schema); err != nil {
		db.Close()
		return nil, fmt.Errorf("初始化应用库失败: %w", err)
	}
	s := &Service{db: db, dataDir: dataDir, stores: map[string]*store.Store{}}
	var count int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM accounts`).Scan(&count); err != nil {
		db.Close()
		return nil, err
	}
	if count == 0 {
		if err := s.bootstrapDefault(); err != nil {
			db.Close()
			return nil, err
		}
	}
	return s, nil
}

func (s *Service) Close() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id, st := range s.stores {
		_ = st.Close()
		delete(s.stores, id)
	}
	if s.db != nil {
		if err := s.db.Close(); err != nil {
			return err
		}
		s.db = nil
	}
	return nil
}

func (s *Service) DataDir() string { return s.dataDir }
func (s *Service) AvatarDir() string {
	return filepath.Join(s.dataDir, "avatars")
}

func pathExists(p string) bool {
	_, err := os.Stat(p)
	return err == nil
}

// bootstrapDefault 首次启动时创建默认公众号，并把旧版单库结构迁移进 default 公众号。
// 迁移完成前不写入 accounts 行：任一步失败后下次启动仍会重试，不会出现“账号表已建但数据未迁入”的半成品状态。
func (s *Service) bootstrapDefault() error {
	legacy := pathExists(filepath.Join(s.dataDir, "articles")) ||
		pathExists(filepath.Join(s.dataDir, "trash")) ||
		pathExists(filepath.Join(s.dataDir, "uploads")) ||
		pathExists(filepath.Join(s.dataDir, "index.db"))
	accountDir := filepath.Join(s.dataDir, "accounts", defaultAccountID)
	if legacy {
		if err := s.migrateLegacyPresetsSettings(filepath.Join(s.dataDir, "index.db")); err != nil {
			return fmt.Errorf("迁移旧版样式方案/设置失败: %w", err)
		}
		if err := os.MkdirAll(accountDir, 0o755); err != nil {
			return err
		}
		for _, name := range []string{"articles", "trash", "uploads", "index.db", "index.db-wal", "index.db-shm"} {
			src := filepath.Join(s.dataDir, name)
			if !pathExists(src) {
				continue
			}
			dst := filepath.Join(accountDir, name)
			if err := os.Rename(src, dst); err != nil {
				return fmt.Errorf("迁移旧数据 %s 失败: %w", name, err)
			}
		}
	}
	if err := os.MkdirAll(accountDir, 0o755); err != nil {
		return err
	}
	t := now()
	if _, err := s.db.Exec(`INSERT INTO accounts(id, name, description, color, avatar, created_at, updated_at)
		VALUES(?, ?, '', ?, '', ?, ?)`, defaultAccountID, "我的公众号", defaultColor, t, t); err != nil {
		return err
	}
	return nil
}

func (s *Service) migrateLegacyPresetsSettings(oldIndex string) error {
	if !pathExists(oldIndex) {
		return nil
	}
	old, err := sql.Open("sqlite", "file:"+filepath.ToSlash(oldIndex)+"?_pragma=busy_timeout(5000)")
	if err != nil {
		return fmt.Errorf("打开旧索引库失败: %w", err)
	}
	defer old.Close()
	type presetRow struct {
		id, name, css, style string
		builtIn              int
		created, updated     string
	}
	type settingRow struct{ key, value, updated string }
	var presets []presetRow
	var settings []settingRow
	if rows, err := old.Query(`SELECT id, name, css, style_json, built_in, created_at, updated_at FROM presets`); err == nil {
		for rows.Next() {
			var r presetRow
			if scanErr := rows.Scan(&r.id, &r.name, &r.css, &r.style, &r.builtIn, &r.created, &r.updated); scanErr != nil {
				rows.Close()
				return fmt.Errorf("读取旧样式方案失败: %w", scanErr)
			}
			presets = append(presets, r)
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			return fmt.Errorf("读取旧样式方案失败: %w", err)
		}
		rows.Close()
	} else if !strings.Contains(err.Error(), "no such table") {
		return fmt.Errorf("读取旧样式方案失败: %w", err)
	}
	if rows, err := old.Query(`SELECT key, value_json, updated_at FROM settings`); err == nil {
		for rows.Next() {
			var r settingRow
			if scanErr := rows.Scan(&r.key, &r.value, &r.updated); scanErr != nil {
				rows.Close()
				return fmt.Errorf("读取旧设置失败: %w", scanErr)
			}
			settings = append(settings, r)
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			return fmt.Errorf("读取旧设置失败: %w", err)
		}
		rows.Close()
	} else if !strings.Contains(err.Error(), "no such table") {
		return fmt.Errorf("读取旧设置失败: %w", err)
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, r := range presets {
		if _, err := tx.Exec(`INSERT OR IGNORE INTO presets(id, name, css, style_json, built_in, created_at, updated_at)
			VALUES(?, ?, ?, ?, ?, ?, ?)`, r.id, r.name, r.css, r.style, r.builtIn, r.created, r.updated); err != nil {
			return fmt.Errorf("迁移旧样式方案失败: %w", err)
		}
	}
	for _, r := range settings {
		if _, err := tx.Exec(`INSERT OR IGNORE INTO settings(key, value_json, updated_at) VALUES(?, ?, ?)`,
			r.key, r.value, r.updated); err != nil {
			return fmt.Errorf("迁移旧设置失败: %w", err)
		}
	}
	return tx.Commit()
}

func validateAccountInput(in AccountInput) (AccountInput, error) {
	in.Name = strings.TrimSpace(in.Name)
	n := utf8.RuneCountInString(in.Name)
	if n < 1 || n > 32 {
		return in, ErrInvalidAccount
	}
	in.Description = strings.TrimSpace(in.Description)
	if utf8.RuneCountInString(in.Description) > 200 {
		in.Description = string([]rune(in.Description)[:200])
	}
	in.Color = strings.TrimSpace(in.Color)
	if in.Color == "" {
		in.Color = defaultColor
	}
	in.Avatar = strings.TrimSpace(in.Avatar)
	if len(in.Avatar) > 500 {
		in.Avatar = ""
	}
	return in, nil
}

func (s *Service) DefaultAccountID() (string, error) {
	var id string
	err := s.db.QueryRow(`SELECT id FROM accounts WHERE id = ?`, defaultAccountID).Scan(&id)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return "", err
	}
	err = s.db.QueryRow(`SELECT id FROM accounts ORDER BY created_at ASC LIMIT 1`).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrAccountNotFound
	}
	return id, err
}

func (s *Service) ListAccounts() ([]Account, error) {
	rows, err := s.db.Query(`SELECT id, name, description, color, avatar, created_at, updated_at
		FROM accounts ORDER BY created_at ASC, id ASC`)
	if err != nil {
		return nil, err
	}
	items := make([]Account, 0)
	for rows.Next() {
		var a Account
		if err := rows.Scan(&a.ID, &a.Name, &a.Description, &a.Color, &a.Avatar, &a.CreatedAt, &a.UpdatedAt); err != nil {
			rows.Close()
			return nil, err
		}
		items = append(items, a)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range items {
		items[i].ArticleCount = countArticleFiles(filepath.Join(s.dataDir, "accounts", items[i].ID))
	}
	return items, nil
}

// countArticleFiles 直接以文章文件为准统计数量，避免 ListAccounts/GetAccount 为计数而打开并重建所有公众号索引。
func countArticleFiles(accountDir string) int {
	entries, err := os.ReadDir(filepath.Join(accountDir, "articles"))
	if err != nil {
		return 0
	}
	n := 0
	for _, entry := range entries {
		if entry.IsDir() || filepath.Ext(entry.Name()) != ".md" {
			continue
		}
		if store.ValidID(strings.TrimSuffix(entry.Name(), ".md")) {
			n++
		}
	}
	return n
}

func (s *Service) GetAccount(id string) (Account, error) {
	id = strings.TrimSpace(id)
	var a Account
	err := s.db.QueryRow(`SELECT id, name, description, color, avatar, created_at, updated_at FROM accounts WHERE id = ?`, id).
		Scan(&a.ID, &a.Name, &a.Description, &a.Color, &a.Avatar, &a.CreatedAt, &a.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return a, ErrAccountNotFound
	}
	if err != nil {
		return a, err
	}
	a.ArticleCount = countArticleFiles(filepath.Join(s.dataDir, "accounts", a.ID))
	return a, nil
}

func (s *Service) CreateAccount(in AccountInput) (Account, error) {
	validated, err := validateAccountInput(in)
	if err != nil {
		return Account{}, err
	}
	var dup int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM accounts WHERE name = ?`, validated.Name).Scan(&dup); err != nil {
		return Account{}, err
	}
	if dup > 0 {
		return Account{}, ErrAccountNameExists
	}
	id := store.NewID()
	t := now()
	if _, err := s.db.Exec(`INSERT INTO accounts(id, name, description, color, avatar, created_at, updated_at)
		VALUES(?, ?, ?, ?, ?, ?, ?)`, id, validated.Name, validated.Description, validated.Color, validated.Avatar, t, t); err != nil {
		return Account{}, err
	}
	if st, err := s.StoreFor(id); err != nil {
		return Account{}, err
	} else {
		_ = st // StoreFor 创建了该公众号的数据目录
	}
	return s.GetAccount(id)
}

func (s *Service) UpdateAccount(id string, in AccountInput) (Account, error) {
	if _, err := s.GetAccount(id); err != nil {
		return Account{}, err
	}
	validated, err := validateAccountInput(in)
	if err != nil {
		return Account{}, err
	}
	var dup int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM accounts WHERE name = ? AND id != ?`, validated.Name, id).Scan(&dup); err != nil {
		return Account{}, err
	}
	if dup > 0 {
		return Account{}, ErrAccountNameExists
	}
	if _, err := s.db.Exec(`UPDATE accounts SET name = ?, description = ?, color = ?, avatar = ?, updated_at = ? WHERE id = ?`,
		validated.Name, validated.Description, validated.Color, validated.Avatar, now(), id); err != nil {
		return Account{}, err
	}
	return s.GetAccount(id)
}

// DeleteAccount 采用归档策略：先关闭该公众号的索引连接，再把目录移动到 archived-accounts/<id>-<时间>/。
func (s *Service) DeleteAccount(id string) error {
	var count int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM accounts`).Scan(&count); err != nil {
		return err
	}
	if count <= 1 {
		return ErrLastAccount
	}
	acc, err := s.GetAccount(id)
	if err != nil {
		return err
	}
	s.mu.Lock()
	if st, ok := s.stores[id]; ok {
		_ = st.Close()
		delete(s.stores, id)
	}
	s.mu.Unlock()
	archivedRoot := filepath.Join(s.dataDir, "archived-accounts")
	if err := os.MkdirAll(archivedRoot, 0o755); err != nil {
		return err
	}
	target := filepath.Join(archivedRoot, fmt.Sprintf("%s-%s", id, time.Now().UTC().Format("20060102150405")))
	accountDir := filepath.Join(s.dataDir, "accounts", id)
	moved := false
	if pathExists(accountDir) {
		if err := os.Rename(accountDir, target); err != nil {
			return err
		}
		moved = true
	} else if err := os.MkdirAll(target, 0o755); err != nil {
		return err
	}
	if raw, err := json.MarshalIndent(acc, "", "  "); err == nil {
		_ = os.WriteFile(filepath.Join(target, "account.json"), raw, 0o644)
	}
	if _, err = s.db.Exec(`DELETE FROM accounts WHERE id = ?`, id); err != nil {
		// 归档成功但删除记录失败时尽量回滚目录，避免出现“列表里还在但数据已移走”
		if moved {
			_ = os.Rename(target, accountDir)
		}
		return err
	}
	s.openLocks.Delete(id)
	return nil
}

func (s *Service) StoreFor(id string) (*store.Store, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		var err error
		id, err = s.DefaultAccountID()
		if err != nil {
			return nil, err
		}
	}
	var exists int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM accounts WHERE id = ?`, id).Scan(&exists); err != nil {
		return nil, err
	}
	if exists == 0 {
		return nil, ErrAccountNotFound
	}
	s.mu.Lock()
	if st, ok := s.stores[id]; ok {
		s.mu.Unlock()
		return st, nil
	}
	s.mu.Unlock()
	lockIface, _ := s.openLocks.LoadOrStore(id, &sync.Mutex{})
	openLock := lockIface.(*sync.Mutex)
	openLock.Lock()
	defer openLock.Unlock()
	s.mu.Lock()
	if st, ok := s.stores[id]; ok {
		s.mu.Unlock()
		return st, nil
	}
	s.mu.Unlock()
	st, err := store.Open(filepath.Join(s.dataDir, "accounts", id))
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	s.stores[id] = st
	s.mu.Unlock()
	return st, nil
}

func (s *Service) TotalArticles() int {
	items, err := s.ListAccounts()
	if err != nil {
		return 0
	}
	total := 0
	for _, a := range items {
		total += a.ArticleCount
	}
	return total
}

// ---- 全局样式方案 ----

func (s *Service) ListPresets() ([]store.Preset, error) {
	rows, err := s.db.Query(`SELECT id, name, css, style_json, built_in, created_at, updated_at FROM presets ORDER BY created_at ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]store.Preset, 0, 8)
	for rows.Next() {
		var (
			p     store.Preset
			style string
			bi    int
		)
		if err := rows.Scan(&p.ID, &p.Name, &p.CSS, &style, &bi, &p.CreatedAt, &p.UpdatedAt); err != nil {
			return nil, err
		}
		p.BuiltIn = bi == 1
		p.Style = map[string]any{}
		_ = json.Unmarshal([]byte(style), &p.Style)
		out = append(out, p)
	}
	return out, rows.Err()
}

func (s *Service) GetPreset(id string) (store.Preset, error) {
	var (
		p     store.Preset
		style string
		bi    int
	)
	err := s.db.QueryRow(`SELECT id, name, css, style_json, built_in, created_at, updated_at FROM presets WHERE id = ?`, id).
		Scan(&p.ID, &p.Name, &p.CSS, &style, &bi, &p.CreatedAt, &p.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return p, store.ErrNotFound
	}
	if err != nil {
		return p, err
	}
	p.BuiltIn = bi == 1
	p.Style = map[string]any{}
	_ = json.Unmarshal([]byte(style), &p.Style)
	return p, nil
}

func (s *Service) SavePreset(p store.Preset) (store.Preset, error) {
	if p.ID == "" {
		p.ID = store.NewID()
	}
	p.Name = strings.TrimSpace(p.Name)
	if n := utf8.RuneCountInString(p.Name); n < 1 || n > 100 {
		return p, ErrInvalidPresetName
	}
	if p.Style == nil {
		p.Style = map[string]any{}
	}
	nowStr := now()
	var created string
	if err := s.db.QueryRow(`SELECT created_at FROM presets WHERE id = ?`, p.ID).Scan(&created); err == nil {
		p.CreatedAt = created
	} else {
		p.CreatedAt = nowStr
	}
	p.UpdatedAt = nowStr
	styleJSON, _ := json.Marshal(p.Style)
	bi := 0
	if p.BuiltIn {
		bi = 1
	}
	_, err := s.db.Exec(`
		INSERT INTO presets (id, name, css, style_json, built_in, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(id) DO UPDATE SET name = excluded.name, css = excluded.css, style_json = excluded.style_json, updated_at = excluded.updated_at`,
		p.ID, p.Name, p.CSS, string(styleJSON), bi, p.CreatedAt, p.UpdatedAt)
	return p, err
}

func (s *Service) DeletePreset(id string) error {
	p, err := s.GetPreset(id)
	if err != nil {
		return err
	}
	if p.BuiltIn {
		return ErrBuiltInPresetDelete
	}
	_, err = s.db.Exec(`DELETE FROM presets WHERE id = ?`, id)
	return err
}

// ---- 全局设置 ----

func (s *Service) ListSettings() (map[string]json.RawMessage, error) {
	rows, err := s.db.Query(`SELECT key, value_json FROM settings`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]json.RawMessage{}
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return nil, err
		}
		out[k] = json.RawMessage(v)
	}
	return out, rows.Err()
}

func (s *Service) PutSettings(in map[string]json.RawMessage) (map[string]json.RawMessage, error) {
	nowStr := now()
	for k, v := range in {
		if k == "" || len(k) > 64 {
			return nil, fmt.Errorf("设置项名称非法")
		}
		if _, err := s.db.Exec(`
			INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)
			ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
			k, string(v), nowStr); err != nil {
			return nil, err
		}
	}
	return s.ListSettings()
}

func (s *Service) ReplaceSettings(in map[string]json.RawMessage) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM settings`); err != nil {
		return err
	}
	nowStr := now()
	for k, v := range in {
		if _, err := tx.Exec(`INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)`, k, string(v), nowStr); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Service) ReplacePresets(in []store.Preset) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM presets`); err != nil {
		return err
	}
	nowStr := now()
	for _, p := range in {
		if p.ID == "" {
			p.ID = store.NewID()
		}
		p.Name = strings.TrimSpace(p.Name)
		if utf8.RuneCountInString(p.Name) < 1 || utf8.RuneCountInString(p.Name) > 100 {
			return ErrInvalidPresetName
		}
		if p.Style == nil {
			p.Style = map[string]any{}
		}
		styleJSON, err := json.Marshal(p.Style)
		if err != nil {
			return err
		}
		created := p.CreatedAt
		if created == "" {
			created = nowStr
		}
		updated := p.UpdatedAt
		if updated == "" {
			updated = nowStr
		}
		if _, err := tx.Exec(`
			INSERT INTO presets (id, name, css, style_json, built_in, created_at, updated_at)
			VALUES (?, ?, ?, ?, 0, ?, ?)`,
			p.ID, p.Name, p.CSS, string(styleJSON), created, updated); err != nil {
			return err
		}
	}
	return tx.Commit()
}
