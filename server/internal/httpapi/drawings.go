package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
)

const (
	maxDrawingSceneBytes     = 32 << 20
	maxDrawingRequestBytes   = maxDrawingSceneBytes + (1 << 20)
	maxDrawingThumbnailBytes = 8 << 20
)

func decodeDrawingJSON(w http.ResponseWriter, r *http.Request, v any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxDrawingRequestBytes)
	defer r.Body.Close()
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			return maxErr
		}
		return fmt.Errorf("请求体不是合法 JSON: %w", err)
	}
	return nil
}

func writeDrawingDecodeErr(w http.ResponseWriter, err error) {
	var maxErr *http.MaxBytesError
	if errors.As(err, &maxErr) {
		writeErr(w, http.StatusRequestEntityTooLarge, errors.New("绘图请求体超过 32 MiB 上限"))
		return
	}
	writeErr(w, http.StatusBadRequest, err)
}

func (a *API) listDrawings(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	limit := atoiOr(r.URL.Query().Get("limit"), 50)
	offset := atoiOr(r.URL.Query().Get("offset"), 0)
	items, total, err := a.store(r).ListDrawings(q, limit, offset)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items, "total": total})
}

func (a *API) createDrawing(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Title string          `json:"title"`
		Scene json.RawMessage `json:"scene"`
	}
	if err := decodeDrawingJSON(w, r, &in); err != nil {
		writeDrawingDecodeErr(w, err)
		return
	}
	if len(in.Scene) > maxDrawingSceneBytes {
		writeErr(w, http.StatusRequestEntityTooLarge, errors.New("绘图场景超过 32 MiB 上限"))
		return
	}
	d, err := a.store(r).CreateDrawing(in.Title, in.Scene)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusCreated, d)
}

func (a *API) getDrawing(w http.ResponseWriter, r *http.Request) {
	d, err := a.store(r).GetDrawing(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, d)
}

func (a *API) putDrawing(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var in struct {
		Title       string          `json:"title"`
		Scene       json.RawMessage `json:"scene"`
		BaseVersion int             `json:"base_version"`
	}
	if err := decodeDrawingJSON(w, r, &in); err != nil {
		writeDrawingDecodeErr(w, err)
		return
	}
	if len(in.Scene) > maxDrawingSceneBytes {
		writeErr(w, http.StatusRequestEntityTooLarge, errors.New("绘图场景超过 32 MiB 上限"))
		return
	}
	d, err := a.store(r).SaveDrawing(id, in.Title, in.Scene, in.BaseVersion)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, d)
}

func (a *API) renameDrawing(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Title string `json:"title"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	meta, err := a.store(r).RenameDrawing(chi.URLParam(r, "id"), in.Title)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, meta)
}

func (a *API) deleteDrawing(w http.ResponseWriter, r *http.Request) {
	if err := a.store(r).DeleteDrawing(chi.URLParam(r, "id")); err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) listDrawingTrash(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	limit := atoiOr(r.URL.Query().Get("limit"), 50)
	offset := atoiOr(r.URL.Query().Get("offset"), 0)
	items, total, err := a.store(r).ListDrawingTrash(q, limit, offset)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items, "total": total})
}

func (a *API) restoreDrawing(w http.ResponseWriter, r *http.Request) {
	meta, err := a.store(r).RestoreDrawing(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, meta)
}

func (a *API) purgeDrawing(w http.ResponseWriter, r *http.Request) {
	if err := a.store(r).PurgeDrawing(chi.URLParam(r, "id")); err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) clearDrawingTrash(w http.ResponseWriter, r *http.Request) {
	cleared, err := a.store(r).ClearDrawingTrash()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"deleted": cleared})
}

func parseDrawingVersion(r *http.Request) (int, error) {
	version, err := strconv.Atoi(chi.URLParam(r, "version"))
	if err != nil || version < 1 {
		return 0, errors.New("版本号不合法")
	}
	return version, nil
}

func (a *API) listDrawingVersions(w http.ResponseWriter, r *http.Request) {
	items, err := a.store(r).ListDrawingVersions(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items, "total": len(items)})
}

func (a *API) getDrawingVersion(w http.ResponseWriter, r *http.Request) {
	version, err := parseDrawingVersion(r)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	d, err := a.store(r).GetDrawingVersion(chi.URLParam(r, "id"), version)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, d)
}

func (a *API) restoreDrawingVersion(w http.ResponseWriter, r *http.Request) {
	version, err := parseDrawingVersion(r)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	var in struct {
		BaseVersion int `json:"base_version"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	d, err := a.store(r).RestoreDrawingVersion(chi.URLParam(r, "id"), version, in.BaseVersion)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, d)
}

func (a *API) duplicateDrawing(w http.ResponseWriter, r *http.Request) {
	d, err := a.store(r).DuplicateDrawing(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusCreated, d)
}

func (a *API) getDrawingThumbnail(w http.ResponseWriter, r *http.Request) {
	data, contentType, err := a.store(r).GetDrawingThumbnail(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Length", fmt.Sprintf("%d", len(data)))
	w.Header().Set("Cache-Control", "private, no-store")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (a *API) putDrawingThumbnail(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxDrawingThumbnailBytes)
	defer r.Body.Close()
	data, err := io.ReadAll(r.Body)
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeErr(w, http.StatusRequestEntityTooLarge, errors.New("缩略图超过 8 MiB 上限"))
			return
		}
		writeErr(w, http.StatusBadRequest, fmt.Errorf("读取缩略图失败: %w", err))
		return
	}
	if len(data) == 0 {
		writeErr(w, http.StatusBadRequest, errors.New("缩略图内容为空"))
		return
	}
	if err := a.store(r).SaveDrawingThumbnail(chi.URLParam(r, "id"), data); err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
