import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { createSessionToken, readSessionToken } from "../server/session.ts";
import { MemoryStore } from "../server/store.ts";

const SECRET = "test-secret";

async function startServer() {
  const store = new MemoryStore();
  const app = express();
  app.use("/api", createApi({
    store, sessionSecret: SECRET, secureCookies: false, googleClientId: "client", devLogin: false,
    verifyGoogle: async (c) => (c.startsWith("good-") ? { sub: c.slice(5), name: "Sam", email: `${c}@example.com` } : null),
  }));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  return { store, base, close: () => server.close() };
}

function client(base: string) {
  let cookie = "";
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = { "x-yoku": "1" }) => {
    const res = await fetch(base + path, {
      method, headers: { ...headers, ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

test("session tokens are signed and expire", () => {
  const t = createSessionToken("u1", SECRET, 1000);
  assert.equal(readSessionToken(t, SECRET, 2000), "u1");
  assert.equal(readSessionToken(t, "other", 2000), null);
  assert.equal(readSessionToken(t.slice(0, -2) + "xx", SECRET, 2000), null);
  assert.equal(readSessionToken(t, SECRET, 1000 + 181 * 86_400_000), null);
});

test("sign in, read me, and data is scoped to the signed-in user", async () => {
  const s = await startServer();
  try {
    const a = client(s.base);
    assert.equal((await a("GET", "/me")).status, 401);
    assert.equal((await a("POST", "/auth/google", { credential: "bad" })).status, 401);
    assert.equal((await a("POST", "/auth/google", { credential: "good-alice" })).status, 200);
    const me = await a("GET", "/me");
    assert.equal(me.status, 200);
    assert.equal(me.body.user.id, "alice");
    assert.equal(me.body.settings.dayStartHour, 3);

    const g = await a("POST", "/groups", { side: "personal", name: "Rock climbing", colour: "fitness" });
    assert.equal(g.status, 201);
    const t = await a("POST", "/tasks", { side: "personal", groupId: g.body.id, name: " 5-minute  hang ", level: 0, frequency: "daily" });
    assert.equal(t.status, 201);
    assert.equal(t.body.name, "5-minute hang");

    // Bob can't see or edit Alice's task
    const b = client(s.base);
    await b("POST", "/auth/google", { credential: "good-bob" });
    assert.deepEqual((await b("GET", "/tasks")).body, []);
    assert.equal((await b("PUT", `/tasks/${t.body.id}`, { name: "hacked" })).status, 404);
    assert.ok([...s.store.data.keys()].every((k) => k.startsWith("users/alice") || k.startsWith("users/bob")));
  } finally {
    s.close();
  }
});

test("writes without the app header are refused, and bad input is rejected", async () => {
  const s = await startServer();
  try {
    const a = client(s.base);
    await a("POST", "/auth/google", { credential: "good-carol" });
    assert.equal((await a("PUT", "/settings", { sound: false }, {})).status, 403);
    assert.equal((await a("PUT", "/settings", { sound: "yes" })).status, 400);
    assert.equal((await a("PUT", "/settings", { isAdmin: true })).status, 400);
    const ok = await a("PUT", "/settings", { goalEnabled: false, payCapCents: 8000 });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.goalEnabled, false);
    assert.equal(ok.body.payCapCents, 8000);
    assert.equal((await a("POST", "/tasks", { side: "personal", groupId: "nope-nope", name: "x", level: 9, frequency: "daily" })).status, 400);
  } finally {
    s.close();
  }
});

test("Google redirect sign-in (Home Screen app)", async () => {
  const { base, close } = await startServer();
  try {
    const post = (form: Record<string, string>, cookie = "") => fetch(base + "/auth/google/redirect", {
      method: "POST", redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded", ...(cookie ? { cookie } : {}) },
      body: new URLSearchParams(form).toString(),
    });
    let r = await post({ credential: "bad" });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/?signin=failed");
    r = await post({ credential: "good-dana", g_csrf_token: "x" }, "g_csrf_token=y");
    assert.equal(r.headers.get("location"), "/?signin=failed", "double-submit cookie must match");
    r = await post({ credential: "good-dana", g_csrf_token: "x" }, "g_csrf_token=x");
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/");
    const cookie = r.headers.get("set-cookie")!.split(";")[0];
    const me = await fetch(base + "/me", { headers: { cookie } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).user.email, "good-dana@example.com");
  } finally { close(); }
});
