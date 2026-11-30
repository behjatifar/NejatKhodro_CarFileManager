package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"fileapp/internal/auth"
	"fileapp/internal/config"
	"fileapp/internal/db"
)

type env struct {
	t      *testing.T
	db     *db.DB
	server *httptest.Server
	static string
}

func newEnv(t *testing.T) *env {
	t.Helper()
	dir := t.TempDir()
	database, err := db.Open(filepath.Join(dir, "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { database.Close() })

	static := filepath.Join(dir, "dist")
	if err := os.MkdirAll(filepath.Join(static, "assets"), 0o755); err != nil {
		t.Fatal(err)
	}
	must(t, os.WriteFile(filepath.Join(static, "index.html"), []byte("<html>app</html>"), 0o644))
	must(t, os.WriteFile(filepath.Join(static, "assets", "app-abc.js"), []byte("console.log(1)"), 0o644))

	cfg := config.Config{StaticDir: static, CookieSecure: false, SessionTTL: time.Hour}
	handler, _ := buildHandler(cfg, database, bcrypt.MinCost)
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	return &env{t: t, db: database, server: server, static: static}
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func (e *env) addUser(username, password, display string) db.User {
	e.t.Helper()
	hash, err := auth.HashPassword(password, bcrypt.MinCost)
	must(e.t, err)
	user, err := e.db.CreateUser(context.Background(), username, hash, display)
	must(e.t, err)
	return user
}

// client is an HTTP client with its own cookie jar (one browser).
type client struct {
	e *env
	c *http.Client
}

func (e *env) newClient() *client {
	jar, _ := cookiejar.New(nil)
	return &client{e: e, c: &http.Client{Jar: jar}}
}

func (c *client) do(method, path string, body any) (*http.Response, []byte) {
	c.e.t.Helper()
	var reader io.Reader
	if body != nil {
		raw, _ := json.Marshal(body)
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequest(method, c.e.server.URL+path, reader)
	must(c.e.t, err)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := c.c.Do(req)
	must(c.e.t, err)
	defer res.Body.Close()
	data, _ := io.ReadAll(res.Body)
	return res, data
}

func (c *client) login(username, password string) *http.Response {
	res, _ := c.do("POST", "/api/login", map[string]string{"username": username, "password": password})
	return res
}

func asMap(t *testing.T, raw []byte) map[string]any {
	t.Helper()
	var out map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatalf("not JSON: %s", raw)
	}
	return out
}

func errorCode(t *testing.T, raw []byte) string {
	t.Helper()
	e, _ := asMap(t, raw)["error"].(map[string]any)
	code, _ := e["code"].(string)
	return code
}

func expect(t *testing.T, res *http.Response, status int, body []byte) {
	t.Helper()
	if res.StatusCode != status {
		t.Fatalf("status = %d, want %d; body: %s", res.StatusCode, status, body)
	}
}

func TestHealthNeedsNoLogin(t *testing.T) {
	e := newEnv(t)
	res, body := e.newClient().do("GET", "/api/health", nil)
	expect(t, res, 200, body)
	if asMap(t, body)["ok"] != true {
		t.Fatalf("body %s", body)
	}
}

func TestLoginSuccessSetsSessionCookie(t *testing.T) {
	e := newEnv(t)
	e.addUser("ali", "password-1", "علی")
	c := e.newClient()

	res, body := c.do("POST", "/api/login", map[string]string{"username": "ALI", "password": "password-1"}) // NOCASE
	expect(t, res, 200, body)
	user := asMap(t, body)["user"].(map[string]any)
	if user["username"] != "ali" || user["displayName"] != "علی" {
		t.Fatalf("user = %v", user)
	}
	var cookie *http.Cookie
	for _, ck := range res.Cookies() {
		if ck.Name == "session" {
			cookie = ck
		}
	}
	if cookie == nil || !cookie.HttpOnly || cookie.SameSite != http.SameSiteLaxMode || cookie.Path != "/" || cookie.MaxAge != 3600 {
		t.Fatalf("bad cookie: %+v", cookie)
	}
	// The raw token must not be stored: only its hash.
	var stored string
	must(t, e.db.QueryRow("SELECT token_hash FROM sessions").Scan(&stored))
	if stored == cookie.Value || len(stored) != 64 {
		t.Fatalf("token stored unhashed: %q", stored)
	}

	res, body = c.do("GET", "/api/me", nil)
	expect(t, res, 200, body)
}

func TestLoginFailureIsIdenticalForWrongPasswordAndUnknownUser(t *testing.T) {
	e := newEnv(t)
	e.addUser("ali", "password-1", "")
	c := e.newClient()

	r1, b1 := c.do("POST", "/api/login", map[string]string{"username": "ali", "password": "wrong-pass"})
	r2, b2 := c.do("POST", "/api/login", map[string]string{"username": "nobody", "password": "wrong-pass"})
	expect(t, r1, 401, b1)
	expect(t, r2, 401, b2)
	if string(b1) != string(b2) || errorCode(t, b1) != "invalid_credentials" {
		t.Fatalf("responses differ:\n%s\n%s", b1, b2)
	}
	for _, res := range []*http.Response{r1, r2} {
		if len(res.Cookies()) != 0 {
			t.Fatal("failed login must not set a cookie")
		}
	}
}

func TestLoginValidation(t *testing.T) {
	e := newEnv(t)
	c := e.newClient()
	res, body := c.do("POST", "/api/login", map[string]string{"username": "", "password": ""})
	expect(t, res, 400, body)
	res, body = c.do("POST", "/api/login", "not an object")
	expect(t, res, 400, body)
}

func TestApiRequiresSession(t *testing.T) {
	e := newEnv(t)
	c := e.newClient()
	for _, tc := range []struct{ method, path string }{
		{"GET", "/api/me"}, {"POST", "/api/logout"}, {"GET", "/api/files"}, {"POST", "/api/files"},
		{"PUT", "/api/files/x"}, {"DELETE", "/api/files/x"},
	} {
		res, body := c.do(tc.method, tc.path, map[string]any{})
		expect(t, res, 401, body)
		if errorCode(t, body) != "unauthorized" {
			t.Errorf("%s %s: %s", tc.method, tc.path, body)
		}
	}
}

func TestExpiredAndUnknownSessionsAreRejected(t *testing.T) {
	e := newEnv(t)
	user := e.addUser("ali", "password-1", "")
	sum := sha256.Sum256([]byte("old-token"))
	must(t, e.db.CreateSession(context.Background(), hex.EncodeToString(sum[:]), user.ID,
		time.Now().Add(-2*time.Hour), time.Now().Add(-time.Hour)))

	for _, token := range []string{"old-token", "never-issued"} {
		req, _ := http.NewRequest("GET", e.server.URL+"/api/me", nil)
		req.AddCookie(&http.Cookie{Name: "session", Value: token})
		res, err := http.DefaultClient.Do(req)
		must(t, err)
		res.Body.Close()
		if res.StatusCode != 401 {
			t.Fatalf("token %q: status %d", token, res.StatusCode)
		}
	}
	n, err := e.db.DeleteExpiredSessions(context.Background(), time.Now())
	must(t, err)
	if n != 1 {
		t.Fatalf("expired sessions removed = %d, want 1", n)
	}
}

func TestLogoutEndsSession(t *testing.T) {
	e := newEnv(t)
	e.addUser("ali", "password-1", "")
	c := e.newClient()
	c.login("ali", "password-1")

	res, body := c.do("POST", "/api/logout", nil)
	expect(t, res, 204, body)
	res, body = c.do("GET", "/api/me", nil)
	expect(t, res, 401, body)
	var n int
	must(t, e.db.QueryRow("SELECT COUNT(*) FROM sessions").Scan(&n))
	if n != 0 {
		t.Fatalf("sessions left: %d", n)
	}
}

func loggedIn(t *testing.T, e *env, username string) *client {
	t.Helper()
	e.addUser(username, "password-1", username)
	c := e.newClient()
	res := c.login(username, "password-1")
	if res.StatusCode != 200 {
		t.Fatalf("login %s: %d", username, res.StatusCode)
	}
	return c
}

func TestFilesCRUD(t *testing.T) {
	e := newEnv(t)
	c := loggedIn(t, e, "ali")

	res, body := c.do("GET", "/api/files", nil)
	expect(t, res, 200, body)
	if files := asMap(t, body)["files"].([]any); len(files) != 0 {
		t.Fatalf("expected empty list, got %s", body)
	}

	// create
	res, body = c.do("POST", "/api/files", map[string]any{
		"kind": "buyers", "customer": "رضا", "phone": "09121234567", "budgetFrom": 2200, "storyContentCreated": true,
	})
	expect(t, res, 201, body)
	created := asMap(t, body)
	id := created["id"].(string)
	if len(id) != 36 || created["version"].(float64) != 1 || created["kind"] != "buyers" || created["customer"] != "رضا" {
		t.Fatalf("created = %v", created)
	}
	if by := created["createdBy"].(map[string]any); by["displayName"] != "ali" {
		t.Fatalf("createdBy = %v", by)
	}
	if created["budgetFrom"].(float64) != 2200 || created["storyContentCreated"] != true {
		t.Fatalf("data fields lost: %v", created)
	}

	// read (with kind filter)
	res, body = c.do("GET", "/api/files?kind=sellers", nil)
	expect(t, res, 200, body)
	if len(asMap(t, body)["files"].([]any)) != 0 {
		t.Fatalf("kind filter leaked: %s", body)
	}
	res, body = c.do("GET", "/api/files?kind=buyers", nil)
	expect(t, res, 200, body)
	if len(asMap(t, body)["files"].([]any)) != 1 {
		t.Fatalf("buyers list: %s", body)
	}
	res, body = c.do("GET", "/api/files?kind=nope", nil)
	expect(t, res, 400, body)

	// update (full replace, version bump)
	res, body = c.do("PUT", "/api/files/"+id, map[string]any{
		"version": 1, "kind": "buyers", "customer": "رضا احمدی", "city": "تهران",
	})
	expect(t, res, 200, body)
	updated := asMap(t, body)
	if updated["version"].(float64) != 2 || updated["customer"] != "رضا احمدی" || updated["city"] != "تهران" {
		t.Fatalf("updated = %v", updated)
	}
	if _, kept := updated["budgetFrom"]; kept {
		t.Fatal("PUT is a full replace: omitted fields must be gone")
	}
	if updated["createdAt"] != created["createdAt"] {
		t.Fatal("createdAt must not change on update")
	}

	// delete is hard, then 404
	res, body = c.do("DELETE", "/api/files/"+id, nil)
	expect(t, res, 204, body)
	res, body = c.do("GET", "/api/files", nil)
	if len(asMap(t, body)["files"].([]any)) != 0 {
		t.Fatalf("file still listed: %s", body)
	}
	res, body = c.do("DELETE", "/api/files/"+id, nil)
	expect(t, res, 404, body)
	res, body = c.do("PUT", "/api/files/"+id, map[string]any{"version": 2, "customer": "x"})
	expect(t, res, 404, body)
	if errorCode(t, body) != "not_found" {
		t.Fatal(string(body))
	}
}

func TestStaleVersionReturns409WithCurrentFile(t *testing.T) {
	e := newEnv(t)
	a := loggedIn(t, e, "ali")
	b := loggedIn(t, e, "reza")

	_, body := a.do("POST", "/api/files", map[string]any{"kind": "vip", "customer": "اول"})
	id := asMap(t, body)["id"].(string)

	// Both experts opened version 1; reza saves first.
	res, body := b.do("PUT", "/api/files/"+id, map[string]any{"version": 1, "customer": "ویرایش رضا"})
	expect(t, res, 200, body)

	res, body = a.do("PUT", "/api/files/"+id, map[string]any{"version": 1, "customer": "ویرایش علی"})
	expect(t, res, 409, body)
	got := asMap(t, body)
	if errorCode(t, body) != "version_conflict" {
		t.Fatalf("body %s", body)
	}
	current := got["current"].(map[string]any)
	if current["customer"] != "ویرایش رضا" || current["version"].(float64) != 2 {
		t.Fatalf("current = %v", current)
	}
	if by := current["updatedBy"].(map[string]any); by["displayName"] != "reza" {
		t.Fatalf("updatedBy = %v", by)
	}
	// Reza's data was not overwritten.
	_, body = a.do("GET", "/api/files", nil)
	if f := asMap(t, body)["files"].([]any)[0].(map[string]any); f["customer"] != "ویرایش رضا" {
		t.Fatalf("stale write won: %v", f)
	}
}

func TestFileValidation(t *testing.T) {
	e := newEnv(t)
	c := loggedIn(t, e, "ali")

	cases := []struct {
		name string
		body map[string]any
	}{
		{"missing kind", map[string]any{"customer": "x"}},
		{"bad kind", map[string]any{"kind": "other", "customer": "x"}},
		{"missing customer", map[string]any{"kind": "buyers"}},
		{"blank customer", map[string]any{"kind": "buyers", "customer": "   "}},
		{"non-string customer", map[string]any{"kind": "buyers", "customer": 5}},
		{"bad id", map[string]any{"kind": "buyers", "customer": "x", "id": "../etc"}},
		{"bad createdAt", map[string]any{"kind": "buyers", "customer": "x", "createdAt": "yesterday"}},
	}
	for _, tc := range cases {
		res, body := c.do("POST", "/api/files", tc.body)
		if res.StatusCode != 400 || errorCode(t, body) != "validation_error" {
			t.Errorf("%s: status %d body %s", tc.name, res.StatusCode, body)
		}
	}

	_, body := c.do("POST", "/api/files", map[string]any{"kind": "buyers", "customer": "ok"})
	id := asMap(t, body)["id"].(string)
	for _, bad := range []map[string]any{
		{"customer": "x"},                              // no version
		{"version": 0, "customer": "x"},                // invalid version
		{"version": "1", "customer": "x"},              // wrong type
		{"version": 1, "customer": ""},                 // empty customer
		{"version": 1, "customer": "x", "kind": "vip"}, // kind is immutable
	} {
		res, body := c.do("PUT", "/api/files/"+id, bad)
		if res.StatusCode != 400 || errorCode(t, body) != "validation_error" {
			t.Errorf("PUT %v: status %d body %s", bad, res.StatusCode, body)
		}
	}
}

func TestBodyRules(t *testing.T) {
	e := newEnv(t)
	c := loggedIn(t, e, "ali")

	post := func(contentType string, body []byte) (*http.Response, []byte) {
		req, _ := http.NewRequest("POST", e.server.URL+"/api/files", bytes.NewReader(body))
		req.Header.Set("Content-Type", contentType)
		res, err := c.c.Do(req)
		must(t, err)
		defer res.Body.Close()
		data, _ := io.ReadAll(res.Body)
		return res, data
	}
	res, body := post("text/plain", []byte(`{"kind":"buyers","customer":"x"}`))
	expect(t, res, 400, body)
	res, body = post("application/json", []byte(`{broken`))
	expect(t, res, 400, body)
	big, _ := json.Marshal(map[string]any{"kind": "buyers", "customer": "x", "notes": strings.Repeat("a", 130<<10)})
	res, body = post("application/json", big)
	expect(t, res, 413, body)
	if errorCode(t, body) != "body_too_large" {
		t.Fatal(string(body))
	}
}

func TestUnknownFieldsAreStoredAndServerFieldsIgnored(t *testing.T) {
	e := newEnv(t)
	c := loggedIn(t, e, "ali")

	_, body := c.do("POST", "/api/files", map[string]any{
		"kind": "sellers", "customer": "x",
		"brandNewField": map[string]any{"nested": []int{1, 2, 3}},
		"version":       99, "createdBy": map[string]any{"id": 777, "displayName": "hacker"},
		"updatedBy": "x", "updatedAt": "2001-01-01T00:00:00.000Z",
	})
	got := asMap(t, body)
	if nested := got["brandNewField"].(map[string]any)["nested"].([]any); len(nested) != 3 {
		t.Fatalf("unknown field not preserved: %v", got)
	}
	if got["version"].(float64) != 1 || got["createdBy"].(map[string]any)["displayName"] != "ali" || got["updatedAt"] == "2001-01-01T00:00:00.000Z" {
		t.Fatalf("client set server-owned fields: %v", got)
	}
	var raw string
	must(t, e.db.QueryRow("SELECT data FROM files").Scan(&raw))
	for _, key := range []string{"version", "createdBy", "updatedBy", "updatedAt", "createdAt", "id", "kind"} {
		if strings.Contains(raw, `"`+key+`"`) {
			t.Errorf("reserved key %q stored inside data: %s", key, raw)
		}
	}
}

func TestClientCanKeepIdAndCreatedAtOnCreate(t *testing.T) {
	e := newEnv(t)
	c := loggedIn(t, e, "ali")
	payload := map[string]any{
		"id": "11111111-2222-4333-8444-555555555555", "kind": "buyers", "customer": "x",
		"createdAt": "2026-01-05T08:30:00.123Z",
	}
	res, body := c.do("POST", "/api/files", payload)
	expect(t, res, 201, body)
	got := asMap(t, body)
	if got["id"] != payload["id"] || got["createdAt"] != "2026-01-05T08:30:00.123Z" {
		t.Fatalf("id/createdAt not kept: %v", got)
	}

	// Posting the same id again is a clear conflict that returns the stored file (idempotent migration).
	res, body = c.do("POST", "/api/files", payload)
	expect(t, res, 409, body)
	if errorCode(t, body) != "already_exists" || asMap(t, body)["current"].(map[string]any)["id"] != payload["id"] {
		t.Fatalf("body %s", body)
	}
}

func TestExpertBSeesFilesOfExpertA(t *testing.T) {
	e := newEnv(t)
	a := loggedIn(t, e, "ali")
	b := loggedIn(t, e, "reza")

	_, body := a.do("POST", "/api/files", map[string]any{"kind": "sellers", "customer": "فروشنده علی"})
	id := asMap(t, body)["id"].(string)

	_, body = b.do("GET", "/api/files", nil)
	files := asMap(t, body)["files"].([]any)
	if len(files) != 1 || files[0].(map[string]any)["id"] != id {
		t.Fatalf("B does not see A's file: %s", body)
	}

	// and B can delete it for everyone
	res, body := b.do("DELETE", "/api/files/"+id, nil)
	expect(t, res, 204, body)
	_, body = a.do("GET", "/api/files", nil)
	if len(asMap(t, body)["files"].([]any)) != 0 {
		t.Fatalf("delete not shared: %s", body)
	}
}

func TestLoginRateLimitPerIPAndUsername(t *testing.T) {
	e := newEnv(t)
	e.addUser("ali", "password-1", "")
	e.addUser("reza", "password-1", "")
	c := e.newClient()

	for i := 0; i < 5; i++ {
		res, body := c.do("POST", "/api/login", map[string]string{"username": "ali", "password": "wrong-pass"})
		expect(t, res, 401, body)
	}
	// 6th attempt is blocked, even with the right password.
	res, body := c.do("POST", "/api/login", map[string]string{"username": "ali", "password": "password-1"})
	expect(t, res, 429, body)
	if errorCode(t, body) != "too_many_attempts" || res.Header.Get("Retry-After") == "" {
		t.Fatalf("body %s", body)
	}
	// Another username from the same IP is not affected.
	res, body = c.do("POST", "/api/login", map[string]string{"username": "reza", "password": "password-1"})
	expect(t, res, 200, body)
}

func TestSuccessfulLoginResetsFailureCount(t *testing.T) {
	e := newEnv(t)
	e.addUser("ali", "password-1", "")
	c := e.newClient()
	for i := 0; i < 4; i++ {
		c.do("POST", "/api/login", map[string]string{"username": "ali", "password": "wrong-pass"})
	}
	res, body := c.do("POST", "/api/login", map[string]string{"username": "ali", "password": "password-1"})
	expect(t, res, 200, body)
	for i := 0; i < 4; i++ {
		res, body = c.do("POST", "/api/login", map[string]string{"username": "ali", "password": "wrong-pass"})
		expect(t, res, 401, body)
	}
}

func TestApiHeaders(t *testing.T) {
	e := newEnv(t)
	res, _ := e.newClient().do("GET", "/api/health", nil)
	if res.Header.Get("X-Content-Type-Options") != "nosniff" || res.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("headers: %v", res.Header)
	}
}

func TestStaticFilesAndSPAFallback(t *testing.T) {
	e := newEnv(t)
	c := e.newClient()

	for _, path := range []string{"/", "/settings/anything", "/index.html", "/../../etc/passwd"} {
		res, body := c.do("GET", path, nil)
		if res.StatusCode != 200 || !strings.Contains(string(body), "<html>app</html>") {
			t.Errorf("%s: status %d body %q", path, res.StatusCode, body)
		}
	}
	res, body := c.do("GET", "/assets/app-abc.js", nil)
	expect(t, res, 200, body)
	if string(body) != "console.log(1)" || !strings.Contains(res.Header.Get("Cache-Control"), "immutable") {
		t.Fatalf("asset: %q %v", body, res.Header)
	}
	res, body = c.do("GET", "/", nil)
	if res.Header.Get("Cache-Control") != "no-cache" {
		t.Fatalf("index must not be cached: %v", res.Header)
	}
	// unknown API paths are JSON 404s, never the HTML app
	res, body = c.do("GET", "/api/nope", nil)
	expect(t, res, 404, body)
	if errorCode(t, body) != "not_found" {
		t.Fatal(string(body))
	}
}

func TestDeletingUserKeepsFilesAndEndsSessions(t *testing.T) {
	e := newEnv(t)
	a := loggedIn(t, e, "ali")
	_, body := a.do("POST", "/api/files", map[string]any{"kind": "buyers", "customer": "x"})
	id := asMap(t, body)["id"].(string)

	must(t, e.db.DeleteUser(context.Background(), "ali"))
	res, body := a.do("GET", "/api/me", nil)
	expect(t, res, 401, body)

	b := loggedIn(t, e, "reza")
	_, body = b.do("GET", "/api/files", nil)
	files := asMap(t, body)["files"].([]any)
	if len(files) != 1 || files[0].(map[string]any)["id"] != id || files[0].(map[string]any)["createdBy"] != nil {
		t.Fatalf("file must survive with createdBy=null: %s", body)
	}
}

func TestPasswordChangeSignsOutOldSessions(t *testing.T) {
	e := newEnv(t)
	c := loggedIn(t, e, "ali")
	hash, _ := auth.HashPassword("another-pass-2", bcrypt.MinCost)
	must(t, e.db.SetPassword(context.Background(), "ali", hash))
	res, body := c.do("GET", "/api/me", nil)
	expect(t, res, 401, body)
	if r := c.login("ali", "password-1"); r.StatusCode != 401 {
		t.Fatal("old password must stop working")
	}
	if r := c.login("ali", "another-pass-2"); r.StatusCode != 200 {
		t.Fatal("new password must work")
	}
}

func TestUsernamesAreCaseInsensitiveAndUnique(t *testing.T) {
	e := newEnv(t)
	e.addUser("Ali", "password-1", "")
	_, err := e.db.CreateUser(context.Background(), "ali", "hash", "")
	if err != db.ErrExists {
		t.Fatalf("err = %v, want ErrExists", err)
	}
}

func TestPasswordRules(t *testing.T) {
	if auth.ValidatePassword("short") == nil {
		t.Error("7 chars or fewer must be rejected")
	}
	if auth.ValidatePassword("12345678") != nil {
		t.Error("8 chars must be accepted")
	}
	if auth.ValidatePassword(strings.Repeat("a", 73)) == nil {
		t.Error("more than 72 bytes must be rejected (bcrypt truncates)")
	}
}

func TestBackupIsReadable(t *testing.T) {
	e := newEnv(t)
	c := loggedIn(t, e, "ali")
	c.do("POST", "/api/files", map[string]any{"kind": "buyers", "customer": "x"})

	dest := filepath.Join(t.TempDir(), "backup.db")
	must(t, e.db.BackupTo(context.Background(), dest))
	if e.db.BackupTo(context.Background(), dest) == nil {
		t.Fatal("must not overwrite an existing backup")
	}
	if info, err := os.Stat(dest); err != nil || info.Mode().Perm() != 0o600 {
		t.Fatalf("backup permissions = %v, want 0600", info.Mode().Perm())
	}
	copyDB, err := db.Open(dest)
	must(t, err)
	defer copyDB.Close()
	files, err := copyDB.ListFiles(context.Background(), "")
	must(t, err)
	if len(files) != 1 || files[0].Data["customer"] == nil {
		t.Fatalf("backup content: %+v", files)
	}
}

func TestOptimisticLockUnderConcurrentWrites(t *testing.T) {
	e := newEnv(t)
	c := loggedIn(t, e, "ali")
	_, body := c.do("POST", "/api/files", map[string]any{"kind": "buyers", "customer": "x"})
	id := asMap(t, body)["id"].(string)

	const writers = 8
	results := make(chan int, writers)
	for i := 0; i < writers; i++ {
		go func() {
			res, _ := c.do("PUT", "/api/files/"+id, map[string]any{"version": 1, "customer": "y"})
			results <- res.StatusCode
		}()
	}
	ok, conflicts := 0, 0
	for i := 0; i < writers; i++ {
		switch <-results {
		case 200:
			ok++
		case 409:
			conflicts++
		}
	}
	if ok != 1 || conflicts != writers-1 {
		t.Fatalf("200s=%d 409s=%d, want exactly one winner", ok, conflicts)
	}
}

func TestBootstrapUsers(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	logs := []string{}
	logf := func(format string, args ...any) { logs = append(logs, fmt.Sprintf(format, args...)) }

	spec := "ali|password-ali|علی ; reza|password-reza|;; sara|password-sara"
	must(t, bootstrapUsers(ctx, e.db, spec, false, bcrypt.MinCost, logf))
	users, err := e.db.ListUsers(ctx)
	must(t, err)
	if len(users) != 3 || users[0].Username != "ali" || users[0].DisplayName != "علی" || users[1].DisplayName != "" {
		t.Fatalf("users = %+v", users)
	}
	for _, line := range logs {
		if strings.Contains(line, "password-") {
			t.Fatalf("a password was logged: %q", line)
		}
	}
	if r := e.newClient().login("ali", "password-ali"); r.StatusCode != 200 {
		t.Fatalf("bootstrapped user cannot log in: %d", r.StatusCode)
	}

	// A restart with the same env must not touch existing users, even if the env password changed.
	must(t, bootstrapUsers(ctx, e.db, "ali|different-pass-1|Other", false, bcrypt.MinCost, logf))
	if r := e.newClient().login("ali", "password-ali"); r.StatusCode != 200 {
		t.Fatal("existing user must keep the old password without reset")
	}
	// With reset the password is replaced.
	must(t, bootstrapUsers(ctx, e.db, "ali|different-pass-1", true, bcrypt.MinCost, logf))
	if r := e.newClient().login("ali", "password-ali"); r.StatusCode != 401 {
		t.Fatal("old password must stop working after reset")
	}
	if r := e.newClient().login("ali", "different-pass-1"); r.StatusCode != 200 {
		t.Fatal("new password must work after reset")
	}
}

func TestBootstrapUsersRejectsBadEntries(t *testing.T) {
	e := newEnv(t)
	for _, spec := range []string{"ali", "ab|password-1", "ali|short", "bad name|password-1", "ali|" + strings.Repeat("x", 80)} {
		err := bootstrapUsers(context.Background(), e.db, spec, false, bcrypt.MinCost, func(string, ...any) {})
		if err == nil {
			t.Errorf("spec %q must be rejected", spec)
		} else if strings.Contains(err.Error(), "password-1") || strings.Contains(err.Error(), "short") && strings.Contains(spec, "|short") && strings.Contains(err.Error(), "|short") {
			t.Errorf("error leaks the password: %v", err)
		}
	}
	users, _ := e.db.ListUsers(context.Background())
	if len(users) != 0 {
		t.Fatalf("no user may be created from invalid specs: %+v", users)
	}
}
