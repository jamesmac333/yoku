import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { MemoryStore } from "../server/store.ts";
import { likelyEarnings } from "../src/shared/rules.ts";

async function signedIn() {
  const app = express();
  app.use("/api", createApi({
    store: new MemoryStore(), sessionSecret: "s", secureCookies: false, googleClientId: "c", devLogin: false,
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
  await call("POST", "/auth/google", { credential: "james" });
  return { call, close: () => server.close() };
}

const chore = (name: string, level: number, frequency: string) => ({ category: "Kitchen", colour: "cooking", name, level, frequency, preferredDay: null });

test("adding, changing and removing household tasks re-balances prices toward the goal", async () => {
  const { call, close } = await signedIn();
  try {
    const setup = await call("POST", "/onboarding", {
      personalOn: false, householdOn: true, choreRewards: "money", themes: [],
      chores: [chore("Dishes", 0, "daily"), chore("Cook dinner", 1, "weekly")],
      money: { payFrequency: "fortnightly", nextPayday: "2026-12-17", payCapCents: 9000, earnGoalCents: 6000, goalBonusCents: 100, pricesCents: [300, 600, 900, 1500] },
    });
    assert.equal(setup.status, 200, JSON.stringify(setup.body));
    const tasks = async () => (await call("GET", "/tasks")).body.filter((t: { archived: boolean }) => !t.archived);
    const prices = async () => (await call("GET", "/me")).body.settings.pricesCents as number[];
    const near = async () => likelyEarnings(await tasks(), await prices(), "fortnightly");

    // Three forgotten chores added a week in: each level pays less, and doing it all still lands near the $60 goal
    const before = await prices();
    const gid = (await call("GET", "/groups")).body[0].id;
    for (const [name, level] of [["Mop", 1], ["Clean the oven", 3], ["Wipe benches", 0]] as const) {
      assert.equal((await call("POST", "/tasks", { side: "household", groupId: gid, name, level, frequency: "weekly", preferredDay: null })).status, 201);
    }
    const after = await prices();
    assert.ok(after.every((c, i) => c <= before[i]), `${before} → ${after}`);
    assert.ok(Math.abs((await near()) - 6000) <= 600, String(await near()));

    // Archiving a task gives the money back to the others
    const oven = (await tasks()).find((t: { name: string }) => t.name === "Clean the oven");
    await call("PUT", `/tasks/${oven.id}`, { archived: true });
    assert.ok((await prices())[0] >= after[0]);
    assert.ok(Math.abs((await near()) - 6000) <= 600);

    // A task with its own price keeps it, and the rest share what's left of the goal
    const dishes = (await tasks()).find((t: { name: string }) => t.name === "Dishes");
    await call("PUT", `/tasks/${dishes.id}`, { priceCents: 100 });
    assert.ok(Math.abs((await near()) - 6000) <= 600);

    // Raising the goal re-prices straight away
    const raised = (await call("PUT", "/settings", { earnGoalCents: 8000 })).body;
    assert.ok(Math.abs(likelyEarnings(await tasks(), raised.pricesCents, "fortnightly") - 8000) <= 600);

    // Setting a price by hand turns auto off, and later changes leave prices alone
    const manual = (await call("PUT", "/settings", { pricesCents: [200, 400, 600, 1000] })).body;
    assert.equal(manual.autoPrices, false);
    await call("POST", "/tasks", { side: "household", groupId: gid, name: "Vacuum", level: 1, frequency: "weekly", preferredDay: null });
    assert.deepEqual(await prices(), [200, 400, 600, 1000]);
    // Turning it back on re-balances again
    assert.equal((await call("PUT", "/settings", { autoPrices: true })).body.autoPrices, true);
    assert.notDeepEqual(await prices(), [200, 400, 600, 1000]);

    // Personal tasks never move household prices
    const p1 = await prices();
    await call("PUT", "/settings", { personalOn: true });
    const g = (await call("POST", "/groups", { side: "personal", name: "Get fitter", colour: "fitness" })).body;
    await call("POST", "/tasks", { side: "personal", groupId: g.id, name: "Run", level: 2, frequency: "daily", preferredDay: null });
    assert.deepEqual(await prices(), p1);
  } finally {
    close();
  }
});

test("lots of tasks kept as options don't drag prices down: prices assume your usual number a day", async () => {
  const { call, close } = await signedIn();
  try {
    await call("POST", "/onboarding", {
      personalOn: false, householdOn: true, choreRewards: "money", themes: [],
      chores: [chore("Dishes", 0, "daily"), chore("Cook dinner", 1, "daily")],
      money: { payFrequency: "fortnightly", nextPayday: "2026-12-17", payCapCents: 9000, earnGoalCents: 6000, choresPerDay: 3, goalBonusCents: 100, pricesCents: [150, 300, 450, 750] },
    });
    const prices = async () => (await call("GET", "/me")).body.settings.pricesCents as number[];
    const tasks = async () => (await call("GET", "/tasks")).body.filter((t: { archived: boolean }) => !t.archived);
    const gid = (await call("GET", "/groups")).body[0].id;
    await call("POST", "/tasks", { side: "household", groupId: gid, name: "Wipe benches", level: 0, frequency: "daily", preferredDay: null });
    const withThree = await prices();
    // Twelve more little daily options
    for (let i = 0; i < 12; i++) await call("POST", "/tasks", { side: "household", groupId: gid, name: `Little job ${i}`, level: 0, frequency: "daily", preferredDay: null });
    const withFifteen = await prices();
    // Prices don't fall (a typical day is now mostly easy jobs, so easy pays a little more); 3 a day still lands near the goal
    assert.ok(withFifteen.every((c, i) => c >= withThree[i]), `${withThree} → ${withFifteen}`);
    const s = (await call("GET", "/me")).body.settings;
    assert.ok(Math.abs(likelyEarnings(await tasks(), withFifteen, "fortnightly", s.choresPerDay) - 6000) <= 600);
    // Doing more a day means each pays a bit less, to keep the same goal
    const more = (await call("PUT", "/settings", { choresPerDay: 6 })).body;
    assert.ok(more.pricesCents[0] < withFifteen[0]);
    assert.equal((await call("PUT", "/settings", { choresPerDay: 0 })).status, 400);
  } finally {
    close();
  }
});
