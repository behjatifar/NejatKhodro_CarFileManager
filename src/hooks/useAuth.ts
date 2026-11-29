/**
 * Session state of the app: asks the server who is signed in, and signs in and out.
 * A 401 on any protected request (see lib/api.ts) sends the app back to the login screen.
 */
import { useCallback, useEffect, useState } from "react";
import { ApiError, login, logout, me, setUnauthorizedHandler, type ApiUser } from "../lib/api";

export type AuthState =
  | { status: "checking" }
  | { status: "anonymous" }
  | { status: "unreachable" }
  | { status: "authenticated"; user: ApiUser };

export function useAuth() {
  const [state, setState] = useState<AuthState>({ status: "checking" });

  const check = useCallback(async () => {
    setState({ status: "checking" });
    try {
      setState({ status: "authenticated", user: await me() });
    } catch (error) {
      setState({ status: error instanceof ApiError && error.status === 401 ? "anonymous" : "unreachable" });
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => setState({ status: "anonymous" }));
    void check();
    return () => setUnauthorizedHandler(null);
  }, [check]);

  /** Rejects with the ApiError (wrong password, rate limit, network) so the form can show it. */
  const signIn = useCallback(async (username: string, password: string) => {
    setState({ status: "authenticated", user: await login(username, password) });
  }, []);

  /** Rejects when the server could not be reached, so a failed sign-out is never shown as done. */
  const signOut = useCallback(async () => {
    try {
      await logout();
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error; // 401 = already signed out
    }
    setState({ status: "anonymous" });
  }, []);

  return { state, signIn, signOut, retry: check };
}
