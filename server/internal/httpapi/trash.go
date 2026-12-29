package httpapi

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/iamartinlong/Moge/server/internal/store"
)

func (a *API) listTrash(w http.ResponseWriter, r *http.Request) {
	items, err := a.store(r).ListTrash()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (a *API) restoreTrash(w http.ResponseWriter, r *http.Request) {
	d, err := a.store(r).RestoreTrash(chi.URLParam(r, "id"))
	if err != nil {
		switch {
		case errors.Is(err, store.ErrNotFound):
			writeErr(w, http.StatusNotFound, err)
		case errors.Is(err, store.ErrArticleExists):
			writeErr(w, http.StatusConflict, err)
		default:
			writeErr(w, http.StatusInternalServerError, err)
		}
		return
	}
	writeJSON(w, http.StatusOK, d)
}

func (a *API) purgeTrash(w http.ResponseWriter, r *http.Request) {
	if err := a.store(r).PurgeTrash(chi.URLParam(r, "id")); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeErr(w, http.StatusNotFound, err)
			return
		}
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
