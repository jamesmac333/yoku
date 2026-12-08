// Usuals: tasks put in your morning pick for you on chosen days, with energy and a 5-day suggestion
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { MemoryStore } from "../server/store.ts";

function harness(start: string, slow = 0) {
  let now = new Date(start);
  const app = express();
  // A slow store acts like Firestore over the network: every read and write takes a moment
  const mem = new MemoryStore();
  const store = slow ? new Proxy(mem, { get(t, k) {
    const f = (t as unknown as Record<string | symbol, unknown>)[k];
    return typeof f === "function" ? async (...a: unknown[]) => { await new Promise((r) => setTimeout(r, slow)); return (f as (...x: unknown[]) => unknown).apply(t, a); } : f;
  } }) : mem;
  app.use("/api", createApi({
    store, sessionSecret: "s", secureCookies: false, googleClientId: "c", devLogin: false,
    verifyGoogle: async (c) => ({ sub: c, name: "James", email: "j@example.com" }), now: () => now,
  }));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  let cookie = "";
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "x-yoku": "1", cookie, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  return { call, store, setNow: (d: string) => { now = new Date(d); }, close: () => server.close() };
}
const step = (name: string, level: number) => ({ name, level, frequency: "daily", preferredDay: null });


/** Set up with Vitamins (usual every day, tough days too), Dishes (usual on weekdays), Gym (not a usual) */
async function setUp(h: ReturnType<typeof harness>, who: string) {
  await h.call("POST", "/auth/google", { credential: who });
  await h.call("POST", "/onboarding", {
    personalOn: true, householdOn: true, money: {},
    themes: [{ name: "Health", colour: "fitness", steps: [step("Vitamins", 0), step("Gym", 2)] }],
    chores: [{ category: "Kitchen", colour: "cooking", ...step("Dishes", 1) }],
  });
  const tasks = (await h.call("GET", "/tasks")).body as { id: string; name: string }[];
  const id = Object.fromEntries(tasks.map((t) => [t.name, t.id]));
  await h.call("PUT", `/tasks/${id.Vitamins}`, { usualDays: [0, 1, 2, 3, 4, 5, 6], usualTough: true });
  await h.call("PUT", `/tasks/${id.Dishes}`, { usualDays: [1, 2, 3, 4, 5] });
  return id;
}
const names = (t: { pack: { items: { name: string }[] } }) => t.pack.items.map((i) => i.name).sort();

test("usuals are in the morning pick on their days, not confirmed, and only once", async () => {
  const h = harness("2026-12-08T20:00:00Z"); // Wednesday 9 Dec in NZ
  try {
    await setUp(h, "u1");
    h.setNow("2026-12-09T20:00:00Z"); // Thursday: a fresh day
    const t = (await h.call("GET", "/today")).body;
    assert.deepEqual(names(t), ["Dishes", "Vitamins"]);
    assert.equal(t.pack.confirmed, false);
    assert.ok(t.pack.items.every((i: { usual?: boolean }) => i.usual));
    // Looking again doesn't add them twice
    assert.equal((await h.call("GET", "/today")).body.pack.items.length, 2);
    // Saturday: no Dishes
    h.setNow("2026-12-11T20:00:00Z");
    assert.deepEqual(names((await h.call("GET", "/today")).body), ["Vitamins"]);
  } finally { h.close(); }
});

test("feeling low keeps only tough-day usuals; back to steady brings the rest, except ones you took out", async () => {
  const h = harness("2026-12-08T20:00:00Z");
  try {
    const id = await setUp(h, "u2");
    h.setNow("2026-12-09T20:00:00Z");
    await h.call("GET", "/today");
    let t = (await h.call("PUT", "/today/energy", { energy: "low" })).body;
    assert.deepEqual(names(t), ["Vitamins"]);
    t = (await h.call("PUT", "/today/energy", { energy: "steady" })).body;
    assert.deepEqual(names(t), ["Dishes", "Vitamins"]);
    // Take Dishes out yourself: it stays out through energy changes
    const dishes = t.pack.items.find((i: { name: string }) => i.name === "Dishes");
    await h.call("DELETE", `/today/items/${dishes.id}`);
    await h.call("PUT", "/today/energy", { energy: "low" });
    t = (await h.call("PUT", "/today/energy", { energy: "bright" })).body;
    assert.deepEqual(names(t), ["Vitamins"]);
    // A task you picked yourself isn't touched by energy
    await h.call("POST", "/today/items", { items: [{ taskId: id.Gym }] });
    t = (await h.call("PUT", "/today/energy", { energy: "low" })).body;
    assert.deepEqual(names(t), ["Gym", "Vitamins"]);
    // Once confirmed, energy changes nothing in the pack
    await h.call("POST", "/today/confirm");
    t = (await h.call("PUT", "/today/energy", { energy: "steady" })).body;
    assert.deepEqual(names(t), ["Gym", "Vitamins"]);
  } finally { h.close(); }
});

test("picked 5 days running: asked once; saying no means never again", async () => {
  const h = harness("2026-12-02T20:00:00Z");
  try {
    const id = await setUp(h, "u3");
    for (let d = 3; d <= 7; d++) {
      h.setNow(`2026-12-0${d}T20:00:00Z`);
      await h.call("POST", "/today/items", { items: [{ taskId: id.Gym }] });
      await h.call("POST", "/today/confirm");
      assert.equal((await h.call("GET", "/today")).body.usualSuggestion ?? null, null, `day ${d}`);
    }
    h.setNow("2026-12-08T20:00:00Z");
    assert.deepEqual((await h.call("GET", "/today")).body.usualSuggestion, { taskId: id.Gym, name: "Gym" });
    // No thanks
    await h.call("PUT", `/tasks/${id.Gym}`, { usualDeclined: true });
    assert.equal((await h.call("GET", "/today")).body.usualSuggestion ?? null, null);
    h.setNow("2026-12-09T20:00:00Z");
    await h.call("POST", "/today/items", { items: [{ taskId: id.Gym }] });
    assert.equal((await h.call("GET", "/today")).body.usualSuggestion ?? null, null);
  } finally { h.close(); }
});

test("usual days are checked", async () => {
  const h = harness("2026-12-08T20:00:00Z");
  try {
    const id = await setUp(h, "u4");
    for (const bad of [[7], [1, 1], ["1"], "weekdays", [1.5], [0, 1, 2, 3, 4, 5, 6, 0]]) {
      assert.equal((await h.call("PUT", `/tasks/${id.Gym}`, { usualDays: bad })).status, 400, JSON.stringify(bad));
    }
    const ok = await h.call("PUT", `/tasks/${id.Gym}`, { usualDays: [5, 1, 3] });
    assert.deepEqual(ok.body.usualDays, [1, 3, 5]);
  } finally { h.close(); }
});
