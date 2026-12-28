package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
)

type Preset struct {
	ID        string         `json:"id"`
	Name      string         `json:"name"`
	CSS       string         `json:"css"`
	Style     map[string]any `json:"style"`
	BuiltIn   bool           `json:"built_in"`
	CreatedAt string         `json:"created_at"`
	UpdatedAt string         `json:"updated_at"`
}

func (s *Store) ListPresets() ([]Preset, error) {
	rows, err := s.db.Query(`SELECT id, name, css, style_json, built_in, created_at, updated_at FROM presets ORDER BY created_at ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]Preset, 0, 8)
	for rows.Next() {
		var (
			p     Preset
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

func (s *Store) GetPreset(id string) (Preset, error) {
	var (
		p     Preset
		style string
		bi    int
	)
	err := s.db.QueryRow(`SELECT id, name, css, style_json, built_in, created_at, updated_at FROM presets WHERE id = ?`, id).
		Scan(&p.ID, &p.Name, &p.CSS, &style, &bi, &p.CreatedAt, &p.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return p, ErrNotFound
	}
	if err != nil {
		return p, err
	}
	p.BuiltIn = bi == 1
	p.Style = map[string]any{}
	_ = json.Unmarshal([]byte(style), &p.Style)
	return p, nil
}

func (s *Store) SavePreset(p Preset) (Preset, error) {
	if p.ID == "" {
		p.ID = NewID()
	}
	if p.Name == "" {
		return p, fmt.Errorf("样式方案必须有名称")
	}
	if p.Style == nil {
		p.Style = map[string]any{}
	}
	now := s.now()
	var created string
	if err := s.db.QueryRow(`SELECT created_at, built_in FROM presets WHERE id = ?`, p.ID).Scan(&created, new(int)); err == nil {
		p.CreatedAt = created
	} else {
		p.CreatedAt = now
	}
	p.UpdatedAt = now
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

func (s *Store) DeletePreset(id string) error {
	p, err := s.GetPreset(id)
	if err != nil {
		return err
	}
	if p.BuiltIn {
		return fmt.Errorf("内置样式方案不可删除")
	}
	_, err = s.db.Exec(`DELETE FROM presets WHERE id = ?`, id)
	return err
}

func (s *Store) ListSettings() (map[string]json.RawMessage, error) {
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

func (s *Store) PutSettings(in map[string]json.RawMessage) (map[string]json.RawMessage, error) {
	now := s.now()
	for k, v := range in {
		if k == "" || len(k) > 64 {
			return nil, fmt.Errorf("设置项名称非法")
		}
		if _, err := s.db.Exec(`
			INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)
			ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
			k, string(v), now); err != nil {
			return nil, err
		}
	}
	return s.ListSettings()
}

func (s *Store) ReplaceSettings(in map[string]json.RawMessage) error {
	if _, err := s.db.Exec(`DELETE FROM settings`); err != nil {
		return err
	}
	now := s.now()
	for k, v := range in {
		if _, err := s.db.Exec(`INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)`, k, string(v), now); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) ReplacePresets(in []Preset) error {
	if _, err := s.db.Exec(`DELETE FROM presets`); err != nil {
		return err
	}
	for _, p := range in {
		p.BuiltIn = false
		if _, err := s.SavePreset(p); err != nil {
			return err
		}
	}
	return nil
}
