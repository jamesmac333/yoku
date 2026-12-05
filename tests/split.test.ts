// The points split: pick where your points come from; each side gets a fixed multiplier worked out from your mix
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { MemoryStore } from "../server/store.ts";
import { pointsFor, shareOf, weightsForSplit } from "../src/shared/rules.ts";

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


test("weights make a mix earn the split, keep the day's total, and stay within 0.2×–5×", () => {
  const mix = { personal: 60, household: 60 }; // 3 Medium a side
  const w = weightsForSplit(30, mix)!;
  assert.equal(shareOf(mix, w), 30);
  assert.equal(60 * w.personalX + 60 * w.householdX, 60 + 60 * 1.5); // same total as the standard
  assert.deepEqual(w, { personalX: 0.75, householdX: 1.75 });
  assert.equal(pointsFor({ side: "personal", level: 1 }, w), 15);
  assert.equal(pointsFor({ side: "household", level: 1 }, w), 35);
  assert.equal(pointsFor({ side: "household", level: 1, oneOff: true }, w), 20); // one-offs: plain
  assert.equal(pointsFor({ side: "household", level: 1 }), 30); // no split: the standard
  assert.equal(weightsForSplit(90, { personal: 1, household: 500 })!.personalX, 5); // capped
  assert.equal(weightsForSplit(50, { personal: 0, household: 60 }), null);
});

test("the side you put first never earns less per task than the other", () => {
  // 70% household, but you do far more household than personal: a pure split would make household jobs cheaper
  const w = weightsForSplit(30, { personal: 20, household: 200 })!;
  assert.ok(w.householdX >= w.personalX, JSON.stringify(w));
  assert.equal(w.householdX, w.personalX); // held level; you earn more than 70% from household
  assert.ok(shareOf({ personal: 20, household: 200 }, w) < 30);
  // Same the other way round
  const p = weightsForSplit(80, { personal: 300, household: 20 })!;
  assert.ok(p.personalX >= p.householdX);
  // Where the split already favours your priority, it applies as normal
  const n = weightsForSplit(30, { personal: 60, household: 60 })!;
  assert.ok(n.householdX > n.personalX);
  assert.equal(shareOf({ personal: 60, household: 60 }, n), 30);
});

/** Signed in and set up with Read (personal, Medium) and Dishes (household, Medium) */
async function setUp(h: ReturnType<typeof harness>, who: string, split?: number) {
  await h.call("POST", "/auth/google", { credential: who });
  await h.call("POST", "/onboarding", {
    personalOn: true, householdOn: true, money: {}, ...(split ? { split } : {}),
    themes: [{ name: "Fit", colour: "fitness", steps: [step("Read", 1)] }],
    chores: [{ category: "Kitchen", colour: "cooking", ...step("Dishes", 1) }],
  });
  const ids = Object.fromEntries(((await h.call("GET", "/tasks")).body as { id: string; name: string }[]).map((t) => [t.name, t.id]));
  const popOn = async (date: string, names: string[]) => {
    h.setNow(`${date}T20:00:00Z`);
    const t = (await h.call("POST", "/today/items", { items: names.map((n) => ({ taskId: ids[n] })) })).body;
    for (const it of t.pack.items.filter((i: { completionId: string | null }) => !i.completionId)) await h.call("POST", `/today/items/${it.id}/pop`);
  };
  return { popOn };
}

test("setting a split: values fixed from your mix, earned points kept, prices reset, bad splits refused", async () => {
  const h = harness("2026-12-01T20:00:00Z");
  try {
    const { popOn } = await setUp(h, "s1");
    for (let d = 1; d <= 8; d++) await popOn(`2026-12-0${d}`, ["Read", "Dishes"]);
    const before = (await h.call("GET", "/shop")).body;
    // No split yet: Settings shows what you earn now (20 vs 30 → 40%)
    assert.deepEqual((await h.call("GET", "/split")).body, { split: 40, set: false, personalX: 1, householdX: 1.5, estimate: false, mix: { personal: 160, household: 160 } });

    const set = await h.call("PUT", "/split", { split: 20 });
    assert.equal(set.status, 200, JSON.stringify(set.body));
    assert.deepEqual(set.body, { split: 20, set: true, personalX: 0.5, householdX: 2, estimate: false, mix: { personal: 160, household: 160 } });
    const after = (await h.call("GET", "/shop")).body;
    assert.equal(after.balance, before.balance, "points already earned keep their value");
    assert.equal(after.day, before.day, "same total a day, so the usual day holds");
    await popOn("2026-12-09", ["Read", "Dishes"]);
    assert.equal((await h.call("GET", "/today")).body.pointsToday, 10 + 40);

    for (const bad of [5, 0, 100, 95, 35, "20", null]) assert.equal((await h.call("PUT", "/split", { split: bad })).status, 400, String(bad));
  } finally { h.close(); }
});

test("a new user's split is a guess from their tasks, checked after the first week", async () => {
  const h = harness("2026-12-01T20:00:00Z");
  try {
    const { popOn } = await setUp(h, "s2", 30);
    const view = (await h.call("GET", "/split")).body;
    assert.equal(view.split, 30); assert.equal(view.estimate, true);
    // Days 1–6: no check yet
    for (let d = 1; d <= 6; d++) await popOn(`2026-12-0${d}`, ["Read", "Dishes", "Dishes"]);
    assert.equal((await h.call("GET", "/today")).body.splitCheck ?? null, null);
    // A week on: the check, with values from real pops (double the Dishes the guess assumed)
    h.setNow("2026-12-08T20:00:00Z");
    const check = (await h.call("GET", "/today")).body.splitCheck;
    assert.equal(check.reason, "first-week");
    assert.equal(check.split, 30);
    const real = weightsForSplit(30, { personal: 6 * 20, household: 12 * 20 })!;
    assert.deepEqual({ personalX: check.personalX, householdX: check.householdX }, real);
    // Accept: values change, no more first-week check
    const s = (await h.call("POST", "/split/check", { accept: true })).body;
    assert.equal(s.householdX, check.householdX); assert.equal(s.splitEstimate, false);
    assert.equal((await h.call("GET", "/today")).body.splitCheck ?? null, null);
  } finally { h.close(); }
});

test("monthly: only asks when what you earn drifts 10% or more; keeping your values waits another month", async () => {
  const h = harness("2026-11-01T20:00:00Z");
  try {
    const { popOn } = await setUp(h, "s3");
    for (let d = 1; d <= 9; d++) await popOn(`2026-11-0${d}`, ["Read", "Dishes"]);
    assert.equal((await h.call("PUT", "/split", { split: 30 })).status, 200);
    // Four weeks of the same mix: on target, no question
    for (let d = 10; d <= 30; d++) await popOn(`2026-11-${d}`, ["Read", "Dishes"]);
    for (let d = 1; d <= 8; d++) await popOn(`2026-12-0${d}`, ["Read", "Dishes"]);
    assert.equal((await h.call("GET", "/today")).body.splitCheck ?? null, null);
    // Then three times the Dishes for three weeks: personal's share falls well below 30%
    for (let d = 9; d <= 28; d++) await popOn(`2026-12-${String(d).padStart(2, "0")}`, ["Dishes", "Dishes", "Dishes"]);
    h.setNow("2026-12-29T20:00:00Z");
    const check = (await h.call("GET", "/today")).body.splitCheck;
    assert.equal(check?.reason, "monthly", JSON.stringify(check));
    assert.ok(Math.abs(check.actual - 30) >= 10);
    // Keep my values: no question again straight away
    await h.call("POST", "/split/check", { accept: false });
    assert.equal((await h.call("GET", "/today")).body.splitCheck ?? null, null);
  } finally { h.close(); }
});
