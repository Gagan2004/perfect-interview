function resolveApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured !== undefined) {
    return configured === "/" ? "" : configured.replace(/\/+$/, "");
  }
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    return "";
  }
  return "http://localhost:4000";
}

const API_BASE = resolveApiBase();

const TOKEN_STORAGE_KEY = "trao_auth_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage restriction
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string
  ) {
    super(message);
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  if (response.status === 204) {
    return {} as T;
  }

  const text = await response.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new ApiError("Unexpected response from server.", response.status, "INVALID_RESPONSE");
  }

  if (!response.ok) {
    const errObj = json.error as { code?: string; message?: string } | undefined;
    const code = errObj?.code ?? `HTTP_${response.status}`;
    const message = errObj?.message ?? `Request failed with status ${response.status}`;
    if (response.status === 401) {
      setStoredToken(null);
    }
    throw new ApiError(message, response.status, code);
  }

  return json as T;
}

export function getStreamUrl(kitId: string): string {
  const token = getStoredToken();
  const base = `${API_BASE}/api/kits/${encodeURIComponent(kitId)}/stream`;
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}
