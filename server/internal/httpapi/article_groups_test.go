package httpapi

import (
	"encoding/json"
	"net/http"
	"net/url"
	"testing"
)

func TestArticleGroupsHTTP(t *testing.T) {
	srv, as, _ := newTestAPI(t)
	token, _, err := as.Setup("admin", "password123")
	if err != nil {
		t.Fatal(err)
	}

	article := decodeJSON[struct {
		ID string `json:"id"`
	}](t, authJSON(t, http.MethodPost, srv.URL+"/api/articles", token, map[string]string{
		"title": "分组文章",
		"body":  "正文",
	}, ""))

	createResp := authJSON(t, http.MethodPost, srv.URL+"/api/article-groups", token, map[string]string{"name": "技术"}, "")
	if createResp.StatusCode != http.StatusCreated {
		t.Fatalf("新建分组应 201，实际 %d", createResp.StatusCode)
	}
	group := decodeJSON[struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}](t, createResp)
	if group.ID == "" || group.Name != "技术" {
		t.Fatalf("新建分组返回不对: %+v", group)
	}

	dup := authJSON(t, http.MethodPost, srv.URL+"/api/article-groups", token, map[string]string{"name": "技术"}, "")
	dup.Body.Close()
	if dup.StatusCode != http.StatusConflict {
		t.Errorf("重名分组应 409，实际 %d", dup.StatusCode)
	}

	setResp := authJSON(t, http.MethodPut, srv.URL+"/api/articles/"+article.ID+"/group", token, map[string]string{"group": "技术"}, "")
	var moved struct {
		Group string `json:"group"`
	}
	if err := json.NewDecoder(setResp.Body).Decode(&moved); err != nil {
		t.Fatal(err)
	}
	setResp.Body.Close()
	if setResp.StatusCode != http.StatusOK || moved.Group != "技术" {
		t.Fatalf("设置文章分组应成功: %d %+v", setResp.StatusCode, moved)
	}

	badSet := authJSON(t, http.MethodPut, srv.URL+"/api/articles/"+article.ID+"/group", token, map[string]string{"group": "不存在"}, "")
	badSet.Body.Close()
	if badSet.StatusCode != http.StatusBadRequest {
		t.Errorf("设置不存在分组应 400，实际 %d", badSet.StatusCode)
	}

	list := decodeJSON[struct {
		Items []struct {
			ID    string `json:"id"`
			Group string `json:"group"`
		} `json:"items"`
		Total int `json:"total"`
	}](t, authJSON(t, http.MethodGet, srv.URL+"/api/articles?group="+url.QueryEscape(group.Name), token, nil, ""))
	if list.Total != 1 || len(list.Items) != 1 || list.Items[0].Group != "技术" {
		t.Fatalf("按分组筛选文章不对: %+v", list)
	}

	groups := decodeJSON[struct {
		Items []struct {
			ID    string `json:"id"`
			Name  string `json:"name"`
			Count int    `json:"count"`
		} `json:"items"`
	}](t, authJSON(t, http.MethodGet, srv.URL+"/api/article-groups", token, nil, ""))
	if len(groups.Items) != 1 || groups.Items[0].Name != "技术" || groups.Items[0].Count != 1 {
		t.Fatalf("分组列表不对: %+v", groups)
	}

	renameResp := authJSON(t, http.MethodPut, srv.URL+"/api/article-groups/"+group.ID, token, map[string]string{"name": "工程"}, "")
	if renameResp.StatusCode != http.StatusOK {
		t.Fatalf("重命名分组应 200，实际 %d", renameResp.StatusCode)
	}
	renameResp.Body.Close()

	delResp := authJSON(t, http.MethodDelete, srv.URL+"/api/article-groups/"+group.ID, token, nil, "")
	delResp.Body.Close()
	if delResp.StatusCode != http.StatusNoContent {
		t.Fatalf("删除分组应 204，实际 %d", delResp.StatusCode)
	}

	ungrouped := decodeJSON[struct {
		Items []struct {
			Group string `json:"group"`
		} `json:"items"`
		Total int `json:"total"`
	}](t, authJSON(t, http.MethodGet, srv.URL+"/api/articles?group=__ungrouped__", token, nil, ""))
	if ungrouped.Total != 1 || ungrouped.Items[0].Group != "" {
		t.Fatalf("删除分组后文章应回到未分组: %+v", ungrouped)
	}
}
