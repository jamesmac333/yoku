// What matters most: the focus slider weights what pops earn, and keeps shop prices fair when it moves
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { MemoryStore } from "../server/store.ts";
import { FOCUS, pointsFor } from "../src/shared/rules.ts";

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


test("each focus weights personal and household points; Even is today's standard; one-offs stay plain", () => {
  const table = FOCUS.map((_, f) => [0, 1, 2, 3].map((l) => [pointsFor({ side: "personal", level: l as 0 }, f), pointsFor({ side: "household", level: l as 0 }, f)]));
  assert.deepEqual(table[2], [[10, 15], [20, 30], [35, 55], [50, 75]]); // Even: unchanged
  assert.deepEqual(table[4], [[5, 25], [10, 50], [20, 90], [25, 125]]); // Household first
  assert.deepEqual(table[0], [[15, 10], [30, 15], [55, 25], [75, 40]]); // Personal first
  for (const f of [0, 1, 2, 3, 4]) assert.equal(pointsFor({ side: "household", level: 1, oneOff: true }, f), 20);
  assert.equal(pointsFor({ side: "household", level: 1 }), 30); // no focus given: Even
});

test("changing focus changes what new pops earn, not old ones, and resets shop prices to match", async () => {
  const h = harness("2026-12-01T20:00:00Z");
  try {
    await h.call("POST", "/auth/google", { credential: "focus" });
    await h.call("POST", "/onboarding", {
      personalOn: true, householdOn: true, money: {},
      themes: [{ name: "Fit", colour: "fitness", steps: [step("Read", 1)] }],
      chores: [{ category: "Kitchen", colour: "cooking", ...step("Dishes", 1) }],
    });
    assert.equal((await h.call("GET", "/me")).body.settings.focus, 2);
    const ids = Object.fromEntries(((await h.call("GET", "/tasks")).body as { id: string; name: string }[]).map((t) => [t.name, t.id]));
    const popOn = async (date: string, names: string[]) => {
      h.setNow(`${date}T20:00:00Z`);
      const t = (await h.call("POST", "/today/items", { items: names.map((n) => ({ taskId: ids[n] })) })).body;
      for (const it of t.pack.items.filter((i: { completionId: string | null }) => !i.completionId)) await h.call("POST", `/today/items/${it.id}/pop`);
    };
    // A week at Even: Read 20 + Dishes 30 a day
    for (let d = 1; d <= 7; d++) await popOn(`2026-12-0${d}`, ["Read", "Dishes"]);
    const evenShop = (await h.call("GET", "/shop")).body;
    assert.equal(evenShop.balance, 7 * 50);
    const evenDay = evenShop.day;

    // Household first
    assert.equal((await h.call("PUT", "/settings", { focus: 4 })).status, 200);
    const after = (await h.call("GET", "/shop")).body;
    assert.equal(after.balance, 7 * 50, "points already earned don't change");
    // The usual day is worked out again at the new weights straight away: Read 10 + Dishes 50 = 60 on popped days
    assert.ok(after.day > evenDay, `${after.day} vs ${evenDay}`);
    await popOn("2026-12-08", ["Read", "Dishes"]);
    assert.equal((await h.call("GET", "/today")).body.pointsToday, 10 + 50);

    // Bad values are refused
    assert.equal((await h.call("PUT", "/settings", { focus: 7 })).status, 400);
    assert.equal((await h.call("PUT", "/settings", { focus: "4" })).status, 400);
  } finally { h.close(); }
});

test("setup saves the focus when both kinds of habit are on, and ignores it otherwise", async () => {
  const h = harness("2026-12-01T20:00:00Z");
  try {
    await h.call("POST", "/auth/google", { credential: "f1" });
    await h.call("POST", "/onboarding", { personalOn: true, householdOn: true, money: {}, focus: 4, themes: [], chores: [{ category: "Kitchen", colour: "cooking", ...step("Dishes", 1) }] });
    assert.equal((await h.call("GET", "/me")).body.settings.focus, 4);
    const h2 = harness("2026-12-01T20:00:00Z");
    try {
      await h2.call("POST", "/auth/google", { credential: "f2" });
      await h2.call("POST", "/onboarding", { personalOn: false, householdOn: true, money: {}, focus: 4, themes: [], chores: [{ category: "Kitchen", colour: "cooking", ...step("Dishes", 1) }] });
      assert.equal((await h2.call("GET", "/me")).body.settings.focus, 2);
    } finally { h2.close(); }
  } finally { h.close(); }
});
