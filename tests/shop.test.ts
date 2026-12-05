import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { MemoryStore } from "../server/store.ts";
import { treatPrice } from "../src/shared/rules.ts";

function harness(start: string) {
  let now = new Date(start);
  const app = express();
  const store = new MemoryStore();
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
  const popAll = async (names: string[]) => {
    const tasks = (await call("GET", "/tasks")).body as { id: string; name: string }[];
    await call("POST", "/today/items", { items: names.map((n) => ({ taskId: tasks.find((t) => t.name === n)!.id })) });
    await call("POST", "/today/confirm");
    for (const it of (await call("GET", "/today")).body.pack.items) if (!it.completionId) await call("POST", `/today/items/${it.id}/pop`);
  };
  return { call, popAll, store, setNow: (d: string) => { now = new Date(d); }, close: () => server.close() };
}
const step = (name: string, level: number) => ({ name, level, frequency: "daily", preferredDay: null });

test("household habits earn 1.5× points", async () => {
  const h = harness("2026-12-01T20:00:00Z");
  try {
    await h.call("POST", "/auth/google", { credential: "a" });
    await h.call("POST", "/onboarding", {
      personalOn: true, householdOn: true, choreRewards: "points", money: {},
      themes: [{ name: "Hobby", colour: "hobby", steps: [step("Read", 1)] }],
      chores: [{ category: "Kitchen", colour: "cooking", ...step("Dishes", 1) }, { category: "Kitchen", colour: "cooking", ...step("Oven", 2) }],
    });
    await h.popAll(["Read", "Dishes", "Oven"]);
    const today = (await h.call("GET", "/today")).body;
    assert.equal(today.pointsToday, 20 + 30 + 55);
  } finally { h.close(); }
});

test("the shop: prices from your usual day, 4 per shelf, checkout, tickets", async () => {
  const h = harness("2026-11-01T20:00:00Z"); // Monday 2 Nov
  try {
    await h.call("POST", "/auth/google", { credential: "b" });
    await h.call("POST", "/onboarding", {
      personalOn: true, householdOn: false, choreRewards: "points", chores: [], money: {},
      themes: [{ name: "Fit", colour: "fitness", steps: [step("Run", 2), step("Stretch", 0), step("Read", 1)] }],
    });
    // A week in: no history yet, so the usual day is a guess from the tasks
    let shop = (await h.call("GET", "/shop")).body;
    assert.equal(shop.dayIsEstimate, true);
    assert.equal(shop.balance, 0);

    // 14 days popping 65 points a day (35 + 10 + 20)
    for (let i = 0; i < 14; i++) {
      h.setNow(new Date(Date.parse("2026-11-01T20:00:00Z") + i * 86400_000).toISOString());
      await h.popAll(["Run", "Stretch", "Read"]);
    }
    shop = (await h.call("GET", "/shop")).body; // 15 Nov
    assert.equal(shop.dayIsEstimate, false);
    assert.equal(shop.day, 65);
    assert.equal(shop.balance, 14 * 65);

    // Stock treats: the price comes from the day, the size and the nudge
    const add = (name: string, tier: string, nudge = 0) => h.call("POST", "/shop/treats", { name, tier, nudge, icon: "coffee", colour: "pets" });
    shop = (await add("Coffee", "little", -0.2)).body;
    assert.equal(shop.treats[0].price, treatPrice(65, "little", -0.2));
    assert.equal(shop.treats[0].price, 100); // 65 × 2 × 0.8 = 104 → 100
    for (const n of ["Bath", "Lie-in", "Walk"]) await add(n, "little");
    assert.equal((await add("One too many", "little")).status, 409);
    assert.equal((await add("Too cheap", "little", -0.5)).status, 400);
    shop = (await add("Takeaway", "treat")).body;
    const takeaway = shop.treats.find((t: { name: string }) => t.name === "Takeaway");
    assert.equal(takeaway.price, 460); // 65 × 7 = 455 → 460 (tens under 500)

    // Checkout: total must match the shelf, and you can't spend more than you have
    const coffee = shop.treats.find((t: { name: string }) => t.name === "Coffee");
    assert.equal((await h.call("POST", "/shop/checkout", { items: [{ treatId: coffee.id, qty: 2 }], total: 999 })).status, 409);
    assert.equal((await h.call("POST", "/shop/checkout", { items: [{ treatId: takeaway.id, qty: 3 }], total: 1380 })).status, 409); // 910 in the jar
    const paid = await h.call("POST", "/shop/checkout", { items: [{ treatId: coffee.id, qty: 2 }, { treatId: takeaway.id, qty: 1 }], total: 660 });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.tickets.length, 3);
    assert.equal(paid.body.shop.balance, 910 - 660);
    assert.equal(paid.body.shop.treats.find((t: { name: string }) => t.name === "Coffee").bought, 2);

    // Using a ticket; taking a treat off the shelf keeps its tickets
    shop = (await h.call("POST", `/shop/tickets/${paid.body.tickets[0].id}/use`)).body;
    assert.equal(shop.tickets.filter((t: { usedAt: string | null }) => !t.usedAt).length, 2);
    shop = (await h.call("DELETE", `/shop/treats/${coffee.id}`)).body;
    assert.equal(shop.treats.some((t: { name: string }) => t.name === "Coffee"), false);
    assert.equal(shop.tickets.length, 3);
    // A space is free again
    assert.equal((await add("New little one", "little")).status, 201);

    // Prices follow your pace gently: a much bigger week moves the day by at most 20%, once a week
    h.setNow("2026-11-16T20:00:00Z");
    await h.popAll(["Run", "Stretch", "Read"]);
    assert.equal((await h.call("GET", "/shop")).body.day, 65); // under a week since it was set
    for (let i = 0; i < 7; i++) {
      h.setNow(new Date(Date.parse("2026-11-17T20:00:00Z") + i * 86400_000).toISOString());
      await h.popAll(["Run", "Stretch", "Read"]);
      const t = (await h.call("GET", "/tasks")).body;
      // pop the same tasks again for a double day (they're daily, so add them as one-offs instead)
      await h.call("POST", "/today/items", { items: [{ oneOff: { name: "Extra run", level: 3 } }, { oneOff: { name: "Extra", level: 3 } }, { oneOff: { name: "More", level: 3 } }] });
      for (const it of (await h.call("GET", "/today")).body.pack.items) if (!it.completionId) await h.call("POST", `/today/items/${it.id}/pop`);
      void t;
    }
    const after = (await h.call("GET", "/shop")).body.day; // 24 Nov: usual day jumped a lot
    assert.ok(after > 65 && after <= Math.round(65 * 1.2), `day ${after} should rise by at most 20%`);
  } finally { h.close(); }
});

test("retiring pocket money: money earned this period gets a last payday, then household habits earn points", async () => {
  const h = harness("2026-12-01T20:00:00Z"); // Wed 2 Dec
  try {
    await h.call("POST", "/auth/google", { credential: "c" });
    await h.call("POST", "/onboarding", {
      personalOn: true, householdOn: true, money: {}, themes: [],
      chores: [{ category: "Kitchen", colour: "cooking", ...step("Dishes", 1) }],
    });
    const uid = (await h.call("GET", "/me")).body.user.id;
    // Put this person back in the old world: pocket money, a pay period running since 28 Nov, $6 earned and an old unpaid payday
    const sPath = `users/${uid}/meta/settings`;
    const old = await h.store.get<Record<string, unknown>>(sPath);
    await h.store.set(sPath, { ...old, choreRewards: "money", moneyRetired: false, periodStart: "2026-11-28", nextPayday: "2026-12-12", payCapCents: 500 });
    const comp = (id: string, date: string, cents: number) => ({ id, date, poppedAt: `${date}T09:00:00.000Z`, taskId: null, name: "Dishes", side: "household", level: 1, oneOff: false, points: 0, cents, memberId: uid, prevLastDone: null });
    await h.store.set(`users/${uid}/completions/aaaaaaaa1`, comp("aaaaaaaa1", "2026-11-29", 300));
    await h.store.set(`users/${uid}/completions/aaaaaaaa2`, comp("aaaaaaaa2", "2026-12-01", 300));

    const me = (await h.call("GET", "/me")).body; // the change-over runs here, once
    assert.equal(me.settings.choreRewards, "points");
    assert.equal(me.settings.moneyRetired, true);
    const shop = (await h.call("GET", "/shop")).body;
    assert.equal(shop.lastPayouts.length, 1);
    assert.deepEqual([shop.lastPayouts[0].earnedCents, shop.lastPayouts[0].payoutCents, shop.lastPayouts[0].payday], [600, 500, "2026-12-03"]);
    const detail = (await h.call("GET", `/periods/${shop.lastPayouts[0].id}`)).body;
    assert.deepEqual(detail.byGroup.map((g: { cents: number }) => g.cents), [600]);
    // Paying it out clears it
    assert.equal((await h.call("POST", `/periods/${shop.lastPayouts[0].id}/paid`)).status, 200);
    assert.equal((await h.call("GET", "/shop")).body.lastPayouts.length, 0);
    // Running again does nothing
    await h.call("GET", "/me");
    assert.equal((await h.call("GET", "/shop")).body.lastPayouts.length, 0);

    // From now on, Dishes earns 30 points
    await h.popAll(["Dishes"]);
    assert.equal((await h.call("GET", "/today")).body.pointsToday, 30);
  } finally { h.close(); }
});
