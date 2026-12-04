import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { MemoryStore } from "../server/store.ts";

// A fake clock in New Zealand time (NZDT, UTC+13 in December)
let clock = new Date("2026-12-02T21:00:00Z"); // Thu 3 Dec, 10:00am
const nz = (iso: string) => { clock = new Date(new Date(iso + "+13:00").getTime()); };

let base = "";
let close = () => {};
const store = new MemoryStore();
before(() => {
  const app = express();
  app.use("/api", createApi({
    store, sessionSecret: "s", secureCookies: false, googleClientId: "c", devLogin: false,
    verifyGoogle: async (c) => ({ sub: c, name: c, email: `${c}@example.com` }),
    now: () => clock,
  }));
  const server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  close = () => server.close();
});
after(() => close());

function client() {
  let cookie = "";
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, {
      method,
      headers: { "x-yoku": "1", ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const data = await res.json().catch(() => null);
    return { status: res.status, body: data };
  };
  return {
    call,
    ok: async (method: string, path: string, body?: unknown) => {
      const r = await call(method, path, body);
      assert.ok(r.status < 300, `${method} ${path} → ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    },
  };
}

async function setUp(name: string) {
  const c = client();
  await c.ok("POST", "/auth/google", { credential: name });
  const climbing = await c.ok("POST", "/groups", { side: "personal", name: "Rock climbing", colour: "fitness" });
  const cleaning = await c.ok("POST", "/groups", { side: "household", name: "Cleaning", colour: "cleaning" });
  const hang = await c.ok("POST", "/tasks", { side: "personal", groupId: climbing.id, name: "5-minute hang", level: 0, frequency: "daily" });
  const gym = await c.ok("POST", "/tasks", { side: "personal", groupId: climbing.id, name: "Climb at the gym", level: 2, frequency: "weekly", preferredDay: 6 });
  const vacuum = await c.ok("POST", "/tasks", { side: "household", groupId: cleaning.id, name: "Vacuum", level: 1, frequency: "weekly" });
  const dishes = await c.ok("POST", "/tasks", { side: "household", groupId: cleaning.id, name: "Dishes", level: 0, frequency: "daily", repeatable: true });
  return { c, hang, gym, vacuum, dishes };
}

const find = (today: { pack: { items: { id: string; name: string; completionId: string | null }[] } }, name: string, popped = false) =>
  today.pack.items.find((i) => i.name === name && !!i.completionId === popped)!;

test("adding, popping and the reward saved at pop time", async () => {
  nz("2026-12-03T10:00:00");
  const { c, hang, vacuum } = await setUp("alice");
  let today = await c.ok("GET", "/today");
  assert.equal(today.date, "2026-12-03");
  assert.equal(today.pack.items.length, 0);

  today = await c.ok("POST", "/today/items", { items: [{ taskId: hang.id }, { taskId: vacuum.id }, { oneOff: { name: "Call Nana", level: 1 } }] });
  assert.deepEqual(today.pack.items.map((i: { name: string }) => i.name), ["5-minute hang", "Vacuum", "Call Nana"]);
  // adding the same unpopped task again doesn't double it
  today = await c.ok("POST", "/today/items", { taskId: hang.id });
  assert.equal(today.pack.items.length, 3);

  const pop1 = await c.ok("POST", `/today/items/${find(today, "5-minute hang").id}/pop`);
  assert.equal(pop1.completion.points, 10);
  assert.equal(pop1.completion.cents, 0);
  const pop2 = await c.ok("POST", `/today/items/${find(today, "Vacuum").id}/pop`);
  assert.deepEqual([pop2.completion.points, pop2.completion.cents], [0, 300]); // Medium chore at the default $3
  const pop3 = await c.ok("POST", `/today/items/${find(today, "Call Nana").id}/pop`);
  assert.deepEqual([pop3.completion.points, pop3.completion.cents], [20, 0]); // one-offs always earn points
  assert.equal(pop3.today.pointsToday, 30);

  // Editing a task later never changes what was already earned
  await c.ok("PUT", `/tasks/${vacuum.id}`, { level: 3 });
  const bank = await c.ok("GET", "/bank");
  assert.equal(bank.earnedThisPeriodCents, 300);

  // A popped pill can't be popped, removed or swapped
  assert.equal((await c.call("POST", `/today/items/${pop1.completion ? find(pop3.today, "5-minute hang", true).id : ""}/pop`)).status, 409);
  assert.equal((await c.call("DELETE", `/today/items/${find(pop3.today, "Vacuum", true).id}`)).status, 409);
});

test("swap keeps the spot, remove records nothing, undo has a time limit", async () => {
  nz("2026-12-03T11:00:00");
  const { c, hang, gym, vacuum } = await setUp("bob");
  let today = await c.ok("POST", "/today/items", { items: [{ taskId: hang.id }, { taskId: vacuum.id }] });
  today = await c.ok("POST", `/today/items/${find(today, "5-minute hang").id}/swap`, { taskId: gym.id });
  assert.deepEqual(today.pack.items.map((i: { name: string }) => i.name), ["Climb at the gym", "Vacuum"]);
  today = await c.ok("DELETE", `/today/items/${find(today, "Vacuum").id}`);
  assert.equal(today.pack.items.length, 1);

  const pop = await c.ok("POST", `/today/items/${find(today, "Climb at the gym").id}/pop`);
  const popped = find(pop.today, "Climb at the gym", true);
  today = await c.ok("POST", `/today/items/${popped.id}/undo`);
  assert.equal(today.pointsToday, 0);
  assert.equal(find(today, "Climb at the gym").completionId, null);
  // the task's "last done" goes back too
  const recs = await c.ok("GET", "/recommendations");
  assert.equal(recs.find((r: { task: { id: string } }) => r.task.id === gym.id).task.lastDone, null);

  const again = await c.ok("POST", `/today/items/${find(today, "Climb at the gym").id}/pop`);
  clock = new Date(clock.getTime() + 3 * 60_000);
  assert.equal((await c.call("POST", `/today/items/${find(again.today, "Climb at the gym", true).id}/undo`)).status, 409);
});

test("repeatable tasks puff back up, and undo lets the repeat down", async () => {
  nz("2026-12-03T12:00:00");
  const { c, dishes } = await setUp("carol");
  let today = await c.ok("POST", "/today/items", { taskId: dishes.id });
  const pop = await c.ok("POST", `/today/items/${today.pack.items[0].id}/pop`);
  assert.equal(pop.today.pack.items.length, 2);
  assert.deepEqual(pop.today.pack.items.map((i: { round: number }) => i.round), [1, 2]);
  today = await c.ok("POST", `/today/items/${pop.today.pack.items[0].id}/undo`);
  assert.equal(today.pack.items.length, 1);
});

test("daily goal bonus is given and taken back, and can be switched off", async () => {
  nz("2026-12-03T13:00:00");
  const { c, hang, gym } = await setUp("dave");
  await c.ok("PUT", "/settings", { goalPoints: 40 });
  let today = await c.ok("POST", "/today/items", { items: [{ taskId: hang.id }, { taskId: gym.id }] });
  let pop = await c.ok("POST", `/today/items/${find(today, "5-minute hang").id}/pop`);
  assert.equal(pop.goalJustReached, false);
  pop = await c.ok("POST", `/today/items/${find(pop.today, "Climb at the gym").id}/pop`);
  assert.equal(pop.goalJustReached, true);
  assert.equal(pop.today.goalReached, true);
  assert.equal(pop.today.pack.goalBonusCents, 100);
  assert.equal((await c.ok("GET", "/bank")).earnedThisPeriodCents, 100);

  today = await c.ok("POST", `/today/items/${find(pop.today, "Climb at the gym", true).id}/undo`);
  assert.equal(today.pack.goalBonusCents, 0);

  await c.ok("PUT", "/settings", { goalEnabled: false });
  pop = await c.ok("POST", `/today/items/${find(today, "Climb at the gym").id}/pop`);
  assert.equal(pop.today.goalPoints, null);
  assert.equal(pop.today.pack.goalBonusCents, 0);
});

test("the day turns over at 3am", async () => {
  nz("2026-12-03T20:00:00");
  const { c, hang } = await setUp("erin");
  await c.ok("POST", "/today/items", { taskId: hang.id });
  nz("2026-12-04T02:59:00");
  assert.equal((await c.ok("GET", "/today")).pack.items.length, 1);
  nz("2026-12-04T03:01:00");
  const today = await c.ok("GET", "/today");
  assert.equal(today.date, "2026-12-04");
  assert.equal(today.pack.items.length, 0); // leftovers just go; nothing is carried or counted
});

test("payday closes the period, applies the cap, and waits until ticked", async () => {
  nz("2026-12-03T09:00:00");
  const { c, vacuum } = await setUp("fran");
  await c.ok("PUT", "/settings", { nextPayday: "2026-12-05", payCapCents: 500, payFrequency: "weekly", goalEnabled: false });
  await c.ok("PUT", `/tasks/${vacuum.id}`, { priceCents: 400 });
  for (const day of ["2026-12-03", "2026-12-04"]) {
    nz(`${day}T18:00:00`);
    const today = await c.ok("POST", "/today/items", { taskId: vacuum.id });
    await c.ok("POST", `/today/items/${find(today, "Vacuum").id}/pop`);
  }
  let bank = await c.ok("GET", "/bank");
  assert.equal(bank.earnedThisPeriodCents, 800); // nothing is capped or shown during the period
  assert.equal(bank.readyToPay.length, 0);

  nz("2026-12-05T08:00:00");
  const today = await c.ok("GET", "/today");
  assert.equal(today.paydayDue, true);
  bank = await c.ok("GET", "/bank");
  assert.equal(bank.readyToPay.length, 1);
  assert.deepEqual([bank.readyToPay[0].earnedCents, bank.readyToPay[0].payoutCents], [800, 500]);
  assert.equal(bank.earnedThisPeriodCents, 0);
  assert.equal(bank.nextPayday, "2026-12-12");

  await c.ok("POST", "/periods/2026-12-05/paid");
  bank = await c.ok("GET", "/bank");
  assert.equal(bank.readyToPay.length, 0);
  assert.equal(bank.lifetimeCents, 500);
  assert.equal((await c.ok("GET", "/today")).paydayDue, false);
});

test("recommendations put the most due first, with ad hoc last", async () => {
  nz("2026-12-05T10:00:00"); // a Saturday
  const { c, hang, gym, vacuum } = await setUp("gus");
  const today = await c.ok("POST", "/today/items", { taskId: hang.id });
  await c.ok("POST", `/today/items/${find(today, "5-minute hang").id}/pop`);
  await c.ok("POST", "/tasks", { side: "personal", groupId: gym.groupId, name: "Watch a video", level: 1, frequency: "adhoc" });
  const recs = await c.ok("GET", "/recommendations");
  const names = recs.map((r: { task: { name: string } }) => r.task.name);
  assert.equal(names[0], "Climb at the gym"); // never done + preferred day Saturday = 2
  assert.equal(names.at(-1), "Watch a video");
  const hangRec = recs.find((r: { task: { id: string } }) => r.task.id === hang.id);
  assert.equal(hangRec.score, 0); // done today
  assert.equal(recs.find((r: { task: { id: string } }) => r.task.id === vacuum.id).due, true);
});

test("after 14 days the app proposes a daily goal from your own days", async () => {
  nz("2026-12-03T10:00:00");
  const { c, gym } = await setUp("hana");
  for (let d = 0; d < 14; d++) {
    const date = new Date(Date.UTC(2026, 11, 3 + d)).toISOString().slice(0, 10);
    nz(`${date}T19:00:00`);
    if (d % 2 === 0) {
      const today = await c.ok("POST", "/today/items", { taskId: gym.id });
      await c.ok("POST", `/today/items/${find(today, "Climb at the gym").id}/pop`);
    }
  }
  nz("2026-12-17T09:00:00");
  const today = await c.ok("GET", "/today");
  assert.equal(today.goalProposal, 30); // 35 on active days × 0.9 = 31.5 → 30
  await c.ok("PUT", "/settings", { goalPoints: 30 });
  assert.equal((await c.ok("GET", "/today")).goalProposal, null);
});

test("one person can't touch another's pack", async () => {
  nz("2026-12-03T10:00:00");
  const a = await setUp("ivy");
  const b = await setUp("jack");
  const today = await a.c.ok("POST", "/today/items", { taskId: a.hang.id });
  const id = today.pack.items[0].id;
  assert.equal((await b.c.call("POST", `/today/items/${id}/pop`)).status, 404);
  assert.equal((await b.c.call("POST", "/today/items", { taskId: a.hang.id })).status, 404);
  assert.equal((await a.c.ok("GET", "/today")).pack.items[0].completionId, null);
});

test("editing a task updates its unpopped pill today, and archiving takes it off", async () => {
  nz("2026-12-03T10:00:00");
  const { c, hang, vacuum } = await setUp("kai");
  let today = await c.ok("POST", "/today/items", { items: [{ taskId: hang.id }, { taskId: vacuum.id }] });
  await c.ok("PUT", `/tasks/${hang.id}`, { name: "10-minute hang", level: 1 });
  today = await c.ok("GET", "/today");
  assert.equal(find(today, "10-minute hang").name, "10-minute hang");
  assert.equal(today.pack.items[0].level, 1);
  const pop = await c.ok("POST", `/today/items/${find(today, "Vacuum").id}/pop`);
  assert.equal(pop.today.earnedThisPeriodCents, 300);
  await c.ok("PUT", `/tasks/${vacuum.id}`, { name: "Vacuum the house" }); // popped pills keep their name
  await c.ok("PUT", `/tasks/${hang.id}`, { archived: true });
  today = await c.ok("GET", "/today");
  assert.deepEqual(today.pack.items.map((i: { name: string }) => i.name), ["Vacuum"]);
});

test("theme stats and the payday breakdown by category", async () => {
  nz("2026-12-03T09:00:00");
  const { c, hang, vacuum, dishes } = await setUp("lena");
  await c.ok("PUT", "/settings", { nextPayday: "2026-12-05", payFrequency: "weekly", goalEnabled: false });
  const today = await c.ok("POST", "/today/items", { items: [{ taskId: hang.id }, { taskId: vacuum.id }, { taskId: dishes.id }] });
  for (const n of ["5-minute hang", "Vacuum", "Dishes"]) {
    const t = await c.ok("GET", "/today");
    await c.ok("POST", `/today/items/${find(t, n).id}/pop`);
  }
  const stats = await c.ok("GET", "/stats/groups");
  assert.deepEqual(stats[hang.groupId], { pops: 1, points: 10, cents: 0 });
  assert.deepEqual(stats[vacuum.groupId], { pops: 2, points: 0, cents: 450 });
  void today;

  nz("2026-12-05T08:00:00");
  const detail = await c.ok("GET", "/periods/2026-12-05");
  assert.equal(detail.period.payoutCents, 450);
  assert.deepEqual(detail.byGroup.map((g: { name: string; cents: number }) => [g.name, g.cents]), [["Cleaning", 450]]);
  assert.equal(detail.chores, 2);
  assert.equal((await c.call("GET", "/periods/2026-13-99")).status, 404);
});

test("profile stats and data export", async () => {
  nz("2026-12-03T09:00:00");
  const { c, hang, vacuum } = await setUp("mia");
  await c.ok("POST", "/today/items", { items: [{ taskId: hang.id }, { taskId: vacuum.id }] });
  for (const n of ["5-minute hang", "Vacuum"]) {
    const t = await c.ok("GET", "/today");
    await c.ok("POST", `/today/items/${find(t, n).id}/pop`);
  }
  nz("2026-12-04T09:00:00");
  let t = await c.ok("POST", "/today/items", { taskId: hang.id });
  await c.ok("POST", `/today/items/${find(t, "5-minute hang").id}/pop`);

  const p = await c.ok("GET", "/stats/profile");
  assert.equal(p.totalPops, 3);
  assert.equal(p.totalPoints, 20);
  assert.equal(p.activeDays, 2);
  assert.equal(p.bestDayPoints, 10);
  assert.equal(p.week.length, 7);
  assert.equal(p.week[6].date, "2026-12-04");
  assert.equal(p.week[5].cents, 300);
  assert.equal(p.top[0].name, "5-minute hang");
  assert.equal(p.top[0].pops, 2);

  const data = await c.ok("GET", "/export");
  assert.equal(data.completions.length, 3);
  assert.equal(data.user.email, "mia@example.com");
  void t; t = null;
});

test("start over wipes everything and sends you back to onboarding", async () => {
  nz("2026-12-03T09:00:00");
  const { c, hang } = await setUp("noa");
  const t = await c.ok("POST", "/today/items", { taskId: hang.id });
  await c.ok("POST", `/today/items/${find(t, "5-minute hang").id}/pop`);
  assert.equal((await c.call("POST", "/account/start-over", { confirm: "yes" })).status, 400);
  await c.ok("POST", "/account/start-over", { confirm: "start over" });
  const me = await c.ok("GET", "/me");
  assert.equal(me.settings.onboarded, false);
  assert.equal(me.user.name, "noa");
  const data = await c.ok("GET", "/export");
  for (const k of ["groups", "tasks", "days", "completions", "payPeriods"]) assert.equal(data[k].length, 0, k);
  assert.equal((await c.ok("GET", "/today")).pack.items.length, 0);
});

test("monthly totals: kept on pop and undo, built once from older pops, and the calendar month", async () => {
  nz("2026-11-30T09:00:00");
  const { c, hang, vacuum } = await setUp("ari");
  let t = await c.ok("POST", "/today/items", { items: [{ taskId: hang.id }, { taskId: vacuum.id }] });
  await c.ok("POST", `/today/items/${find(t, "5-minute hang").id}/pop`);
  await c.ok("POST", `/today/items/${find(t, "Vacuum").id}/pop`);

  // Pretend these pops came from before monthly totals existed
  const keys = [...(store as unknown as { data: Map<string, unknown> }).data.keys()];
  for (const k of keys) if (/\/months\/|\/meta\/stats$/.test(k)) await store.remove(k);

  nz("2026-12-01T09:00:00");
  t = await c.ok("POST", "/today/items", { taskId: hang.id });
  await c.ok("POST", `/today/items/${find(t, "5-minute hang").id}/pop`);
  let p = await c.ok("GET", "/stats/profile");
  assert.equal(p.totalPops, 3, "older pops counted once, newer pop not double-counted");
  assert.equal(p.totalPoints, 20);
  assert.equal(p.activeDays, 2);

  // Undo takes it back off
  t = await c.ok("POST", "/today/items", { taskId: vacuum.id });
  await c.ok("POST", `/today/items/${find(t, "Vacuum").id}/pop`);
  await c.ok("POST", `/today/items/${find(t, "Vacuum").id}/undo`);
  p = await c.ok("GET", "/stats/profile");
  assert.equal(p.totalPops, 3);

  const nov = await c.ok("GET", "/stats/month/2026-11");
  assert.deepEqual(nov.days["2026-11-30"], { points: 10, cents: 300, pops: 2 });
  const dec = await c.ok("GET", "/stats/month/2026-12");
  assert.deepEqual(Object.keys(dec.days), ["2026-12-01"]);
  assert.equal((await c.call("GET", "/stats/month/2026-13")).status, 400);
});

test("a pop saved offline counts for the day it happened, even if sent after 3am", async () => {
  nz("2026-12-04T23:30:00");
  const { c, hang } = await setUp("kai");
  const t = await c.ok("POST", "/today/items", { taskId: hang.id });
  const id = find(t, "5-minute hang").id;
  const at = new Date("2026-12-04T23:40:00+13:00").toISOString();
  nz("2026-12-05T07:10:00"); // back online the next morning
  const r = await c.ok("POST", `/today/items/${id}/pop`, { at });
  assert.equal(r.completion.date, "2026-12-04");
  assert.equal(r.completion.poppedAt, at);
  const p = await c.ok("GET", "/stats/profile");
  assert.equal(p.week.find((d: { date: string }) => d.date === "2026-12-04").pops, 1);
  // Too old, or from the future
  assert.equal((await c.call("POST", `/today/items/${id}/pop`, { at: new Date("2026-12-01T10:00:00+13:00").toISOString() })).status, 409);
  assert.equal((await c.call("POST", `/today/items/${id}/pop`, { at: new Date("2026-12-06T10:00:00+13:00").toISOString() })).status, 409);
});

test("chores can earn points instead of money", async () => {
  nz("2026-12-04T10:00:00");
  const c = client();
  await c.ok("POST", "/auth/google", { credential: "pip" });
  // No payday needed when chores earn points
  await c.ok("POST", "/onboarding", {
    personalOn: false, householdOn: true, choreRewards: "points",
    chores: [{ name: "Vacuum", level: 1, frequency: "weekly", preferredDay: null, category: "Cleaning", colour: "cleaning" }],
  });
  let me = await c.ok("GET", "/me");
  assert.equal(me.settings.choreRewards, "points");
  assert.equal(me.settings.nextPayday, null);
  const [vac] = await c.ok("GET", "/tasks");
  const t = await c.ok("POST", "/today/items", { taskId: vac.id });
  const r = await c.ok("POST", `/today/items/${find(t, "Vacuum").id}/pop`);
  assert.equal(r.completion.points, 20, "a Medium chore earns Medium points");
  assert.equal(r.completion.cents, 0);

  // Switching to money needs a future payday, and starts a fresh pay period
  assert.equal((await c.call("PUT", "/settings", { choreRewards: "money" })).status, 409);
  me = await c.ok("PUT", "/settings", { choreRewards: "money", nextPayday: "2026-12-18" });
  assert.equal(me.periodStart, "2026-12-04");
  const t2 = await c.ok("POST", "/today/items", { taskId: vac.id });
  const r2 = await c.ok("POST", `/today/items/${find(t2, "Vacuum").id}/pop`);
  assert.ok(r2.completion.cents > 0);
  assert.equal(r2.completion.points, 0);

  // Back to points: no pay periods close, even past the payday
  await c.ok("PUT", "/settings", { choreRewards: "points" });
  nz("2026-12-20T10:00:00");
  const bank = await c.ok("GET", "/bank");
  assert.equal(bank.readyToPay.length, 0);
});

test("delete my account removes everything, signs out, and a new sign-in starts fresh", async () => {
  nz("2026-12-04T09:00:00");
  const { c, hang } = await setUp("zed");
  const t = await c.ok("POST", "/today/items", { taskId: hang.id });
  await c.ok("POST", `/today/items/${find(t, "5-minute hang").id}/pop`);
  await c.ok("PUT", "/me", { name: "Zed Z" });
  assert.equal((await c.call("POST", "/account/delete", { confirm: "yes" })).status, 400);
  await c.ok("POST", "/account/delete", { confirm: "delete my account" });
  assert.equal((await c.call("GET", "/me")).status, 401, "signed out");
  const left = [...(store as unknown as { data: Map<string, unknown> }).data.keys()].filter((k) => k.includes("zed"));
  assert.deepEqual(left, [], "nothing left under the account");
  await c.ok("POST", "/auth/google", { credential: "zed" });
  const me = await c.ok("GET", "/me");
  assert.equal(me.user.name, "zed", "a fresh account, not the old name");
  assert.equal(me.settings.onboarded, false);
});
