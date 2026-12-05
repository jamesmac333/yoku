import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { MemoryStore } from "../server/store.ts";

test("Sunday's wrap counts the week's pops, best day, top habit, first pops and moods", async () => {
  let now = new Date("2026-11-29T20:00:00Z"); // Monday 30 Nov, 9am in Auckland
  const app = express();
  app.use("/api", createApi({
    store: new MemoryStore(), sessionSecret: "s", secureCookies: false, googleClientId: "c", devLogin: false,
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
  const step = (name: string, level: number) => ({ name, level, frequency: "daily", preferredDay: null });
  // Pop these task names on the current day
  const popDay = async (names: string[]) => {
    const tasks = (await call("GET", "/tasks")).body as { id: string; name: string }[];
    await call("POST", "/today/items", { items: names.map((n) => ({ taskId: tasks.find((t) => t.name === n)!.id })) });
    await call("POST", "/today/confirm");
    for (const it of (await call("GET", "/today")).body.pack.items) await call("POST", `/today/items/${it.id}/pop`);
  };
  try {
    await call("POST", "/auth/google", { credential: "james" });
    await call("POST", "/onboarding", {
      personalOn: true, householdOn: false, choreRewards: "points", chores: [], money: {},
      themes: [
        { name: "Hobby", colour: "hobby", steps: [step("Read 20 pages", 1), step("Sketch", 0)] },
        { name: "Get fitter", colour: "fitness", steps: [step("Run", 2)] },
      ],
    });
    assert.equal((await call("PUT", "/today/energy", { energy: "sleepy" })).status, 400);

    // Monday: low, but read anyway
    assert.equal((await call("PUT", "/today/energy", { energy: "low" })).status, 204);
    await popDay(["Read 20 pages"]);
    // Wednesday: bright, a big day
    now = new Date("2026-12-01T20:00:00Z");
    await call("PUT", "/today/energy", { energy: "bright" });
    await popDay(["Read 20 pages", "Run", "Sketch"]);
    // Friday: steady
    now = new Date("2026-12-03T20:00:00Z");
    await call("PUT", "/today/energy", { energy: "steady" });
    await popDay(["Read 20 pages"]);

    // Sunday: the wrap is this week, Monday to today
    now = new Date("2026-12-05T20:00:00Z"); // Sunday 6 Dec
    const w = (await call("GET", "/stats/week")).body;
    assert.equal(w.start, "2026-11-30");
    assert.equal(w.end, "2026-12-06");
    assert.equal(w.pops, 5);
    assert.equal(w.activeDays, 3);
    assert.equal(w.bestDay, "2026-12-02");
    assert.deepEqual(w.moods, { low: 1, steady: 1, bright: 1 });
    assert.equal(w.lowDaysWithPops, 1);
    assert.deepEqual(w.topHabit && [w.topHabit.name, w.topHabit.pops, w.topHabit.topTask, w.topHabit.topTaskPops], ["Hobby", 4, "Read 20 pages", 3]);
    // First ever pops of each task this week
    assert.deepEqual(w.firsts.map((f: { name: string }) => f.name).sort(), ["Read 20 pages", "Run", "Sketch"]);
    assert.equal(w.pills.length, 5);
    assert.equal(w.days.length, 7);

    // On Monday it still looks back at the week just gone
    now = new Date("2026-12-06T20:00:00Z"); // Monday 7 Dec
    assert.equal((await call("GET", "/stats/week")).body.end, "2026-12-06");
  } finally {
    server.close();
  }
});
