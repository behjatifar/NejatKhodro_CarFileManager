// Package config reads the server settings from environment variables.
package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"time"
)

// Config holds every runtime setting of the server.
type Config struct {
	Addr         string        // listen address, e.g. ":8080"
	DBPath       string        // SQLite file path
	StaticDir    string        // built frontend (pnpm build output)
	CookieSecure bool          // false only for local development over http
	SessionTTL   time.Duration // lifetime of a login session
	TrustProxy   bool          // read the client IP from X-Forwarded-For (behind Caddy)

	// BootstrapUsers creates users at startup: "user|password|Display Name;user2|password2|Name2".
	// Existing users are left alone unless BootstrapReset is true (then their password is reset).
	BootstrapUsers string
	BootstrapReset bool
}

func getenv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func getbool(key string, fallback bool) (bool, error) {
	raw := os.Getenv(key)
	if raw == "" {
		return fallback, nil
	}
	value, err := strconv.ParseBool(raw)
	if err != nil {
		return false, fmt.Errorf("%s must be true or false, got %q", key, raw)
	}
	return value, nil
}

// defaultStaticDir finds the built frontend when STATIC_DIR is not set: ./dist, then dist next to
// the executable, then ../dist (running from server/ in development).
func defaultStaticDir() string {
	candidates := []string{"./dist"}
	if exe, err := os.Executable(); err == nil {
		candidates = append(candidates, filepath.Join(filepath.Dir(exe), "dist"))
	}
	candidates = append(candidates, "../dist")
	for _, dir := range candidates {
		if _, err := os.Stat(filepath.Join(dir, "index.html")); err == nil {
			return dir
		}
	}
	return "./dist"
}

// defaultAddr is ADDR, else ":PORT" when the platform provides PORT, else ":8080".
// ":port" listens on all interfaces (0.0.0.0), which container platforms require.
func defaultAddr() string {
	if addr := os.Getenv("ADDR"); addr != "" {
		return addr
	}
	if port := os.Getenv("PORT"); port != "" {
		return ":" + port
	}
	return ":8080"
}

// Load builds the configuration from the environment, applying the documented defaults.
func Load() (Config, error) {
	cfg := Config{
		Addr:           defaultAddr(),
		DBPath:         getenv("DB_PATH", "./data/app.db"),
		StaticDir:      os.Getenv("STATIC_DIR"),
		BootstrapUsers: os.Getenv("BOOTSTRAP_USERS"),
	}
	if cfg.StaticDir == "" {
		cfg.StaticDir = defaultStaticDir()
	}

	var err error
	if cfg.CookieSecure, err = getbool("COOKIE_SECURE", true); err != nil {
		return cfg, err
	}
	if cfg.TrustProxy, err = getbool("TRUST_PROXY", false); err != nil {
		return cfg, err
	}
	if cfg.BootstrapReset, err = getbool("BOOTSTRAP_RESET_PASSWORDS", false); err != nil {
		return cfg, err
	}

	hours, err := strconv.Atoi(getenv("SESSION_TTL_HOURS", "720"))
	if err != nil || hours <= 0 {
		return cfg, fmt.Errorf("SESSION_TTL_HOURS must be a positive integer")
	}
	cfg.SessionTTL = time.Duration(hours) * time.Hour
	return cfg, nil
}
