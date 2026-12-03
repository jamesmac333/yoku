import type { Me, Settings } from "../shared/model.ts";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: { "x-yoku": "1", ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || "Something went wrong.", res.status, data.code);
  return data as T;
}

export const api = {
  config: () => call<{ googleClientId: string; devLogin: boolean }>("GET", "/config"),
  me: () => call<Me>("GET", "/me"),
  signInWithGoogle: (credential: string) => call<{ ok: true }>("POST", "/auth/google", { credential }),
  signInDev: () => call<{ ok: true }>("POST", "/auth/dev", {}),
  signOut: () => call<{ ok: true }>("POST", "/auth/signout", {}),
  updateSettings: (patch: Partial<Settings>) => call<Settings>("PUT", "/settings", patch),
};
