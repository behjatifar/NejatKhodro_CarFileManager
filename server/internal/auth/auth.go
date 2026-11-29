// Package auth handles passwords, login sessions and the middleware that protects the API.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"fileapp/internal/db"
	"fileapp/internal/httpx"
)

// Constants of the session cookie and password rules.
const (
	CookieName        = "session"
	MinPasswordLength = 8
	MaxPasswordBytes  = 72 // bcrypt ignores everything after 72 bytes
)

// Options configure the Service.
type Options struct {
	TTL        time.Duration
	Secure     bool             // Secure flag of the cookie
	TrustProxy bool             // read the client IP from X-Forwarded-For
	BcryptCost int              // 0 means 12; never below 10 in production
	Now        func() time.Time // injectable clock; nil means time.Now
}

// Service owns login, logout and the session middleware.
type Service struct {
	db        *db.DB
	opt       Options
	dummyHash []byte // compared when the user does not exist, so timing does not reveal it
	limiter   *limiter
}

type ctxKey struct{}

// New creates the auth service.
func New(d *db.DB, opt Options) *Service {
	if opt.BcryptCost == 0 {
		opt.BcryptCost = 12
	}
	if opt.Now == nil {
		opt.Now = time.Now
	}
	dummy, _ := bcrypt.GenerateFromPassword([]byte("dummy-password"), opt.BcryptCost)
	return &Service{db: d, opt: opt, dummyHash: dummy, limiter: newLimiter(opt.Now)}
}

// HashPassword hashes a password with bcrypt.
func HashPassword(password string, cost int) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), cost)
	return string(hash), err
}

// ValidatePassword enforces the minimum and maximum password length.
func ValidatePassword(password string) error {
	if len([]rune(password)) < MinPasswordLength {
		return fmt.Errorf("password must be at least %d characters", MinPasswordLength)
	}
	if len(password) > MaxPasswordBytes {
		return fmt.Errorf("password must be at most %d bytes", MaxPasswordBytes)
	}
	return nil
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func newToken() (string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(raw), nil
}

func userJSON(u db.User) map[string]any {
	return map[string]any{"user": map[string]any{"id": u.ID, "username": u.Username, "displayName": u.Name()}}
}

// UserFrom returns the authenticated user stored in the request context by Require.
func UserFrom(ctx context.Context) (db.User, bool) {
	user, ok := ctx.Value(ctxKey{}).(db.User)
	return user, ok
}

func (s *Service) clientIP(r *http.Request) string {
	if s.opt.TrustProxy {
		if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
			first, _, _ := strings.Cut(forwarded, ",")
			if ip := strings.TrimSpace(first); ip != "" {
				return ip
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func (s *Service) setCookie(w http.ResponseWriter, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name:     CookieName,
		Value:    value,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   s.opt.Secure,
		SameSite: http.SameSiteLaxMode,
	})
}

// Login handles POST /api/login.
func (s *Service) Login(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := httpx.DecodeJSON(w, r, &body); err != nil {
		httpx.BodyError(w, err)
		return
	}
	username := strings.TrimSpace(body.Username)
	if username == "" || body.Password == "" {
		httpx.Error(w, http.StatusBadRequest, "validation_error", "نام کاربری و رمز را وارد کنید")
		return
	}

	key := s.clientIP(r) + "|" + strings.ToLower(username)
	if s.limiter.blocked(key) {
		w.Header().Set("Retry-After", "60")
		httpx.Error(w, http.StatusTooManyRequests, "too_many_attempts", "تلاش‌های ناموفق زیاد بود. یک دقیقه بعد دوباره امتحان کنید")
		return
	}

	user, err := s.db.GetUserByUsername(r.Context(), username)
	hash := s.dummyHash
	if err == nil {
		hash = []byte(user.PasswordHash)
	} else if !errors.Is(err, db.ErrNotFound) {
		httpx.Error(w, http.StatusInternalServerError, "server_error", "خطای داخلی سرور")
		return
	}
	// The same bcrypt work and the same answer whether the user exists or not.
	if cmpErr := bcrypt.CompareHashAndPassword(hash, []byte(body.Password)); cmpErr != nil || err != nil {
		s.limiter.fail(key)
		httpx.Error(w, http.StatusUnauthorized, "invalid_credentials", "نام کاربری یا رمز اشتباه است")
		return
	}
	s.limiter.reset(key)

	token, err := newToken()
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "server_error", "خطای داخلی سرور")
		return
	}
	now := s.opt.Now()
	if err := s.db.CreateSession(r.Context(), hashToken(token), user.ID, now, now.Add(s.opt.TTL)); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "server_error", "خطای داخلی سرور")
		return
	}
	s.setCookie(w, token, int(s.opt.TTL.Seconds()))
	httpx.JSON(w, http.StatusOK, userJSON(user))
}

// Logout handles POST /api/logout (behind Require).
func (s *Service) Logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(CookieName); err == nil {
		_ = s.db.DeleteSession(r.Context(), hashToken(cookie.Value))
	}
	s.setCookie(w, "", -1)
	w.WriteHeader(http.StatusNoContent)
}

// Me handles GET /api/me (behind Require).
func (s *Service) Me(w http.ResponseWriter, r *http.Request) {
	user, _ := UserFrom(r.Context())
	httpx.JSON(w, http.StatusOK, userJSON(user))
}

// Require rejects requests without a valid session and stores the user in the context.
func (s *Service) Require(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie(CookieName)
		if err != nil || cookie.Value == "" {
			httpx.Error(w, http.StatusUnauthorized, "unauthorized", "ابتدا وارد شوید")
			return
		}
		user, err := s.db.UserBySession(r.Context(), hashToken(cookie.Value), s.opt.Now())
		if err != nil {
			if errors.Is(err, db.ErrNotFound) {
				s.setCookie(w, "", -1)
				httpx.Error(w, http.StatusUnauthorized, "unauthorized", "نشست منقضی شده است؛ دوباره وارد شوید")
				return
			}
			httpx.Error(w, http.StatusInternalServerError, "server_error", "خطای داخلی سرور")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, user)))
	})
}

// CleanupLoop removes expired sessions and stale limiter entries until ctx ends.
func (s *Service) CleanupLoop(ctx context.Context, every time.Duration, logf func(format string, args ...any)) {
	run := func() {
		if n, err := s.db.DeleteExpiredSessions(ctx, s.opt.Now()); err != nil {
			logf("cleanup sessions: %v", err)
		} else if n > 0 {
			logf("removed %d expired sessions", n)
		}
		s.limiter.sweep()
	}
	run()
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			run()
		}
	}
}
