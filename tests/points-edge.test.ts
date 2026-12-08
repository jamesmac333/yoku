// Trying to break points to spend: every case should leave Today and the Shop agreeing on a fair figure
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

/** A user with 6 extreme one-offs popped today (300 pts), a Run task, a Dishes chore and a coffee on the shelf */
async function setUp(h: ReturnType<typeof harness>, who: string) {
  await h.call("POST", "/auth/google", { credential: who });
  await h.call("POST", "/onboarding", {
    personalOn: true, householdOn: true, choreRewards: "points", money: {},
    themes: [{ name: "Fit", colour: "fitness", steps: [step("Run", 2)] }],
    chores: [{ category: "Kitchen", colour: "cooking", ...step("Dishes", 1) }],
  });
  await h.call("POST", "/today/items", { items: Array.from({ length: 6 }, (_, i) => ({ oneOff: { name: `Job ${i}`, level: 3 } })) });
  await h.call("POST", "/today/confirm");
  for (const it of (await h.call("GET", "/today")).body.pack.items) await h.call("POST", `/today/items/${it.id}/pop`);
  const shop = (await h.call("POST", "/shop/treats", { name: "Coffee", tier: "little", nudge: -0.25, icon: "coffee", colour: "pets" })).body;
  return { coffee: shop.treats[0] as { id: string; price: number } };
}
const both = async (h: ReturnType<typeof harness>) => {
  const t = (await h.call("GET", "/today")).body.balance as number;
  const s = (await h.call("GET", "/shop")).body.balance as number;
  assert.equal(t, s, `Today ${t} vs Shop ${s}`);
  return t;
};
const pay = (h: ReturnType<typeof harness>, c: { id: string; price: number }, qty = 1) =>
  h.call("POST", "/shop/checkout", { items: [{ treatId: c.id, qty }], total: c.price * qty });

test("1. undoing a pop after spending its points", async () => {
  const h = harness("2026-12-05T20:00:00Z");
  try {
    const { coffee } = await setUp(h, "u1");
    assert.equal(await both(h), 300);
    // Pop Run, spend everything, then undo Run inside the 2-minute window
    const tasks = (await h.call("GET", "/tasks")).body as { id: string; name: string }[];
    const added = (await h.call("POST", "/today/items", { items: [{ taskId: tasks.find((t) => t.name === "Run")!.id }] })).body;
    const run = added.pack.items.find((i: { name: string }) => i.name === "Run");
    await h.call("POST", `/today/items/${run.id}/pop`);
    // Top up with 10-point one-offs until spending leaves less than Run's 35 behind
    while (((await both(h)) % coffee.price) >= 35 || (await both(h)) < coffee.price) {
      const t = (await h.call("POST", "/today/items", { items: [{ oneOff: { name: "Tidy", level: 0 } }] })).body;
      await h.call("POST", `/today/items/${t.pack.items.find((i: { completionId: string | null }) => !i.completionId).id}/pop`);
    }
    const have = await both(h);
    const qty = Math.floor(have / coffee.price);
    assert.equal((await pay(h, coffee, qty)).status, 200);
    const left = await both(h);
    const undo = await h.call("POST", `/today/items/${run.id}/undo`);
    console.log(`  undo after spending: status ${undo.status}, left before ${left}, Run was 35`);
    if (undo.status === 200) {
      const after = await both(h);
      console.log(`  shows ${after}; real balance ${left - 35}`);
      assert.ok(left - 35 >= 0, `undo took the balance to ${left - 35} but the app shows ${after}`);
    }
  } finally { h.close(); }
});

test("3. two checkouts at once can't spend the same points twice", async () => {
  const h = harness("2026-12-05T20:00:00Z", 15);
  try {
    const { coffee } = await setUp(h, "u3");
    const have = await both(h);
    const qty = Math.floor(have / coffee.price); // spends nearly everything
    const [a, b] = await Promise.all([pay(h, coffee, qty), pay(h, coffee, qty)]);
    const tickets = (await h.call("GET", "/shop")).body.tickets.length;
    console.log(`  double tap: ${a.status} and ${b.status}, ${tickets} tickets for ${have} pts at ${coffee.price} each`);
    assert.ok(tickets * coffee.price <= have, `spent ${tickets * coffee.price} of ${have}`);
  } finally { h.close(); }
});

test("3b. the basket can't be tricked", async () => {
  const h = harness("2026-12-05T20:00:00Z");
  try {
    const { coffee } = await setUp(h, "u3b");
    const before = await both(h);
    const tries = [
      { items: [{ treatId: coffee.id, qty: -1 }], total: -coffee.price },
      { items: [{ treatId: coffee.id, qty: 0 }], total: 0 },
      { items: [{ treatId: coffee.id, qty: 1.5 }], total: coffee.price * 1.5 },
      { items: [{ treatId: coffee.id, qty: 1 }], total: 0 },
      { items: [{ treatId: coffee.id, qty: 1 }], total: coffee.price - 1 },
      { items: [], total: 0 },
      { items: [{ treatId: "nope-nope", qty: 1 }], total: 10 },
      { items: [{ treatId: coffee.id, qty: 1 }, { treatId: coffee.id, qty: 1 }], total: coffee.price },
    ];
    for (const t of tries) assert.notEqual((await h.call("POST", "/shop/checkout", t)).status, 200, JSON.stringify(t));
    assert.equal(await both(h), before);
  } finally { h.close(); }
});

test("4. points to spend carry over the 3am rollover", async () => {
  const h = harness("2026-12-05T20:00:00Z"); // 9am Sunday NZ
  try {
    await setUp(h, "u4");
    const have = await both(h);
    h.setNow("2026-12-06T13:59:00Z"); // 2:59am Monday: still Sunday's day
    assert.equal((await h.call("GET", "/today")).body.pointsToday, 300);
    h.setNow("2026-12-06T14:01:00Z"); // 3:01am: a new day
    const today = (await h.call("GET", "/today")).body;
    assert.equal(today.pointsToday, 0);
    assert.equal(await both(h), have);
  } finally { h.close(); }
});

test("5. a price change between basket and checkout is refused", async () => {
  const h = harness("2026-12-05T20:00:00Z");
  try {
    const { coffee } = await setUp(h, "u5");
    const have = await both(h);
    await h.call("PUT", `/shop/treats/${coffee.id}`, { name: "Coffee", tier: "little", nudge: 0.25, icon: "coffee", colour: "pets" });
    const r = await pay(h, coffee); // the old price
    assert.equal(r.status, 409);
    assert.equal(await both(h), have);
  } finally { h.close(); }
});

test("6. archiving a task or removing a treat keeps what was earned and bought", async () => {
  const h = harness("2026-12-05T20:00:00Z");
  try {
    const { coffee } = await setUp(h, "u6");
    const tasks = (await h.call("GET", "/tasks")).body as { id: string; name: string }[];
    const run = tasks.find((t) => t.name === "Run")!;
    const added = (await h.call("POST", "/today/items", { items: [{ taskId: run.id }] })).body;
    await h.call("POST", `/today/items/${added.pack.items.find((i: { name: string }) => i.name === "Run").id}/pop`);
    assert.equal((await pay(h, coffee)).status, 200);
    const have = await both(h);
    const full = (await h.call("GET", "/tasks")).body.find((t: { id: string }) => t.id === run.id);
    const arch = await h.call("PUT", `/tasks/${run.id}`, { ...full, archived: true });
    assert.equal(arch.status, 200, JSON.stringify(arch.body));
    assert.equal((await h.call("DELETE", `/shop/treats/${coffee.id}`)).status, 200);
    assert.equal(await both(h), have);
  } finally { h.close(); }
});

test("8. using a treat ticket doesn't change the balance, and can't be used twice", async () => {
  const h = harness("2026-12-05T20:00:00Z");
  try {
    const { coffee } = await setUp(h, "u8");
    const ticket = (await pay(h, coffee)).body.tickets[0];
    const have = await both(h);
    assert.equal((await h.call("POST", `/shop/tickets/${ticket.id}/use`)).status, 200);
    const again = (await h.call("POST", `/shop/tickets/${ticket.id}/use`)).body.tickets.find((t: { id: string }) => t.id === ticket.id);
    assert.ok(again.usedAt);
    assert.equal(await both(h), have);
  } finally { h.close(); }
});

test("9. start over clears points and purchases", async () => {
  const h = harness("2026-12-05T20:00:00Z");
  try {
    const { coffee } = await setUp(h, "u9");
    await pay(h, coffee);
    assert.equal((await h.call("POST", "/account/start-over", { confirm: "start over" })).status < 300, true);
    await h.call("POST", "/onboarding", { personalOn: true, householdOn: false, choreRewards: "points", money: {}, chores: [], themes: [{ name: "Fit", colour: "fitness", steps: [step("Run", 2)] }] });
    assert.equal(await both(h), 0);
    assert.equal((await h.call("GET", "/shop")).body.tickets.length, 0);
  } finally { h.close(); }
});

test("double-tapping a pill only earns once", async () => {
  const h = harness("2026-12-05T20:00:00Z", 15);
  try {
    await setUp(h, "dbl");
    const have = await both(h);
    const tasks = (await h.call("GET", "/tasks")).body as { id: string; name: string }[];
    const added = (await h.call("POST", "/today/items", { items: [{ taskId: tasks.find((t) => t.name === "Dishes")!.id }] })).body;
    const id = added.pack.items.find((i: { name: string }) => i.name === "Dishes").id;
    const rs = await Promise.all([h.call("POST", `/today/items/${id}/pop`), h.call("POST", `/today/items/${id}/pop`)]);
    console.log(`  double pop: ${rs.map((r) => r.status).join(" and ")}`);
    assert.equal(await both(h), have + 30);
  } finally { h.close(); }
});
