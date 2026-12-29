// Package media 提供公众号图片素材库的共享业务逻辑。
// HTTP API 与 MCP 工具都通过本包读写图片，避免两套上传校验/元数据逻辑分叉。
package media

import (
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/iamartinlong/Moge/server/internal/store"
)

const MaxImageBytes = 10 << 20

var (
	ErrEmptyImage         = errors.New("图片文件为空")
	ErrImageTooLarge      = errors.New("图片不能超过 10MB")
	ErrUnsupportedImage   = errors.New("只支持 PNG / JPG / GIF / WEBP 图片")
	ErrGroupNotFound      = errors.New("所选分组不存在")
	ErrInvalidDisplayName = errors.New("图片名称需为 1-100 个字符")
	ErrInvalidKeywords    = errors.New("关键字最多 200 个字符")
)

var uploadNameRe = regexp.MustCompile(`^[0-9A-Za-z_-]{6,80}\.(png|jpg|jpeg|gif|webp)$`)

type Item struct {
	Name        string `json:"name"`
	URL         string `json:"url"`
	DisplayName string `json:"display_name"`
	GroupID     string `json:"group_id"`
	Keywords    string `json:"keywords"`
	Size        int64  `json:"size"`
	CreatedAt   string `json:"created_at"`
}

type Group struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	CreatedAt string `json:"created_at"`
	Count     int    `json:"count"`
}

type UploadInput struct {
	FileName    string
	DisplayName string
	GroupID     string
	Keywords    string
}

func UploadURL(accountID, name string) string {
	return "/uploads/" + accountID + "/" + name
}

func ValidName(name string) bool {
	return uploadNameRe.MatchString(name)
}

func CleanDisplayName(raw, fallback string) string {
	raw = strings.TrimSpace(filepath.Base(strings.ReplaceAll(raw, "\\", "/")))
	if raw == "" || raw == "." || raw == "/" {
		return fallback
	}
	runes := []rune(raw)
	if len(runes) > 100 {
		runes = runes[:100]
	}
	return string(runes)
}

func CleanKeywords(raw string) string {
	raw = strings.TrimSpace(raw)
	runes := []rune(raw)
	if len(runes) > 200 {
		runes = runes[:200]
	}
	return string(runes)
}

func ValidKeywords(raw string) (string, bool) {
	raw = strings.TrimSpace(raw)
	if utf8.RuneCountInString(raw) > 200 {
		return "", false
	}
	return raw, true
}

func ValidDisplayName(name string) (string, bool) {
	name = strings.TrimSpace(name)
	n := utf8.RuneCountInString(name)
	if n < 1 || n > 100 {
		return "", false
	}
	return name, true
}

// Collect 合并真实文件与 upload_meta（显示名、分组），保证以文件系统为准。
func Collect(st *store.Store, accountID string) ([]Item, error) {
	entries, err := os.ReadDir(st.UploadDir())
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	meta, err := st.UploadMetaMap()
	if err != nil {
		return nil, err
	}
	items := make([]Item, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || !uploadNameRe.MatchString(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		m := meta[entry.Name()]
		display := m.DisplayName
		if display == "" {
			display = entry.Name()
		}
		items = append(items, Item{
			Name:        entry.Name(),
			URL:         UploadURL(accountID, entry.Name()),
			DisplayName: display,
			GroupID:     m.GroupID,
			Keywords:    m.Keywords,
			Size:        info.Size(),
			CreatedAt:   info.ModTime().UTC().Format(time.RFC3339),
		})
	}
	sort.Slice(items, func(i, j int) bool { return items[i].CreatedAt > items[j].CreatedAt })
	return items, nil
}

// List 支持按关键词（名称/文件名/关键字，空格分隔需全部匹配）与分组过滤。
// groupID 为空表示全部；传 "ungrouped" 表示未分组。
func List(st *store.Store, accountID, query, groupID string) ([]Item, error) {
	items, err := Collect(st, accountID)
	if err != nil {
		return nil, err
	}
	groupID = strings.TrimSpace(groupID)
	words := strings.Fields(strings.ToLower(strings.TrimSpace(query)))
	out := make([]Item, 0, len(items))
	for _, it := range items {
		switch groupID {
		case "":
		case "ungrouped":
			if it.GroupID != "" {
				continue
			}
		default:
			if it.GroupID != groupID {
				continue
			}
		}
		if len(words) > 0 {
			haystack := strings.ToLower(it.DisplayName + "\n" + it.Keywords + "\n" + it.Name)
			matched := true
			for _, word := range words {
				if !strings.Contains(haystack, word) {
					matched = false
					break
				}
			}
			if !matched {
				continue
			}
		}
		out = append(out, it)
	}
	return out, nil
}

func CreateGroup(st *store.Store, name string) (Group, error) {
	g, err := st.CreateUploadGroup(name)
	if err != nil {
		return Group{}, err
	}
	return Group{
		ID:        g.ID,
		Name:      g.Name,
		CreatedAt: g.CreatedAt,
	}, nil
}

func ListGroups(st *store.Store) ([]Group, error) {
	raw, err := st.ListUploadGroups()
	if err != nil {
		return nil, err
	}
	meta, err := st.UploadMetaMap()
	if err != nil {
		return nil, err
	}
	counts := map[string]int{}
	for _, m := range meta {
		if m.GroupID != "" {
			counts[m.GroupID]++
		}
	}
	out := make([]Group, 0, len(raw))
	for _, g := range raw {
		out = append(out, Group{
			ID:        g.ID,
			Name:      g.Name,
			CreatedAt: g.CreatedAt,
			Count:     counts[g.ID],
		})
	}
	return out, nil
}

func Save(st *store.Store, accountID string, data []byte, in UploadInput) (Item, error) {
	if len(data) == 0 {
		return Item{}, ErrEmptyImage
	}
	if len(data) > MaxImageBytes {
		return Item{}, ErrImageTooLarge
	}
	ext := ""
	switch http.DetectContentType(data) {
	case "image/png":
		ext = ".png"
	case "image/jpeg":
		ext = ".jpg"
	case "image/gif":
		ext = ".gif"
	case "image/webp":
		ext = ".webp"
	default:
		return Item{}, ErrUnsupportedImage
	}
	groupID := strings.TrimSpace(in.GroupID)
	if groupID != "" {
		if _, err := st.GetUploadGroup(groupID); err != nil {
			if errors.Is(err, store.ErrUploadGroupNotFound) {
				return Item{}, ErrGroupNotFound
			}
			return Item{}, err
		}
	}
	dir := st.UploadDir()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return Item{}, err
	}
	name := store.NewID() + ext
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, data, 0o644); err != nil {
		return Item{}, err
	}
	rawName := strings.TrimSpace(in.DisplayName)
	if rawName == "" {
		rawName = in.FileName
	}
	displayName := CleanDisplayName(rawName, name)
	keywords := CleanKeywords(in.Keywords)
	if err := st.SetUploadMeta(store.UploadMeta{Name: name, DisplayName: displayName, GroupID: groupID, Keywords: keywords}); err != nil {
		_ = os.Remove(path)
		return Item{}, fmt.Errorf("保存图片元信息失败: %w", err)
	}
	return Item{
		Name:        name,
		URL:         UploadURL(accountID, name),
		DisplayName: displayName,
		GroupID:     groupID,
		Keywords:    keywords,
		Size:        int64(len(data)),
		CreatedAt:   time.Now().UTC().Format(time.RFC3339),
	}, nil
}
