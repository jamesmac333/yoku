import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { MemoryStore } from "../server/store.ts";
import { likelyEarnings, pricesForGoal, suggestedGoal } from "../src/shared/rules.ts";
import { CHORE_BANK, colourFor, ideasFor, matchTheme, PERSONAL_BANK, STARTER_HABITS } from "../src/shared/bank.ts";

test("the task bank matches the sheet", () => {
  assert.equal(PERSONAL_BANK.length + CHORE_BANK.length, 106);
  assert.equal(matchTheme("Rock climbing"), "Fitness");
  assert.equal(matchTheme("painting more"), "Creative");
  assert.equal(matchTheme("Sleeping better"), "Health");
  assert.equal(colourFor("Reading"), "hobby");
  assert.ok(ideasFor("Fitness").every((t) => t.category === "Fitness"));
  assert.equal(ideasFor("Beekeeping").length, 5); // general ideas for a habit the app doesn't know
  assert.deepEqual([...new Set(ideasFor("Beekeeping").map((t) => t.level))], [0, 1, 2, 3]);
});

test("typed habits pick up the nearest starter habit's ideas", () => {
  const names = (h: string) => ideasFor(h).map((t) => t.name);
  const starter = (n: string) => STARTER_HABITS.find((h) => h.name === n)!.ideas.map((i) => i[0]);
  assert.deepEqual(names("Go to the gym"), starter("Get fitter"));
  assert.deepEqual(names("stop doomscrolling"), starter("Spend less time on my phone"));
  assert.deepEqual(names("learn guitar"), starter("Learn an instrument"));
  assert.notDeepEqual(names("underwater basket weaving"), starter("Eat better"));
  // every starter, and the start of every category list, runs from rough days to best days
  for (const h of STARTER_HABITS) assert.ok(h.ideas.some((i) => i[1] === 0) && h.ideas.some((i) => i[1] >= 2), h.name);
  for (const c of ["Fitness", "Creative", "Health", "Hobby", "Learning", "Social"]) {
    const levels = ideasFor(c).slice(0, 6).map((t) => t.level);
    assert.ok(levels.includes(0) && levels.some((l) => l >= 2), c);
  }
});

test("setup saves themes, steps, chores and money in one go, once", async () => {
  const store = new MemoryStore();
  const app = express();
  app.use("/api", createApi({
    store, sessionSecret: "s", secureCookies: false, googleClientId: "c", devLogin: false,
    verifyGoogle: async (c) => ({ sub: c, name: "James", email: "j@example.com" }),
    now: () => new Date("2026-12-02T21:00:00Z"),
  }));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  let cookie = "";
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "x-yoku": "1", cookie, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    return { status: r.status, body: await r.json() };
  };
  try {
    await call("POST", "/auth/google", { credential: "james" });
    const bad = await call("POST", "/onboarding", { personalOn: false, householdOn: false });
    assert.equal(bad.status, 400);
    const noPayday = await call("POST", "/onboarding", { personalOn: false, householdOn: true, chores: [], money: {} });
    assert.equal(noPayday.status, 400);

    const payload = {
      personalOn: true, householdOn: true,
      themes: [{ name: "Rock climbing", colour: "fitness", steps: [{ name: "5-minute hang", level: 0, frequency: "daily", preferredDay: null }, { name: "Climb at the gym", level: 2, frequency: "weekly", preferredDay: 6 }] }],
      chores: [
        { category: "Cleaning", colour: "cleaning", name: "Vacuum", level: 1, frequency: "weekly", preferredDay: null },
        { category: "Cleaning", colour: "cleaning", name: "Clean the bathroom", level: 2, frequency: "weekly", preferredDay: 0 },
        { category: "Garden", colour: "garden", name: "Mow the lawns", level: 2, frequency: "weekly", preferredDay: 6 },
      ],
      money: { payFrequency: "fortnightly", nextPayday: "2026-12-17", payCapCents: 10000, earnGoalCents: 6000, goalBonusCents: 100, pricesCents: [150, 300, 450, 750] },
    };
    const ok = await call("POST", "/onboarding", payload);
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.onboarded, true);
    assert.equal(ok.body.nextPayday, "2026-12-17");
    assert.equal(ok.body.periodStart, "2026-12-03"); // the first period starts today and gets the full cap
    assert.equal(ok.body.earnGoalCents, 6000);
    // the goal can be changed or cleared later, but not set to nonsense
    assert.equal((await call("PUT", "/settings", { earnGoalCents: 4000 })).body.earnGoalCents, 4000);
    assert.equal((await call("PUT", "/settings", { earnGoalCents: -5 })).status, 400);
    assert.equal((await call("PUT", "/settings", { earnGoalCents: null })).body.earnGoalCents, null);

    const groups = (await call("GET", "/groups")).body;
    assert.deepEqual(groups.map((g: { name: string }) => g.name).sort(), ["Cleaning", "Garden", "Rock climbing"]);
    const tasks = (await call("GET", "/tasks")).body;
    assert.equal(tasks.length, 5);
    assert.equal(tasks.find((t: { name: string }) => t.name === "Climb at the gym").preferredDay, 6);

    assert.equal((await call("POST", "/onboarding", payload)).status, 409);
  } finally {
    server.close();
  }
});

test("prices worked out from an earnings goal earn about that goal", () => {
  const tasks = [
    { level: 1 as const, frequency: "weekly" as const }, { level: 0 as const, frequency: "daily" as const }, { level: 2 as const, frequency: "weekly" as const },
  ];
  for (const f of ["weekly", "fortnightly", "monthly"] as const) {
    const prices = pricesForGoal(tasks, 5000, f);
    assert.ok(prices[0] < prices[1] && prices[1] < prices[2] && prices[2] < prices[3]);
    assert.ok(Math.abs(likelyEarnings(tasks, prices, f) - 5000) <= 500, f); // within $5 after rounding to 50c
  }
  assert.deepEqual(pricesForGoal([], 5000, "fortnightly"), [150, 300, 450, 750]); // nothing to go on yet
  assert.equal(likelyEarnings([], [150, 300, 450, 750], "weekly"), 0);
  assert.equal(likelyEarnings([{ level: 0, frequency: "weekly", priceCents: 1000 }], [150, 300, 450, 750], "weekly"), 1000); // a task's own price wins
  assert.equal(suggestedGoal(10000), 6700);
});
