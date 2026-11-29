// Package config reads the server settings from environment variables.
package config

import (
	"fmt"
	"os"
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

// Load builds the configuration from the environment, applying the documented defaults.
func Load() (Config, error) {
	cfg := Config{
		Addr:      getenv("ADDR", ":8080"),
		DBPath:    getenv("DB_PATH", "./data/app.db"),
		StaticDir: getenv("STATIC_DIR", "./dist"),
	}

	var err error
	if cfg.CookieSecure, err = getbool("COOKIE_SECURE", true); err != nil {
		return cfg, err
	}
	if cfg.TrustProxy, err = getbool("TRUST_PROXY", false); err != nil {
		return cfg, err
	}

	hours, err := strconv.Atoi(getenv("SESSION_TTL_HOURS", "720"))
	if err != nil || hours <= 0 {
		return cfg, fmt.Errorf("SESSION_TTL_HOURS must be a positive integer")
	}
	cfg.SessionTTL = time.Duration(hours) * time.Hour
	return cfg, nil
}
