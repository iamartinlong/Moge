package store

import "time"

type TrendPoint struct {
	Date  string `json:"date"`
	Count int    `json:"count"`
}

type Dashboard struct {
	Total         int          `json:"total"`
	Drafts        int          `json:"drafts"`
	Published     int          `json:"published"`
	UpdatedLast7d int          `json:"updated_last_7d"`
	Presets       int          `json:"presets"`
	Recent        []Meta       `json:"recent"`
	Trend         []TrendPoint `json:"trend"`
}

// Dashboard 汇总主界面概览数据，所有数字都从真实索引查询，不造假数据。
func (s *Store) Dashboard() (Dashboard, error) {
	var d Dashboard
	if err := s.db.QueryRow(`
		SELECT COUNT(*),
		       COALESCE(SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END), 0),
		       COALESCE(SUM(CASE WHEN status = 'published' THEN 0 ELSE 1 END), 0)
		FROM articles`).Scan(&d.Total, &d.Published, &d.Drafts); err != nil {
		return d, err
	}
	now := time.Now().UTC()
	since := now.Add(-7 * 24 * time.Hour).Format(time.RFC3339)
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM articles WHERE updated_at >= ?`, since).Scan(&d.UpdatedLast7d); err != nil {
		return d, err
	}
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM presets`).Scan(&d.Presets); err != nil {
		return d, err
	}
	recent, _, err := s.List("", 8, 0)
	if err != nil {
		return d, err
	}
	d.Recent = recent

	trend := make([]TrendPoint, 0, 7)
	counts := map[string]int{}
	startDay := now.AddDate(0, 0, -6).Format("2006-01-02")
	rows, err := s.db.Query(`SELECT substr(updated_at, 1, 10) AS day, COUNT(*) FROM articles
		WHERE substr(updated_at, 1, 10) >= ? GROUP BY day`, startDay)
	if err != nil {
		return d, err
	}
	defer rows.Close()
	for rows.Next() {
		var day string
		var n int
		if err := rows.Scan(&day, &n); err != nil {
			return d, err
		}
		counts[day] = n
	}
	if err := rows.Err(); err != nil {
		return d, err
	}
	for i := 6; i >= 0; i-- {
		day := now.AddDate(0, 0, -i).Format("2006-01-02")
		trend = append(trend, TrendPoint{Date: day, Count: counts[day]})
	}
	d.Trend = trend
	return d, nil
}
