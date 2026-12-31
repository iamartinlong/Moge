package httpapi

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/iamartinlong/Moge/server/internal/store"
)

func articleGroupStatus(err error) int {
	switch {
	case errors.Is(err, store.ErrArticleGroupNotFound):
		return http.StatusNotFound
	case errors.Is(err, store.ErrArticleGroupExists):
		return http.StatusConflict
	case errors.Is(err, store.ErrInvalidArticleGroup):
		return http.StatusBadRequest
	default:
		return http.StatusInternalServerError
	}
}

func (a *API) listArticleGroups(w http.ResponseWriter, r *http.Request) {
	groups, err := a.store(r).ListArticleGroups()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": groups})
}

func (a *API) createArticleGroup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name string `json:"name"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	group, err := a.store(r).CreateArticleGroup(in.Name)
	if err != nil {
		writeErr(w, articleGroupStatus(err), err)
		return
	}
	writeJSON(w, http.StatusCreated, group)
}

func (a *API) renameArticleGroup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name string `json:"name"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	group, err := a.store(r).RenameArticleGroup(chi.URLParam(r, "id"), in.Name)
	if err != nil {
		writeErr(w, articleGroupStatus(err), err)
		return
	}
	writeJSON(w, http.StatusOK, group)
}

func (a *API) deleteArticleGroup(w http.ResponseWriter, r *http.Request) {
	if err := a.store(r).DeleteArticleGroup(chi.URLParam(r, "id")); err != nil {
		writeErr(w, articleGroupStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) setArticleGroup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Group string `json:"group"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	d, err := a.store(r).SetArticleGroup(chi.URLParam(r, "id"), in.Group)
	if err != nil {
		if errors.Is(err, store.ErrArticleGroupNotFound) {
			writeErr(w, http.StatusBadRequest, errors.New("所选文章分组不存在"))
			return
		}
		writeErr(w, articleGroupStatus(err), err)
		return
	}
	writeJSON(w, http.StatusOK, d)
}
