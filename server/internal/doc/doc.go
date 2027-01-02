package doc

import (
	"fmt"
	"strings"

	"gopkg.in/yaml.v3"
)

const Sep = "---"

// Article 是文章的磁盘表示：YAML front matter + markdown 正文。
// 文件是真相源，SQLite 只是可重建的索引。
type Article struct {
	ID       string         `yaml:"id"`
	Title    string         `yaml:"title"`
	Summary  string         `yaml:"summary"`
	Author   string         `yaml:"author,omitempty"`
	Status   string         `yaml:"status"`
	Group    string         `yaml:"group,omitempty"`
	PresetID string         `yaml:"preset_id,omitempty"`
	Style    map[string]any `yaml:"style,omitempty"`
	Body     string         `yaml:"-"`
}

func (a Article) Encode() []byte {
	fm, err := yaml.Marshal(a)
	if err != nil {
		fm = []byte("")
	}
	var b strings.Builder
	b.WriteString(Sep + "\n")
	b.Write(fm)
	b.WriteString(Sep + "\n\n")
	b.WriteString(a.Body)
	return []byte(b.String())
}

// Decode 兼容没有 front matter 的纯 markdown 文件（手工放进数据目录的场景）。
func Decode(raw []byte) (Article, error) {
	var a Article
	text := string(raw)
	nl := "\n"
	if strings.Contains(text, "\r\n") {
		nl = "\r\n"
	}
	lines := strings.Split(text, nl)
	if len(lines) == 0 || strings.TrimSpace(lines[0]) != Sep {
		a.Body = text
		return a, nil
	}
	end := -1
	for i := 1; i < len(lines); i++ {
		if strings.TrimSpace(lines[i]) == Sep {
			end = i
			break
		}
	}
	if end == -1 {
		// 只是以 Markdown 水平线开头的纯正文，不当作损坏的 front matter
		a.Body = text
		return a, nil
	}
	if err := yaml.Unmarshal([]byte(strings.Join(lines[1:end], "\n")), &a); err != nil {
		return a, fmt.Errorf("front matter 解析失败: %w", err)
	}
	body := strings.Join(lines[end+1:], "\n")
	a.Body = strings.TrimPrefix(body, "\n")
	return a, nil
}
