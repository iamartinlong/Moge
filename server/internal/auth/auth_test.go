package auth

import (
	"errors"
	"path/filepath"
	"testing"
)

func newAuth(t *testing.T) *Service {
	t.Helper()
	s, err := Open(filepath.Join(t.TempDir(), "data"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

func TestSetupLoginAndJWT(t *testing.T) {
	s := newAuth(t)
	if ok, _, err := s.Status(); err != nil || ok {
		t.Fatalf("新库应为未初始化，实际 ok=%v err=%v", ok, err)
	}
	if _, _, err := s.Login("admin", "password123"); !errors.Is(err, ErrInvalidCredentials) {
		t.Errorf("未初始化登录应失败，实际 %v", err)
	}
	if _, _, err := s.Setup("admin", "123"); !errors.Is(err, ErrWeakPassword) {
		t.Errorf("短密码应拒绝，实际 %v", err)
	}
	tok, _, err := s.Setup("admin", "password123")
	if err != nil {
		t.Fatalf("Setup: %v", err)
	}
	if ok, name, _ := s.Status(); !ok || name != "admin" {
		t.Errorf("初始化状态不对: ok=%v name=%q", ok, name)
	}
	if _, _, err := s.Setup("other", "password456"); !errors.Is(err, ErrAlreadyInitialized) {
		t.Errorf("重复初始化应拒绝，实际 %v", err)
	}
	u, err := s.VerifyJWT(tok)
	if err != nil || u.Username != "admin" {
		t.Fatalf("setup 返回的 JWT 应有效: %v %+v", err, u)
	}
	if _, _, err := s.Login("admin", "wrong-password"); !errors.Is(err, ErrInvalidCredentials) {
		t.Errorf("错误密码应拒绝，实际 %v", err)
	}
	loginTok, _, err := s.Login("admin", "password123")
	if err != nil {
		t.Fatalf("Login: %v", err)
	}
	if _, err := s.VerifyJWT(loginTok); err != nil {
		t.Fatalf("Login JWT 应有效: %v", err)
	}
	if _, err := s.VerifyJWT(loginTok + "x"); !errors.Is(err, ErrInvalidToken) {
		t.Errorf("篡改 JWT 应拒绝，实际 %v", err)
	}
}

func TestChangePasswordInvalidatesOldJWT(t *testing.T) {
	s := newAuth(t)
	tok, _, err := s.Setup("admin", "password123")
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.ChangePassword("wrong-id", "password123", "newpassword456"); !errors.Is(err, ErrInvalidCredentials) {
		t.Errorf("不存在的用户应失败，实际 %v", err)
	}
	u, err := s.VerifyJWT(tok)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.ChangePassword(u.ID, "wrong-current", "newpassword456"); !errors.Is(err, ErrInvalidCredentials) {
		t.Errorf("旧密码错误应拒绝，实际 %v", err)
	}
	newTok, _, err := s.ChangePassword(u.ID, "password123", "newpassword456")
	if err != nil {
		t.Fatalf("ChangePassword: %v", err)
	}
	if _, err := s.VerifyJWT(tok); !errors.Is(err, ErrInvalidToken) {
		t.Errorf("改密后旧 JWT 应失效，实际 %v", err)
	}
	if _, err := s.VerifyJWT(newTok); err != nil {
		t.Errorf("改密返回的新 JWT 应有效: %v", err)
	}
	if _, _, err := s.Login("admin", "newpassword456"); err != nil {
		t.Errorf("新密码应可登录: %v", err)
	}
}

func TestJWTSecretPersistsAcrossRestart(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "data")
	s1, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	tok, _, err := s1.Setup("admin", "password123")
	if err != nil {
		t.Fatal(err)
	}
	if err := s1.Close(); err != nil {
		t.Fatal(err)
	}
	s2, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer s2.Close()
	if _, err := s2.VerifyJWT(tok); err != nil {
		t.Errorf("重启后旧 JWT 应仍有效（密钥持久化）: %v", err)
	}
}

func TestAccessTokens(t *testing.T) {
	s := newAuth(t)
	if _, _, err := s.CreateAccessToken("", nil, nil, 0); !errors.Is(err, ErrInvalidTokenName) {
		t.Errorf("空名称应拒绝，实际 %v", err)
	}
	if _, _, err := s.CreateAccessToken("bad", []string{"admin:all"}, nil, 0); !errors.Is(err, ErrInvalidScope) {
		t.Errorf("未知 scope 应拒绝，实际 %v", err)
	}
	raw, tok, err := s.CreateAccessToken("Claude Code", nil, nil, 30)
	if err != nil {
		t.Fatalf("CreateAccessToken: %v", err)
	}
	if len(raw) < len(tokenPrefix)+20 || tok.Prefix == raw {
		t.Errorf("令牌/前缀形状不对: raw=%q prefix=%q", raw, tok.Prefix)
	}
	if !tok.HasScope(ScopeArticleWrite) {
		t.Errorf("默认应有 article:write 权限: %+v", tok.Scopes)
	}
	list, err := s.ListAccessTokens()
	if err != nil || len(list) != 1 || list[0].ID != tok.ID {
		t.Fatalf("ListAccessTokens: %v %+v", err, list)
	}
	got, err := s.VerifyAccessToken(raw)
	if err != nil || got.ID != tok.ID || !got.HasScope(ScopeArticleWrite) {
		t.Fatalf("VerifyAccessToken: %v %+v", err, got)
	}
	list, _ = s.ListAccessTokens()
	if list[0].LastUsedAt == "" {
		t.Errorf("验证后应记录 last_used_at")
	}
	if _, err := s.VerifyAccessToken(raw + "x"); !errors.Is(err, ErrInvalidToken) {
		t.Errorf("错误令牌应拒绝，实际 %v", err)
	}
	if err := s.DeleteAccessToken(tok.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.VerifyAccessToken(raw); !errors.Is(err, ErrInvalidToken) {
		t.Errorf("删除后令牌应立即失效，实际 %v", err)
	}
	if err := s.DeleteAccessToken("missing"); !errors.Is(err, ErrTokenNotFound) {
		t.Errorf("删除不存在令牌应报 ErrTokenNotFound，实际 %v", err)
	}
}

func TestAccessTokenExpiry(t *testing.T) {
	s := newAuth(t)
	raw, tok, err := s.CreateAccessToken("expired", []string{ScopeArticleWrite}, nil, 1)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(`UPDATE access_tokens SET expires_at = '2000-01-01T00:00:00Z' WHERE id = ?`, tok.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.VerifyAccessToken(raw); !errors.Is(err, ErrTokenExpired) {
		t.Errorf("过期令牌应拒绝，实际 %v", err)
	}
}
