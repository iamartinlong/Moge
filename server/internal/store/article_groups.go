package store

import (
	"database/sql"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"github.com/iamartinlong/Moge/server/internal/doc"
)

var (
	ErrArticleGroupExists   = errors.New("文章分组名称已存在")
	ErrArticleGroupNotFound = errors.New("文章分组不存在")
	ErrInvalidArticleGroup  = errors.New("分组名称需为 1-24 个字符，且不能使用保留名称 all / __ungrouped__")
)

type ArticleGroup struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	CreatedAt string `json:"created_at"`
	Count     int    `json:"count"`
}

func validArticleGroupName(name string) (string, error) {
	name = strings.TrimSpace(name)
	n := utf8.RuneCountInString(name)
	if n < 1 || n > maxGroup || name == "all" || name == "__ungrouped__" {
		return "", ErrInvalidArticleGroup
	}
	return name, nil
}

func (s *Store) ensureArticleGroup(name string) error {
	name = strings.TrimSpace(name)
	if name == "" {
		return nil
	}
	_, err := s.db.Exec(
		`INSERT OR IGNORE INTO article_groups(id, name, created_at) VALUES(?, ?, ?)`,
		NewID(), name, s.now(),
	)
	return err
}

func (s *Store) ListArticleGroups() ([]ArticleGroup, error) {
	rows, err := s.db.Query(`
		SELECT g.id, g.name, g.created_at,
			(SELECT COUNT(*) FROM articles a WHERE a.group_name = g.name)
		FROM article_groups g
		ORDER BY g.created_at ASC, g.id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ArticleGroup, 0)
	for rows.Next() {
		var g ArticleGroup
		if err := rows.Scan(&g.ID, &g.Name, &g.CreatedAt, &g.Count); err != nil {
			return nil, err
		}
		out = append(out, g)
	}
	return out, rows.Err()
}

func (s *Store) GetArticleGroup(id string) (ArticleGroup, error) {
	var g ArticleGroup
	err := s.db.QueryRow(`
		SELECT g.id, g.name, g.created_at,
			(SELECT COUNT(*) FROM articles a WHERE a.group_name = g.name)
		FROM article_groups g WHERE g.id = ?`, id).
		Scan(&g.ID, &g.Name, &g.CreatedAt, &g.Count)
	if errors.Is(err, sql.ErrNoRows) {
		return g, ErrArticleGroupNotFound
	}
	return g, err
}

func (s *Store) articleGroupNameTaken(name, exceptID string) (bool, error) {
	var count int
	var err error
	if exceptID == "" {
		err = s.db.QueryRow(`SELECT COUNT(*) FROM article_groups WHERE name = ?`, name).Scan(&count)
	} else {
		err = s.db.QueryRow(`SELECT COUNT(*) FROM article_groups WHERE name = ? AND id != ?`, name, exceptID).Scan(&count)
	}
	return count > 0, err
}

func (s *Store) CreateArticleGroup(name string) (ArticleGroup, error) {
	name, err := validArticleGroupName(name)
	if err != nil {
		return ArticleGroup{}, err
	}
	taken, err := s.articleGroupNameTaken(name, "")
	if err != nil {
		return ArticleGroup{}, err
	}
	if taken {
		return ArticleGroup{}, ErrArticleGroupExists
	}
	g := ArticleGroup{ID: NewID(), Name: name, CreatedAt: s.now()}
	if _, err := s.db.Exec(`INSERT INTO article_groups(id, name, created_at) VALUES(?, ?, ?)`, g.ID, g.Name, g.CreatedAt); err != nil {
		return ArticleGroup{}, err
	}
	return g, nil
}

func (s *Store) articleIDsInGroup(name string) ([]string, error) {
	rows, err := s.db.Query(`SELECT id FROM articles WHERE group_name = ?`, name)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	ids := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func (s *Store) rewriteTrashGroup(oldName, newName string) error {
	entries, err := os.ReadDir(s.TrashDir())
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, entry := range entries {
		if entry.IsDir() || filepath.Ext(entry.Name()) != ".md" {
			continue
		}
		path := filepath.Join(s.TrashDir(), entry.Name())
		raw, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		a, err := doc.Decode(raw)
		if err != nil || a.Group != oldName {
			continue
		}
		a.Group = newName
		if err := writeFileAtomic(path, a.Encode()); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) rewriteArticleGroup(id, group string) error {
	path := s.articleFile(id)
	raw, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	a, err := doc.Decode(raw)
	if err != nil {
		return err
	}
	a.ID = id
	a = normalize(a)
	a.Group = group
	return writeFileAtomic(path, a.Encode())
}

// RenameArticleGroup 重命名分组，并同步更新组内文章 front matter 与索引。
func (s *Store) RenameArticleGroup(id, name string) (ArticleGroup, error) {
	name, err := validArticleGroupName(name)
	if err != nil {
		return ArticleGroup{}, err
	}
	g, err := s.GetArticleGroup(id)
	if err != nil {
		return ArticleGroup{}, err
	}
	if g.Name == name {
		return g, nil
	}
	taken, err := s.articleGroupNameTaken(name, id)
	if err != nil {
		return ArticleGroup{}, err
	}
	if taken {
		return ArticleGroup{}, ErrArticleGroupExists
	}
	ids, err := s.articleIDsInGroup(g.Name)
	if err != nil {
		return ArticleGroup{}, err
	}
	for _, articleID := range ids {
		if err := s.rewriteArticleGroup(articleID, name); err != nil {
			return ArticleGroup{}, err
		}
	}
	if err := s.rewriteTrashGroup(g.Name, name); err != nil {
		return ArticleGroup{}, err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return ArticleGroup{}, err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`UPDATE article_groups SET name = ? WHERE id = ?`, name, id); err != nil {
		return ArticleGroup{}, err
	}
	if _, err := tx.Exec(`UPDATE articles SET group_name = ? WHERE group_name = ?`, name, g.Name); err != nil {
		return ArticleGroup{}, err
	}
	if err := tx.Commit(); err != nil {
		return ArticleGroup{}, err
	}
	return s.GetArticleGroup(id)
}

// DeleteArticleGroup 删除分组，组内文章回到未分组（不删除文章）。
func (s *Store) DeleteArticleGroup(id string) error {
	g, err := s.GetArticleGroup(id)
	if err != nil {
		return err
	}
	ids, err := s.articleIDsInGroup(g.Name)
	if err != nil {
		return err
	}
	for _, articleID := range ids {
		if err := s.rewriteArticleGroup(articleID, ""); err != nil {
			return err
		}
	}
	if err := s.rewriteTrashGroup(g.Name, ""); err != nil {
		return err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`UPDATE articles SET group_name = '' WHERE group_name = ?`, g.Name); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM article_groups WHERE id = ?`, id); err != nil {
		return err
	}
	return tx.Commit()
}

// SetArticleGroup 调整单篇文章的分组；分组为空表示未分组，非空时必须是已存在的分组。
func (s *Store) SetArticleGroup(id, group string) (Detail, error) {
	if !ValidID(id) {
		return Detail{}, ErrNotFound
	}
	group = strings.TrimSpace(group)
	if group != "" {
		normalized, err := validArticleGroupName(group)
		if err != nil {
			return Detail{}, err
		}
		group = normalized
		var count int
		if err := s.db.QueryRow(`SELECT COUNT(*) FROM article_groups WHERE name = ?`, group).Scan(&count); err != nil {
			return Detail{}, err
		}
		if count == 0 {
			return Detail{}, ErrArticleGroupNotFound
		}
	}
	path := s.articleFile(id)
	raw, err := os.ReadFile(path)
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
	a.Group = group
	if err := writeFileAtomic(path, a.Encode()); err != nil {
		return Detail{}, err
	}
	if _, err := s.db.Exec(`UPDATE articles SET group_name = ? WHERE id = ?`, group, id); err != nil {
		return Detail{}, err
	}
	return s.Get(id)
}
