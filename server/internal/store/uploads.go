package store

import (
	"database/sql"
	"errors"
	"strings"
	"unicode/utf8"
)

var (
	ErrUploadGroupExists   = errors.New("分组名称已存在")
	ErrUploadGroupNotFound = errors.New("分组不存在")
	ErrInvalidUploadGroup  = errors.New("分组名称需为 1-24 个字符")
)

type UploadGroup struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	CreatedAt string `json:"created_at"`
	Count     int    `json:"count"`
}

type UploadMeta struct {
	Name        string
	DisplayName string
	GroupID     string
	Keywords    string
}

func validGroupName(name string) (string, error) {
	name = strings.TrimSpace(name)
	n := utf8.RuneCountInString(name)
	if n < 1 || n > 24 {
		return "", ErrInvalidUploadGroup
	}
	return name, nil
}

func (s *Store) ListUploadGroups() ([]UploadGroup, error) {
	rows, err := s.db.Query(`SELECT id, name, created_at FROM upload_groups ORDER BY created_at ASC, id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]UploadGroup, 0)
	for rows.Next() {
		var g UploadGroup
		if err := rows.Scan(&g.ID, &g.Name, &g.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, g)
	}
	return out, rows.Err()
}

func (s *Store) GetUploadGroup(id string) (UploadGroup, error) {
	var g UploadGroup
	err := s.db.QueryRow(`SELECT id, name, created_at FROM upload_groups WHERE id = ?`, id).
		Scan(&g.ID, &g.Name, &g.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return g, ErrUploadGroupNotFound
	}
	return g, err
}

func (s *Store) groupNameTaken(name, exceptID string) (bool, error) {
	var count int
	var err error
	if exceptID == "" {
		err = s.db.QueryRow(`SELECT COUNT(*) FROM upload_groups WHERE name = ?`, name).Scan(&count)
	} else {
		err = s.db.QueryRow(`SELECT COUNT(*) FROM upload_groups WHERE name = ? AND id != ?`, name, exceptID).Scan(&count)
	}
	return count > 0, err
}

func (s *Store) CreateUploadGroup(name string) (UploadGroup, error) {
	name, err := validGroupName(name)
	if err != nil {
		return UploadGroup{}, err
	}
	taken, err := s.groupNameTaken(name, "")
	if err != nil {
		return UploadGroup{}, err
	}
	if taken {
		return UploadGroup{}, ErrUploadGroupExists
	}
	g := UploadGroup{ID: NewID(), Name: name, CreatedAt: s.now()}
	if _, err := s.db.Exec(`INSERT INTO upload_groups(id, name, created_at) VALUES(?, ?, ?)`, g.ID, g.Name, g.CreatedAt); err != nil {
		return UploadGroup{}, err
	}
	return g, nil
}

func (s *Store) RenameUploadGroup(id, name string) (UploadGroup, error) {
	name, err := validGroupName(name)
	if err != nil {
		return UploadGroup{}, err
	}
	g, err := s.GetUploadGroup(id)
	if err != nil {
		return UploadGroup{}, err
	}
	taken, err := s.groupNameTaken(name, id)
	if err != nil {
		return UploadGroup{}, err
	}
	if taken {
		return UploadGroup{}, ErrUploadGroupExists
	}
	if _, err := s.db.Exec(`UPDATE upload_groups SET name = ? WHERE id = ?`, name, id); err != nil {
		return UploadGroup{}, err
	}
	g.Name = name
	return g, nil
}

// DeleteUploadGroup 删除分组，组内图片回到未分组（不删除图片本身）。
func (s *Store) DeleteUploadGroup(id string) error {
	if _, err := s.GetUploadGroup(id); err != nil {
		return err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`UPDATE upload_meta SET group_id = '', updated_at = ? WHERE group_id = ?`, s.now(), id); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM upload_groups WHERE id = ?`, id); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Store) UploadMetaMap() (map[string]UploadMeta, error) {
	rows, err := s.db.Query(`SELECT name, display_name, group_id, keywords FROM upload_meta`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]UploadMeta{}
	for rows.Next() {
		var m UploadMeta
		if err := rows.Scan(&m.Name, &m.DisplayName, &m.GroupID, &m.Keywords); err != nil {
			return nil, err
		}
		out[m.Name] = m
	}
	return out, rows.Err()
}

func (s *Store) SetUploadMeta(meta UploadMeta) error {
	now := s.now()
	_, err := s.db.Exec(`
		INSERT INTO upload_meta(name, display_name, group_id, keywords, created_at, updated_at)
		VALUES(?, ?, ?, ?, ?, ?)
		ON CONFLICT(name) DO UPDATE SET
			display_name = excluded.display_name,
			group_id = excluded.group_id,
			keywords = excluded.keywords,
			updated_at = excluded.updated_at`,
		meta.Name, meta.DisplayName, meta.GroupID, meta.Keywords, now, now)
	return err
}

func (s *Store) MoveUploads(names []string, groupID string) error {
	now := s.now()
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, name := range names {
		if _, err := tx.Exec(`
			INSERT INTO upload_meta(name, display_name, group_id, keywords, created_at, updated_at)
			VALUES(?, '', ?, '', ?, ?)
			ON CONFLICT(name) DO UPDATE SET group_id = excluded.group_id, updated_at = excluded.updated_at`,
			name, groupID, now, now); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Store) DeleteUploadMeta(names ...string) error {
	if len(names) == 0 {
		return nil
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, name := range names {
		if _, err := tx.Exec(`DELETE FROM upload_meta WHERE name = ?`, name); err != nil {
			return err
		}
	}
	return tx.Commit()
}
