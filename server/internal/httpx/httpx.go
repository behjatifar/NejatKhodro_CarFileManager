// Package httpx has the small JSON and error helpers shared by all handlers.
package httpx

import (
	"encoding/json"
	"errors"
	"mime"
	"net/http"
)

// MaxBodyBytes is the largest accepted request body (128 KB).
const MaxBodyBytes = 128 << 10

// ErrorBody is the JSON error object: { "error": { "code", "message" } }.
func ErrorBody(code, message string) map[string]any {
	return map[string]any{"error": map[string]string{"code": code, "message": message}}
}

// JSON writes v as a JSON response with the given status.
func JSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// Error writes the standard error response.
func Error(w http.ResponseWriter, status int, code, message string) {
	JSON(w, status, ErrorBody(code, message))
}

// ErrBadRequest marks a request body that could not be read as the expected JSON.
var ErrBadRequest = errors.New("bad request body")

// ErrTooLarge marks a request body above MaxBodyBytes.
var ErrTooLarge = errors.New("request body too large")

// DecodeJSON reads a JSON body (max 128 KB, Content-Type must be application/json) into v.
// The size limit and content-type check also block cross-site form posts.
func DecodeJSON(w http.ResponseWriter, r *http.Request, v any) error {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		return ErrBadRequest
	}
	r.Body = http.MaxBytesReader(w, r.Body, MaxBodyBytes)
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(v); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return ErrTooLarge
		}
		return ErrBadRequest
	}
	return nil
}

// BodyError answers a failed DecodeJSON with 413 or 400.
func BodyError(w http.ResponseWriter, err error) {
	if errors.Is(err, ErrTooLarge) {
		Error(w, http.StatusRequestEntityTooLarge, "body_too_large", "حجم درخواست بیش از حد مجاز است")
		return
	}
	Error(w, http.StatusBadRequest, "invalid_body", "بدنه درخواست معتبر نیست")
}
