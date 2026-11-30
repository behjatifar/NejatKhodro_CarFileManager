package main

import (
	"log"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	"fileapp/internal/auth"
	"fileapp/internal/config"
	"fileapp/internal/db"
	"fileapp/internal/files"
	"fileapp/internal/httpx"
)

// buildHandler wires every route: /api/* (JSON) and the built frontend with an SPA fallback.
func buildHandler(cfg config.Config, database *db.DB, bcryptCost int) (http.Handler, *auth.Service) {
	svc := auth.New(database, auth.Options{
		TTL:        cfg.SessionTTL,
		Secure:     cfg.CookieSecure,
		TrustProxy: cfg.TrustProxy,
		BcryptCost: bcryptCost,
	})

	mux := http.NewServeMux()
	mux.Handle("/api/health", httpx.ByMethod(map[string]http.Handler{
		http.MethodGet: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			httpx.JSON(w, http.StatusOK, map[string]bool{"ok": true})
		}),
	}))
	mux.Handle("/api/login", httpx.ByMethod(map[string]http.Handler{
		http.MethodPost: http.HandlerFunc(svc.Login),
	}))
	mux.Handle("/api/logout", httpx.ByMethod(map[string]http.Handler{
		http.MethodPost: svc.Require(http.HandlerFunc(svc.Logout)),
	}))
	mux.Handle("/api/me", httpx.ByMethod(map[string]http.Handler{
		http.MethodGet: svc.Require(http.HandlerFunc(svc.Me)),
	}))
	(&files.Handler{DB: database}).Register(mux, svc.Require)
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		httpx.Error(w, http.StatusNotFound, "not_found", "مسیر یافت نشد")
	})
	mux.Handle("/", staticHandler(cfg.StaticDir))

	return withLogging(withHeaders(mux)), svc
}

// withHeaders adds the security headers: nosniff everywhere, no-store on the API.
func withHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Cache-Control", "no-store")
		}
		next.ServeHTTP(w, r)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(code int) {
	s.status = code
	s.ResponseWriter.WriteHeader(code)
}

// withLogging logs method, path and status only: never bodies, cookies, queries or headers.
// It also turns a panic into a 500 instead of dropping the connection.
func withLogging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		defer func() {
			if v := recover(); v != nil {
				log.Printf("panic on %s %s: %v", r.Method, r.URL.Path, v)
				httpx.Error(rec, http.StatusInternalServerError, "server_error", "خطای داخلی سرور")
			}
			if r.URL.Path != "/api/health" {
				log.Printf("%s %s %d %s", r.Method, r.URL.Path, rec.status, time.Since(start).Round(time.Millisecond))
			}
		}()
		next.ServeHTTP(rec, r)
	})
}

// staticHandler serves the built frontend. Unknown non-API paths get index.html (client-side app).
// Hashed files under /assets/ are cached for a year; index.html is never cached.
func staticHandler(dir string) http.Handler {
	fileServer := http.FileServer(http.Dir(dir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			httpx.Error(w, http.StatusMethodNotAllowed, "method_not_allowed", "روش درخواست مجاز نیست")
			return
		}
		clean := path.Clean("/" + r.URL.Path)
		if clean != "/" {
			if info, err := os.Stat(filepath.Join(dir, filepath.FromSlash(clean))); err == nil && info.Mode().IsRegular() {
				if strings.HasPrefix(clean, "/assets/") {
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				}
				fileServer.ServeHTTP(w, r)
				return
			}
		}
		index, err := os.ReadFile(filepath.Join(dir, "index.html"))
		if err != nil {
			http.Error(w, "frontend is not built: run pnpm build", http.StatusNotFound)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		_, _ = w.Write(index)
	})
}
