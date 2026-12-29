// Package auth 提供本机单用户账号、JWT 会话与 MCP 访问令牌的持久化。
//
// 认证数据落在独立的 data/auth.db，而不是可重建的 index.db：
// index.db 会按 md 文件重建，账号、JWT 密钥和访问令牌绝不能被 Reindex 清掉，
// 文章备份包也不包含这些敏感数据。
package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	_ "modernc.org/sqlite"
)

const (
	ScopeArticleWrite = "article:write"
	ScopeArticleRead  = "article:read"
	ScopeImageWrite   = "image:write"
	ScopeImageRead    = "image:read"

	jwtIssuer     = "moge"
	jwtTTL        = 7 * 24 * time.Hour
	bcryptCost    = bcrypt.DefaultCost
	minPassword   = 8
	maxPassword   = 128
	tokenPrefix   = "mg_pat_"
	metaSecret    = "jwt_secret"
	metaTokenVer  = "token_version"
	expiredLayout = time.RFC3339
)

var (
	ErrAlreadyInitialized = errors.New("系统已经初始化过了")
	ErrNotInitialized     = errors.New("尚未设置管理员密码")
	ErrInvalidCredentials = errors.New("用户名或密码不正确")
	ErrInvalidToken       = errors.New("登录已失效，请重新登录")
	ErrTokenNotFound      = errors.New("访问令牌不存在")
	ErrTokenExpired       = errors.New("访问令牌已过期")
	ErrInsufficientScope  = errors.New("访问令牌缺少所需权限")
	ErrWeakPassword       = fmt.Errorf("密码至少需要 %d 位", minPassword)
	ErrInvalidUsername    = errors.New("用户名需为 1-32 个非空白字符")
	ErrInvalidTokenName   = errors.New("令牌名称需为 1-50 个字符")
	ErrInvalidScope       = errors.New("包含不支持的权限范围")
)

type Service struct {
	db       *sql.DB
	mu       sync.RWMutex
	secret   []byte
	lastUsed map[string]time.Time
}

type User struct {
	ID        string `json:"id"`
	Username  string `json:"username"`
	CreatedAt string `json:"created_at"`
}

type Token struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	Prefix     string   `json:"prefix"`
	Scopes     []string `json:"scopes"`
	AccountIDs []string `json:"account_ids"`
	CreatedAt  string   `json:"created_at"`
	LastUsedAt string   `json:"last_used_at,omitempty"`
	ExpiresAt  string   `json:"expires_at,omitempty"`
}

func (t Token) HasScope(scope string) bool {
	for _, s := range t.Scopes {
		if s == scope {
			return true
		}
	}
	return false
}

// AllowsAccount 判断令牌是否有权访问指定公众号；"*" 表示所有公众号。
func (t Token) AllowsAccount(accountID string) bool {
	if len(t.AccountIDs) == 0 {
		return false
	}
	for _, id := range t.AccountIDs {
		if id == "*" || id == accountID {
			return true
		}
	}
	return false
}

type claims struct {
	Username string `json:"username"`
	Version  int    `json:"ver"`
	jwt.RegisteredClaims
}

const schema = `
CREATE TABLE IF NOT EXISTS auth_meta (
	key   TEXT PRIMARY KEY,
	value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
	id            TEXT PRIMARY KEY,
	username      TEXT NOT NULL UNIQUE,
	password_hash TEXT NOT NULL,
	created_at    TEXT NOT NULL,
	updated_at    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS access_tokens (
	id               TEXT PRIMARY KEY,
	name             TEXT NOT NULL,
	token_hash       TEXT NOT NULL UNIQUE,
	token_prefix     TEXT NOT NULL,
	scopes_json      TEXT NOT NULL DEFAULT '[]',
	account_ids_json TEXT NOT NULL DEFAULT '["default"]',
	created_at       TEXT NOT NULL,
	last_used_at     TEXT NOT NULL DEFAULT '',
	expires_at       TEXT NOT NULL DEFAULT ''
);
`

func Open(dataDir string) (*Service, error) {
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return nil, err
	}
	dsn := "file:" + filepath.ToSlash(filepath.Join(dataDir, "auth.db")) +
		"?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	// 单用户小库：串行写入避免 SQLITE_BUSY，事务语义也更直观。
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(schema); err != nil {
		db.Close()
		return nil, fmt.Errorf("初始化认证库失败: %w", err)
	}
	// 老版本 access_tokens 没有公众号授权列：存量令牌默认归属 default 公众号
	if _, err := db.Exec(`ALTER TABLE access_tokens ADD COLUMN account_ids_json TEXT NOT NULL DEFAULT '["default"]'`); err != nil &&
		!strings.Contains(err.Error(), "duplicate column name") {
		db.Close()
		return nil, fmt.Errorf("升级认证库失败: %w", err)
	}
	s := &Service{db: db, lastUsed: map[string]time.Time{}}
	if raw, err := s.getMeta(metaSecret); err == nil && raw != "" {
		if sec, decErr := base64.RawStdEncoding.DecodeString(raw); decErr == nil {
			s.secret = sec
		}
	}
	return s, nil
}

func (s *Service) Close() error { return s.db.Close() }

func nowUTC() string { return time.Now().UTC().Format(time.RFC3339) }

func newID() string {
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(buf)
}

func validPassword(password string) bool {
	n := utf8.RuneCountInString(password)
	return n >= minPassword && n <= maxPassword
}

func normalizeUsername(username string) (string, error) {
	u := strings.TrimSpace(username)
	if u == "" {
		u = "admin"
	}
	if utf8.RuneCountInString(u) > 32 || strings.ContainsAny(u, " \t\r\n") {
		return "", ErrInvalidUsername
	}
	return u, nil
}

func (s *Service) getMeta(key string) (string, error) {
	var v string
	err := s.db.QueryRow(`SELECT value FROM auth_meta WHERE key = ?`, key).Scan(&v)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return v, err
}

func (s *Service) setSecret(secret []byte) error {
	encoded := base64.RawStdEncoding.EncodeToString(secret)
	if _, err := s.db.Exec(`INSERT INTO auth_meta(key, value) VALUES(?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value`, metaSecret, encoded); err != nil {
		return err
	}
	s.mu.Lock()
	s.secret = secret
	s.mu.Unlock()
	return nil
}

func (s *Service) tokenVersion() (int, error) {
	raw, err := s.getMeta(metaTokenVer)
	if err != nil {
		return 0, err
	}
	if raw == "" {
		return 1, nil
	}
	var v int
	if _, err := fmt.Sscanf(raw, "%d", &v); err != nil || v < 1 {
		return 1, nil
	}
	return v, nil
}

// Status 返回是否已完成首次初始化，以及管理员用户名。
func (s *Service) Status() (initialized bool, username string, err error) {
	err = s.db.QueryRow(`SELECT username FROM users ORDER BY created_at ASC LIMIT 1`).Scan(&username)
	if errors.Is(err, sql.ErrNoRows) {
		return false, "", nil
	}
	if err != nil {
		return false, "", err
	}
	return true, username, nil
}

// Setup 只在首次启动（还没有用户）时可用：创建管理员、生成 JWT 密钥并直接登录。
func (s *Service) Setup(username, password string) (token string, expires time.Time, err error) {
	// 先判断是否已初始化，避免已初始化后仍被反复触发昂贵的 bcrypt 计算
	var existing int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM users`).Scan(&existing); err != nil {
		return "", time.Time{}, err
	}
	if existing > 0 {
		return "", time.Time{}, ErrAlreadyInitialized
	}
	u, err := normalizeUsername(username)
	if err != nil {
		return "", time.Time{}, err
	}
	if !validPassword(password) {
		return "", time.Time{}, ErrWeakPassword
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcryptCost)
	if err != nil {
		return "", time.Time{}, err
	}
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		return "", time.Time{}, err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return "", time.Time{}, err
	}
	defer tx.Rollback()

	var count int
	if err := tx.QueryRow(`SELECT COUNT(*) FROM users`).Scan(&count); err != nil {
		return "", time.Time{}, err
	}
	if count > 0 {
		return "", time.Time{}, ErrAlreadyInitialized
	}
	now := nowUTC()
	userID := newID()
	if _, err := tx.Exec(`INSERT INTO users(id, username, password_hash, created_at, updated_at)
		VALUES(?, ?, ?, ?, ?)`, userID, u, string(hash), now, now); err != nil {
		return "", time.Time{}, err
	}
	if _, err := tx.Exec(`INSERT INTO auth_meta(key, value) VALUES(?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
		metaSecret, base64.RawStdEncoding.EncodeToString(secret)); err != nil {
		return "", time.Time{}, err
	}
	if _, err := tx.Exec(`INSERT INTO auth_meta(key, value) VALUES(?, '1')
		ON CONFLICT(key) DO UPDATE SET value = '1'`, metaTokenVer); err != nil {
		return "", time.Time{}, err
	}
	if err := tx.Commit(); err != nil {
		return "", time.Time{}, err
	}
	s.mu.Lock()
	s.secret = secret
	s.mu.Unlock()
	token, expires, err = s.issueJWT(userID, u, 1)
	return token, expires, err
}

// dummyPasswordHash 让「用户不存在」与「密码错误」走同量级 bcrypt 比较，降低用户名枚举时间差。
var dummyPasswordHash, _ = bcrypt.GenerateFromPassword([]byte("moge-dummy-password-only"), bcryptCost)

func (s *Service) Login(username, password string) (token string, expires time.Time, err error) {
	u := strings.TrimSpace(username)
	var (
		id, hash string
	)
	err = s.db.QueryRow(`SELECT id, password_hash FROM users WHERE username = ?`, u).Scan(&id, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		_ = bcrypt.CompareHashAndPassword(dummyPasswordHash, []byte(password))
		return "", time.Time{}, ErrInvalidCredentials
	}
	if err != nil {
		return "", time.Time{}, err
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) != nil {
		return "", time.Time{}, ErrInvalidCredentials
	}
	ver, err := s.tokenVersion()
	if err != nil {
		return "", time.Time{}, err
	}
	token, expires, err = s.issueJWT(id, u, ver)
	return token, expires, err
}

func (s *Service) issueJWT(userID, username string, version int) (string, time.Time, error) {
	s.mu.RLock()
	secret := append([]byte(nil), s.secret...)
	s.mu.RUnlock()
	if len(secret) == 0 {
		return "", time.Time{}, ErrNotInitialized
	}
	now := time.Now().UTC()
	expires := now.Add(jwtTTL)
	c := claims{
		Username: username,
		Version:  version,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			Issuer:    jwtIssuer,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(expires),
		},
	}
	signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, c).SignedString(secret)
	if err != nil {
		return "", time.Time{}, err
	}
	return signed, expires, nil
}

// VerifyJWT 校验签名、有效期与 token_version，并回查用户是否存在。
func (s *Service) VerifyJWT(tokenString string) (*User, error) {
	if strings.TrimSpace(tokenString) == "" {
		return nil, ErrInvalidToken
	}
	s.mu.RLock()
	secret := append([]byte(nil), s.secret...)
	s.mu.RUnlock()
	if len(secret) == 0 {
		return nil, ErrInvalidToken
	}
	var c claims
	parsed, err := jwt.ParseWithClaims(tokenString, &c, func(t *jwt.Token) (any, error) {
		if t.Method.Alg() != jwt.SigningMethodHS256.Alg() {
			return nil, ErrInvalidToken
		}
		return secret, nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithIssuer(jwtIssuer))
	if err != nil || !parsed.Valid {
		return nil, ErrInvalidToken
	}
	ver, err := s.tokenVersion()
	if err != nil || c.Version != ver {
		return nil, ErrInvalidToken
	}
	var u User
	if err := s.db.QueryRow(`SELECT id, username, created_at FROM users WHERE id = ?`, c.Subject).
		Scan(&u.ID, &u.Username, &u.CreatedAt); err != nil {
		return nil, ErrInvalidToken
	}
	return &u, nil
}

// ChangePassword 校验旧密码并更新，同时递增 token_version 让所有旧 JWT 失效。
func (s *Service) ChangePassword(userID, current, next string) (string, time.Time, error) {
	if !validPassword(next) {
		return "", time.Time{}, ErrWeakPassword
	}
	var hash string
	if err := s.db.QueryRow(`SELECT password_hash FROM users WHERE id = ?`, userID).Scan(&hash); err != nil {
		return "", time.Time{}, ErrInvalidCredentials
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(current)) != nil {
		return "", time.Time{}, ErrInvalidCredentials
	}
	newHash, err := bcrypt.GenerateFromPassword([]byte(next), bcryptCost)
	if err != nil {
		return "", time.Time{}, err
	}
	ver, err := s.tokenVersion()
	if err != nil {
		return "", time.Time{}, err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return "", time.Time{}, err
	}
	defer tx.Rollback()
	newVer := ver + 1
	if _, err := tx.Exec(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`, string(newHash), nowUTC(), userID); err != nil {
		return "", time.Time{}, err
	}
	if _, err := tx.Exec(`INSERT INTO auth_meta(key, value) VALUES(?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value`, metaTokenVer, fmt.Sprintf("%d", newVer)); err != nil {
		return "", time.Time{}, err
	}
	if err := tx.Commit(); err != nil {
		return "", time.Time{}, err
	}
	var username string
	if err := s.db.QueryRow(`SELECT username FROM users WHERE id = ?`, userID).Scan(&username); err != nil {
		return "", time.Time{}, err
	}
	return s.issueJWT(userID, username, newVer)
}

func normalizeScopes(scopes []string) ([]string, error) {
	if len(scopes) == 0 {
		return []string{ScopeArticleWrite}, nil
	}
	seen := map[string]bool{}
	out := make([]string, 0, len(scopes))
	for _, sc := range scopes {
		sc = strings.TrimSpace(sc)
		switch sc {
		case ScopeArticleWrite, ScopeArticleRead, ScopeImageWrite, ScopeImageRead:
		default:
			return nil, ErrInvalidScope
		}
		if !seen[sc] {
			seen[sc] = true
			out = append(out, sc)
		}
	}
	return out, nil
}

func tokenHash(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

var accountIDRe = regexp.MustCompile(`^[0-9A-Za-z_-]{1,80}$`)

// normalizeAccountIDs 归一化令牌授权的公众号范围：只有显式包含 "*" 才授权全部公众号；
// 未指定时按最小权限默认授权 default 公众号。
func normalizeAccountIDs(ids []string) ([]string, error) {
	if len(ids) == 0 {
		return []string{"default"}, nil
	}
	seen := map[string]bool{}
	out := make([]string, 0, len(ids))
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id == "*" {
			return []string{"*"}, nil
		}
		if id == "" {
			continue
		}
		if !accountIDRe.MatchString(id) {
			return nil, errors.New("包含非法的公众号 ID")
		}
		if !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	if len(out) == 0 {
		return []string{"default"}, nil
	}
	return out, nil
}

func (s *Service) CreateAccessToken(name string, scopes []string, accountIDs []string, expiresInDays int) (string, Token, error) {
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > 50 {
		return "", Token{}, ErrInvalidTokenName
	}
	if expiresInDays < 0 || expiresInDays > 3650 {
		return "", Token{}, errors.New("有效期必须在 0-3650 天之间")
	}
	normalized, err := normalizeScopes(scopes)
	if err != nil {
		return "", Token{}, err
	}
	normalizedAccounts, err := normalizeAccountIDs(accountIDs)
	if err != nil {
		return "", Token{}, err
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", Token{}, err
	}
	raw := tokenPrefix + base64.RawURLEncoding.EncodeToString(buf)
	now := time.Now().UTC()
	expires := ""
	if expiresInDays > 0 {
		expires = now.Add(time.Duration(expiresInDays) * 24 * time.Hour).Format(time.RFC3339)
	}
	scopesJSON, _ := json.Marshal(normalized)
	accountsJSON, _ := json.Marshal(normalizedAccounts)
	t := Token{
		ID:         newID(),
		Name:       name,
		Prefix:     raw[:len(tokenPrefix)+6],
		Scopes:     normalized,
		AccountIDs: normalizedAccounts,
		CreatedAt:  now.Format(time.RFC3339),
		ExpiresAt:  expires,
	}
	if _, err := s.db.Exec(`INSERT INTO access_tokens(id, name, token_hash, token_prefix, scopes_json, account_ids_json, created_at, expires_at)
		VALUES(?, ?, ?, ?, ?, ?, ?, ?)`, t.ID, t.Name, tokenHash(raw), t.Prefix, string(scopesJSON), string(accountsJSON), t.CreatedAt, t.ExpiresAt); err != nil {
		return "", Token{}, err
	}
	return raw, t, nil
}

func parseAccountIDs(raw string) []string {
	var ids []string
	if err := json.Unmarshal([]byte(raw), &ids); err != nil || len(ids) == 0 {
		return []string{"default"}
	}
	return ids
}

func (s *Service) ListAccessTokens() ([]Token, error) {
	rows, err := s.db.Query(`SELECT id, name, token_prefix, scopes_json, account_ids_json, created_at, last_used_at, expires_at
		FROM access_tokens ORDER BY created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]Token, 0)
	for rows.Next() {
		var t Token
		var scopesJSON, accountsJSON string
		if err := rows.Scan(&t.ID, &t.Name, &t.Prefix, &scopesJSON, &accountsJSON, &t.CreatedAt, &t.LastUsedAt, &t.ExpiresAt); err != nil {
			return nil, err
		}
		_ = json.Unmarshal([]byte(scopesJSON), &t.Scopes)
		t.AccountIDs = parseAccountIDs(accountsJSON)
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *Service) DeleteAccessToken(id string) error {
	res, err := s.db.Exec(`DELETE FROM access_tokens WHERE id = ?`, id)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return ErrTokenNotFound
	}
	return nil
}

func (s *Service) VerifyAccessToken(raw string) (Token, error) {
	raw = strings.TrimSpace(raw)
	if !strings.HasPrefix(raw, tokenPrefix) {
		return Token{}, ErrInvalidToken
	}
	var t Token
	var scopesJSON, accountsJSON string
	err := s.db.QueryRow(`SELECT id, name, token_prefix, scopes_json, account_ids_json, created_at, last_used_at, expires_at
		FROM access_tokens WHERE token_hash = ?`, tokenHash(raw)).
		Scan(&t.ID, &t.Name, &t.Prefix, &scopesJSON, &accountsJSON, &t.CreatedAt, &t.LastUsedAt, &t.ExpiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return Token{}, ErrInvalidToken
	}
	if err != nil {
		return Token{}, err
	}
	_ = json.Unmarshal([]byte(scopesJSON), &t.Scopes)
	t.AccountIDs = parseAccountIDs(accountsJSON)
	if t.ExpiresAt != "" {
		if exp, perr := time.Parse(time.RFC3339, t.ExpiresAt); perr == nil && time.Now().UTC().After(exp) {
			return Token{}, ErrTokenExpired
		}
	}
	now := time.Now()
	s.mu.Lock()
	if s.lastUsed == nil {
		s.lastUsed = map[string]time.Time{}
	}
	shouldUpdate := false
	if last, ok := s.lastUsed[t.ID]; !ok || now.Sub(last) >= time.Minute {
		s.lastUsed[t.ID] = now
		shouldUpdate = true
	}
	s.mu.Unlock()
	if shouldUpdate {
		_, _ = s.db.Exec(`UPDATE access_tokens SET last_used_at = ? WHERE id = ?`, now.UTC().Format(time.RFC3339), t.ID)
	}
	return t, nil
}

// RemoveAccountFromTokens 在公众号被归档后，把该公众号从令牌授权列表移除；
// 只授权了该公众号的令牌会被吊销。
func (s *Service) RemoveAccountFromTokens(accountID string) error {
	rows, err := s.db.Query(`SELECT id, account_ids_json FROM access_tokens`)
	if err != nil {
		return err
	}
	type row struct{ id, raw string }
	var all []row
	for rows.Next() {
		var item row
		if err := rows.Scan(&item.id, &item.raw); err != nil {
			rows.Close()
			return err
		}
		all = append(all, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	for _, item := range all {
		ids := parseAccountIDs(item.raw)
		changed := false
		out := make([]string, 0, len(ids))
		allAccounts := false
		for _, id := range ids {
			if id == "*" {
				allAccounts = true
				break
			}
			if id == accountID {
				changed = true
				continue
			}
			out = append(out, id)
		}
		if allAccounts || !changed {
			continue
		}
		if len(out) == 0 {
			if _, err := s.db.Exec(`DELETE FROM access_tokens WHERE id = ?`, item.id); err != nil {
				return err
			}
			continue
		}
		encoded, _ := json.Marshal(out)
		if _, err := s.db.Exec(`UPDATE access_tokens SET account_ids_json = ? WHERE id = ?`, string(encoded), item.id); err != nil {
			return err
		}
	}
	return nil
}
