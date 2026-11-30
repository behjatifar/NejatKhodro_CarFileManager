package config

import (
	"os"
	"path/filepath"
	"testing"
)

func clearEnv(t *testing.T) {
	t.Helper()
	for _, key := range []string{"ADDR", "PORT", "DB_PATH", "STATIC_DIR", "COOKIE_SECURE", "TRUST_PROXY", "SESSION_TTL_HOURS", "BOOTSTRAP_USERS", "BOOTSTRAP_RESET_PASSWORDS"} {
		t.Setenv(key, "")
	}
}

func TestAddrFromADDRThenPORTThenDefault(t *testing.T) {
	clearEnv(t)
	cfg, err := Load()
	if err != nil || cfg.Addr != ":8080" {
		t.Fatalf("default: %q %v", cfg.Addr, err)
	}
	t.Setenv("PORT", "3000")
	if cfg, _ = Load(); cfg.Addr != ":3000" {
		t.Fatalf("PORT: %q", cfg.Addr)
	}
	t.Setenv("ADDR", "127.0.0.1:9000")
	if cfg, _ = Load(); cfg.Addr != "127.0.0.1:9000" {
		t.Fatalf("ADDR wins: %q", cfg.Addr)
	}
}

func TestStaticDirDiscoveryAndOverride(t *testing.T) {
	clearEnv(t)
	dir := t.TempDir()
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	must(os.MkdirAll(filepath.Join(dir, "dist"), 0o755))
	must(os.WriteFile(filepath.Join(dir, "dist", "index.html"), []byte("x"), 0o644))

	cwd, _ := os.Getwd()
	t.Cleanup(func() { _ = os.Chdir(cwd) })
	must(os.Chdir(dir))
	if cfg, _ := Load(); cfg.StaticDir != "./dist" {
		t.Fatalf("expected ./dist, got %q", cfg.StaticDir)
	}
	t.Setenv("STATIC_DIR", "/somewhere/else")
	if cfg, _ := Load(); cfg.StaticDir != "/somewhere/else" {
		t.Fatalf("STATIC_DIR must win: %q", cfg.StaticDir)
	}
}

func TestValidation(t *testing.T) {
	clearEnv(t)
	t.Setenv("COOKIE_SECURE", "maybe")
	if _, err := Load(); err == nil {
		t.Error("invalid bool must fail")
	}
	clearEnv(t)
	t.Setenv("SESSION_TTL_HOURS", "0")
	if _, err := Load(); err == nil {
		t.Error("non-positive TTL must fail")
	}
	clearEnv(t)
	t.Setenv("BOOTSTRAP_USERS", "ali|password-1")
	t.Setenv("BOOTSTRAP_RESET_PASSWORDS", "true")
	cfg, err := Load()
	if err != nil || cfg.BootstrapUsers != "ali|password-1" || !cfg.BootstrapReset || !cfg.CookieSecure {
		t.Fatalf("cfg = %+v err=%v", cfg, err)
	}
}
