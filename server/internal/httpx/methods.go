package httpx

import (
	"net/http"
	"sort"
	"strings"
)

// ByMethod dispatches a request to the handler registered for its HTTP
// method and answers 405 with the standard JSON error for any other method.
// It replaces Go 1.22 method patterns such as "GET /api/files".
func ByMethod(handlers map[string]http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h, ok := handlers[r.Method]
		if !ok {
			allow := make([]string, 0, len(handlers))
			for m := range handlers {
				allow = append(allow, m)
			}
			sort.Strings(allow)
			w.Header().Set("Allow", strings.Join(allow, ", "))
			Error(w, http.StatusMethodNotAllowed, "method_not_allowed", "روش درخواست مجاز نیست")
			return
		}
		h.ServeHTTP(w, r)
	})
}
