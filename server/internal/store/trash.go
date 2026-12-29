package store

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/iamartinlong/Moge/server/internal/doc"
)

var ErrArticleExists = errors.New("同名文章已存在，请先处理文章库中的同名文章")

type TrashItem struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Summary   string `json:"summary"`
	Author    string `json:"author"`
	Status    string `json:"status"`
	WordCount int    `json:"word_count"`
	DeletedAt string `json:"deleted_at"`
}

// ListTrash 列出回收站中的文章，按删除时间倒序。
func (s *Store) ListTrash() ([]TrashItem, error) {
	entries, err := os.ReadDir(s.TrashDir())
	if errors.Is(err, fs.ErrNotExist) {
		return []TrashItem{}, nil
	}
	if err != nil {
		return nil, err
	}
	items := make([]TrashItem, 0)
	for _, entry := range entries {
		if entry.IsDir() || filepath.Ext(entry.Name()) != ".md" {
			continue
		}
		id := strings.TrimSuffix(entry.Name(), ".md")
		if !ValidID(id) {
			continue
		}
		raw, err := os.ReadFile(filepath.Join(s.TrashDir(), entry.Name()))
		if err != nil {
			continue
		}
		a, err := doc.Decode(raw)
		if err != nil {
			continue
		}
		a = normalize(a)
		status := a.Status
		if status == "" {
			status = "draft"
		}
		deletedAt := s.now()
		if info, statErr := entry.Info(); statErr == nil {
			deletedAt = info.ModTime().UTC().Format(time.RFC3339)
		}
		items = append(items, TrashItem{
			ID:        id,
			Title:     a.Title,
			Summary:   a.Summary,
			Author:    a.Author,
			Status:    status,
			WordCount: wordCount(a.Body),
			DeletedAt: deletedAt,
		})
	}
	sort.Slice(items, func(i, j int) bool { return items[i].DeletedAt > items[j].DeletedAt })
	return items, nil
}

// RestoreTrash 把回收站里的文章移回文章库并重建索引。
func (s *Store) RestoreTrash(id string) (Detail, error) {
	if !ValidID(id) {
		return Detail{}, ErrNotFound
	}
	src := filepath.Join(s.TrashDir(), id+".md")
	raw, err := os.ReadFile(src)
	if errors.Is(err, fs.ErrNotExist) {
		return Detail{}, ErrNotFound
	}
	if err != nil {
		return Detail{}, err
	}
	dst := s.articleFile(id)
	if _, statErr := os.Stat(dst); statErr == nil {
		return Detail{}, ErrArticleExists
	} else if !errors.Is(statErr, fs.ErrNotExist) {
		return Detail{}, statErr
	}
	if err := os.MkdirAll(s.ArticlesDir(), 0o755); err != nil {
		return Detail{}, err
	}
	if err := os.Rename(src, dst); err != nil {
		return Detail{}, err
	}
	a, err := doc.Decode(raw)
	if err != nil {
		_ = os.Rename(dst, src)
		return Detail{}, fmt.Errorf("回收站里的文章无法解析: %w", err)
	}
	a.ID = id
	if _, err := s.indexFromFile(id, a); err != nil {
		return Detail{}, err
	}
	return s.Get(id)
}

// PurgeTrash 从回收站彻底删除一篇文章。
func (s *Store) PurgeTrash(id string) error {
	if !ValidID(id) {
		return ErrNotFound
	}
	err := os.Remove(filepath.Join(s.TrashDir(), id+".md"))
	if errors.Is(err, fs.ErrNotExist) {
		return ErrNotFound
	}
	return err
}
