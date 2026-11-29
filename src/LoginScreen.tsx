/**
 * Screens shown before the workspace: login, "checking session" and "server unreachable".
 * Persian, RTL, inputs at 16px and 50px tall (touch friendly); styles live in auth.css.
 */
import { useState, type FormEvent } from "react";
import { errorText } from "./lib/api";
import "./auth.css";

export function LoginScreen({ onSubmit }: { onSubmit: (username: string, password: string) => Promise<void> }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!username.trim() || !password) {
      setError("نام کاربری و رمز را وارد کنید");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit(username.trim(), password);
    } catch (failure) {
      setError(errorText(failure, "ورود انجام نشد. دوباره تلاش کنید"));
      setBusy(false);
    }
  };

  return (
    <div className="app-shell" dir="rtl">
      <main className="login-page">
        <form className="login-card" onSubmit={submit} noValidate>
          <h1>ورود کارشناسان</h1>
          <p>برای دیدن پرونده‌های مشترک وارد شوید.</p>
          <label className="field">
            <span>نام کاربری</span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              dir="ltr"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
            />
          </label>
          <label className="field">
            <span>رمز عبور</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              dir="ltr"
              autoComplete="current-password"
              enterKeyHint="go"
            />
          </label>
          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "در حال ورود…" : "ورود"}
          </button>
        </form>
      </main>
    </div>
  );
}

/** Shown while the first "who am I" request is running. */
export function BootScreen() {
  return (
    <div className="app-shell" dir="rtl">
      <main className="login-page">
        <p className="status-text">در حال بارگذاری…</p>
      </main>
    </div>
  );
}

/** The server could not be reached (before login). */
export function ServerUnreachable({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="app-shell" dir="rtl">
      <main className="login-page">
        <ConnectionProblem onRetry={onRetry} />
      </main>
    </div>
  );
}

/** Inline block used whenever the list could not be loaded at all. */
export function ConnectionProblem({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="login-card status-card" role="alert">
      <h1>ارتباط با سرور برقرار نیست</h1>
      <p>اینترنت را بررسی کنید و دوباره تلاش کنید.</p>
      <button className="primary-button" onClick={onRetry}>
        تلاش دوباره
      </button>
    </div>
  );
}
