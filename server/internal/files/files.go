// Package files has the HTTP handlers and validation for the shared file records.
package files

import (
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"

	"fileapp/internal/auth"
	"fileapp/internal/db"
	"fileapp/internal/httpx"
)

// Handler serves /api/files. All routes need a session (wrapped by require in Register).
type Handler struct {
	DB  *db.DB
	Now func() time.Time // nil means time.Now
}

var validKinds = map[string]bool{"buyers": true, "sellers": true, "vip": true}

// Fields owned by the server (or by routing): never stored inside `data`.
var reserved = map[string]bool{
	"id": true, "kind": true, "version": true,
	"createdBy": true, "updatedBy": true, "createdAt": true, "updatedAt": true,
}

var idPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

func (h *Handler) now() time.Time {
	if h.Now != nil {
		return h.Now()
	}
	return time.Now()
}

// Register mounts the four file routes on mux.
func (h *Handler) Register(mux *http.ServeMux, require func(http.Handler) http.Handler) {
	mux.Handle("/api/files", require(httpx.ByMethod(map[string]http.Handler{
		http.MethodGet:  http.HandlerFunc(h.list),
		http.MethodPost: http.HandlerFunc(h.create),
	})))
	mux.Handle("/api/files/", require(httpx.ByMethod(map[string]http.Handler{
		http.MethodPut:    http.HandlerFunc(h.update),
		http.MethodDelete: http.HandlerFunc(h.remove),
	})))
}

// render merges `data` with the server-owned fields into the JSON shape the frontend uses.
func render(f db.File) map[string]any {
	out := make(map[string]any, len(f.Data)+8)
	for key, value := range f.Data {
		out[key] = value
	}
	out["id"] = f.ID
	out["kind"] = f.Kind
	out["version"] = f.Version
	out["createdBy"] = f.CreatedBy
	out["updatedBy"] = f.UpdatedBy
	out["createdAt"] = f.CreatedAt
	out["updatedAt"] = f.UpdatedAt
	return out
}

func serverError(w http.ResponseWriter) {
	httpx.Error(w, http.StatusInternalServerError, "server_error", "خطای داخلی سرور")
}

func validation(w http.ResponseWriter, message string) {
	httpx.Error(w, http.StatusBadRequest, "validation_error", message)
}

// conflict answers 409 with the current stored file, so the client can show it right away.
func conflict(w http.ResponseWriter, code, message string, current db.File) {
	body := httpx.ErrorBody(code, message)
	body["current"] = render(current)
	httpx.JSON(w, http.StatusConflict, body)
}

// stringField reads a JSON string value from the body.
func stringField(body map[string]json.RawMessage, key string) (string, bool) {
	raw, ok := body[key]
	if !ok {
		return "", false
	}
	var value string
	if err := json.Unmarshal(raw, &value); err != nil {
		return "", false
	}
	return value, true
}

// splitBody separates the editable data from the reserved fields and checks the customer.
func splitBody(body map[string]json.RawMessage) (map[string]json.RawMessage, string) {
	data := make(map[string]json.RawMessage, len(body))
	for key, value := range body {
		if !reserved[key] {
			data[key] = value
		}
	}
	if customer, ok := stringField(data, "customer"); !ok || strings.TrimSpace(customer) == "" {
		return nil, "نام مشتری الزامی است"
	}
	return data, ""
}

func newID() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	b[6] = (b[6] & 0x0f) | 0x40 // UUID v4
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16]), nil
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	kind := r.URL.Query().Get("kind")
	if kind != "" && !validKinds[kind] {
		validation(w, "نوع پرونده معتبر نیست")
		return
	}
	files, err := h.DB.ListFiles(r.Context(), kind)
	if err != nil {
		serverError(w)
		return
	}
	out := make([]map[string]any, 0, len(files))
	for _, f := range files {
		out = append(out, render(f))
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"files": out})
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	var body map[string]json.RawMessage
	if err := httpx.DecodeJSON(w, r, &body); err != nil || body == nil {
		httpx.BodyError(w, err)
		return
	}

	kind, _ := stringField(body, "kind")
	if !validKinds[kind] {
		validation(w, "نوع پرونده معتبر نیست")
		return
	}
	data, problem := splitBody(body)
	if problem != "" {
		validation(w, problem)
		return
	}

	// The client may choose the id (UUID) so a retried request or a data migration is idempotent.
	id, given := stringField(body, "id")
	if given && !idPattern.MatchString(id) {
		validation(w, "شناسه معتبر نیست")
		return
	}
	if !given {
		var err error
		if id, err = newID(); err != nil {
			serverError(w)
			return
		}
	}

	// createdAt may be supplied only on creation, to keep the original date of migrated/imported files.
	now := h.now()
	createdAt := now
	if raw, ok := stringField(body, "createdAt"); ok && raw != "" {
		parsed, err := time.Parse(time.RFC3339Nano, raw)
		if err != nil {
			validation(w, "تاریخ ایجاد معتبر نیست")
			return
		}
		createdAt = parsed
	}

	file, err := h.DB.CreateFile(r.Context(), id, kind, data, user.ID, createdAt, now)
	switch {
	case errors.Is(err, db.ErrExists):
		current, getErr := h.DB.GetFile(r.Context(), id)
		if getErr != nil {
			serverError(w)
			return
		}
		conflict(w, "already_exists", "پرونده‌ای با این شناسه از قبل وجود دارد", current)
	case err != nil:
		serverError(w)
	default:
		httpx.JSON(w, http.StatusCreated, render(file))
	}
}
func idFromPath(r *http.Request) string {
	return strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/files/"), "/")
}

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	id := idFromPath(r)

	var body map[string]json.RawMessage
	if err := httpx.DecodeJSON(w, r, &body); err != nil || body == nil {
		httpx.BodyError(w, err)
		return
	}

	var version int64
	if raw, ok := body["version"]; !ok || json.Unmarshal(raw, &version) != nil || version < 1 {
		validation(w, "شماره نسخه پرونده لازم است")
		return
	}
	data, problem := splitBody(body)
	if problem != "" {
		validation(w, problem)
		return
	}

	existing, err := h.DB.GetFile(r.Context(), id)
	if errors.Is(err, db.ErrNotFound) {
		httpx.Error(w, http.StatusNotFound, "not_found", "پرونده پیدا نشد")
		return
	} else if err != nil {
		serverError(w)
		return
	}
	if kind, ok := stringField(body, "kind"); ok && kind != existing.Kind {
		validation(w, "نوع پرونده قابل تغییر نیست")
		return
	}

	file, err := h.DB.UpdateFile(r.Context(), id, data, version, user.ID, h.now())
	switch {
	case errors.Is(err, db.ErrVersionConflict):
		conflict(w, "version_conflict", "این پرونده توسط کارشناس دیگری تغییر کرده است", file)
	case errors.Is(err, db.ErrNotFound):
		httpx.Error(w, http.StatusNotFound, "not_found", "پرونده پیدا نشد")
	case err != nil:
		serverError(w)
	default:
		httpx.JSON(w, http.StatusOK, render(file))
	}
}

func (h *Handler) remove(w http.ResponseWriter, r *http.Request) {
	err := h.DB.DeleteFile(r.Context(), idFromPath(r))
	switch {
	case errors.Is(err, db.ErrNotFound):
		httpx.Error(w, http.StatusNotFound, "not_found", "پرونده پیدا نشد")
	case err != nil:
		serverError(w)
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}
