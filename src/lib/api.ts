/**
 * HTTP client for the Go API (same origin, session cookie). The only module that calls fetch.
 * The contract lives in backend-spec.md; the server stores unknown fields untouched, so a new
 * field in FileRecord needs no server change.
 */
import { normalizeRecord } from "./records";
import type { FileRecord } from "../types/file";

export interface ApiUser {
  id: number;
  username: string;
  displayName: string;
}

/** An error answered by the server (or `network` / status 0 when it could not be reached). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** On 409 the server sends the stored version of the file. */
  readonly current?: FileRecord;

  constructor(status: number, code: string, message: string, current?: FileRecord) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.current = current;
  }
}

let unauthorizedHandler: (() => void) | null = null;

/** Called whenever a protected request gets 401, so the app can go back to the login screen. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

const toRecord = (raw: unknown): FileRecord =>
  normalizeRecord(raw as Partial<FileRecord> & Pick<FileRecord, "id" | "kind">);

/** Body for POST/PUT: the record without fields that only the server may set. */
function toPayload(record: FileRecord): Record<string, unknown> {
  const { createdBy: _createdBy, updatedBy: _updatedBy, ...payload } = record;
  return payload;
}

function defaultMessage(status: number): string {
  if (status === 401) return "ابتدا وارد شوید";
  if (status >= 500) return "خطای سرور. کمی بعد دوباره تلاش کنید";
  return "درخواست انجام نشد";
}

interface RequestOptions {
  body?: unknown;
  /** 401 is a normal answer here (login, me): do not trigger the global sign-out. */
  expectUnauthorized?: boolean;
}

async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const hasBody = options.body !== undefined;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: hasBody ? { "Content-Type": "application/json" } : undefined,
      body: hasBody ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "network", "ارتباط با سرور برقرار نیست");
  }

  if (response.status === 204) return undefined as T;

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    /* not JSON (e.g. a proxy error page) */
  }

  if (response.ok) {
    // An HTML page with status 200 means the request never reached the API (wrong proxy/base).
    if (payload === null) throw new ApiError(response.status, "bad_response", "پاسخ سرور معتبر نیست");
    return payload as T;
  }

  if (response.status === 401 && !options.expectUnauthorized) unauthorizedHandler?.();
  const body = payload as { error?: { code?: string; message?: string }; current?: unknown } | null;
  throw new ApiError(
    response.status,
    body?.error?.code ?? "server_error",
    body?.error?.message ?? defaultMessage(response.status),
    body?.current ? toRecord(body.current) : undefined,
  );
}

/** Message to show in a toast: the server's Persian text for 4xx, otherwise the fallback. */
export function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === "network") return error.message;
    if (error.status >= 400 && error.status < 500) return error.message;
  }
  return fallback;
}

export async function login(username: string, password: string): Promise<ApiUser> {
  const result = await request<{ user: ApiUser }>("POST", "/api/login", {
    body: { username, password },
    expectUnauthorized: true,
  });
  return result.user;
}

export async function logout(): Promise<void> {
  await request<void>("POST", "/api/logout", { expectUnauthorized: true });
}

/** The signed-in user; rejects with ApiError 401 when there is no valid session. */
export async function me(): Promise<ApiUser> {
  const result = await request<{ user: ApiUser }>("GET", "/api/me", { expectUnauthorized: true });
  return result.user;
}

export async function listFiles(): Promise<FileRecord[]> {
  const result = await request<{ files: unknown[] }>("GET", "/api/files");
  return result.files.map(toRecord);
}

/** Creates a file; the client UUID and createdAt are kept, so a retry or migration is safe. */
export async function createFile(record: FileRecord): Promise<FileRecord> {
  return toRecord(await request<unknown>("POST", "/api/files", { body: toPayload(record) }));
}

/** Saves the whole record; `record.version` must be the version the user saw (409 otherwise). */
export async function updateFile(record: FileRecord): Promise<FileRecord> {
  const path = `/api/files/${encodeURIComponent(record.id)}`;
  return toRecord(await request<unknown>("PUT", path, { body: toPayload(record) }));
}

export async function deleteFile(id: string): Promise<void> {
  await request<void>("DELETE", `/api/files/${encodeURIComponent(id)}`);
}
