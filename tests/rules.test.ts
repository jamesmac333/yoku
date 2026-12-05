import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appDate, calibrateGoal, dueScore, goalReview, nextPaydayAfter, payout, rewardFor, roundToFiftyCents, suggestPrices,
} from "../src/shared/rules.ts";
import { DEFAULT_SETTINGS } from "../src/shared/model.ts";

test("the day turns over at 3am, not midnight (NZ time)", () => {
  // 2:30am Friday 4 Dec in Auckland (UTC+13) is still Thursday's day
  assert.equal(appDate(new Date("2026-12-03T13:30:00Z"), "Pacific/Auckland", 3), "2026-12-03");
  // 3:05am Friday is Friday
  assert.equal(appDate(new Date("2026-12-03T14:05:00Z"), "Pacific/Auckland", 3), "2026-12-04");
});

test("points per pop: household habits earn 1.5×, one-offs plain points", () => {
  assert.deepEqual(rewardFor({ side: "personal", level: 2, oneOff: false }, DEFAULT_SETTINGS), { points: 35, cents: 0 });
  assert.deepEqual(rewardFor({ side: "household", level: 1, oneOff: false }, DEFAULT_SETTINGS), { points: 30, cents: 0 });
  assert.deepEqual(rewardFor({ side: "household", level: 0, oneOff: false }, DEFAULT_SETTINGS), { points: 15, cents: 0 });
  assert.deepEqual(rewardFor({ side: "household", level: 3, oneOff: false }, DEFAULT_SETTINGS), { points: 75, cents: 0 });
  assert.deepEqual(rewardFor({ side: "household", level: 3, oneOff: true }, DEFAULT_SETTINGS), { points: 50, cents: 0 });
});

test("prices round to 50c and keep the level weights", () => {
  assert.equal(roundToFiftyCents(149), 150);
  assert.equal(roundToFiftyCents(10), 50);
  const chores = [
    { level: 1 as const, frequency: "daily" as const },
    { level: 2 as const, frequency: "weekly" as const },
    { level: 0 as const, frequency: "weekly" as const },
  ];
  const [easy, medium, hard, extreme] = suggestPrices(chores, 10000, "fortnightly", { enabled: false, bonusCents: 100 });
  // pool $90 over units (2*7 + 3*1 + 1*1) * 2 weeks = 36 → $2.50 a unit
  assert.deepEqual([easy, medium, hard, extreme], [250, 500, 750, 1250]);
  // a goal bonus budget lowers prices
  const withGoal = suggestPrices(chores, 10000, "fortnightly", { enabled: true, bonusCents: 100 });
  assert.ok(withGoal[0] < easy);
});

test("a typical period stays under the cap", () => {
  const chores = [
    { level: 1 as const, frequency: "daily" as const }, { level: 2 as const, frequency: "weekly" as const },
    { level: 0 as const, frequency: "daily" as const }, { level: 1 as const, frequency: "fortnightly" as const },
  ];
  const prices = suggestPrices(chores, 10000, "fortnightly", { enabled: true, bonusCents: 100 });
  const typical = chores.reduce((s, c) => s + prices[c.level] * ({ daily: 14, weekly: 2, fortnightly: 1 } as Record<string, number>)[c.frequency], 0) + 14 * 100;
  assert.ok(typical <= 10000 * 1.05, `typical ${typical}`);
});

test("due score", () => {
  const weekly = { frequency: "weekly" as const, preferredDay: null };
  assert.equal(dueScore(weekly, null, "2026-12-03"), 1); // never done = due
  assert.equal(dueScore(weekly, "2026-11-26", "2026-12-03"), 1);
  assert.ok(Math.abs(dueScore(weekly, "2026-11-30", "2026-12-03")! - 3 / 7) < 1e-9);
  // 3 Dec 2026 is a Thursday (4): preferred day adds 1
  assert.ok(Math.abs(dueScore({ frequency: "weekly", preferredDay: 4 }, "2026-11-30", "2026-12-03")! - (1 + 3 / 7)) < 1e-9);
  assert.equal(dueScore({ frequency: "adhoc", preferredDay: null }, null, "2026-12-03"), null);
});

test("daily goal calibration and payday review", () => {
  assert.equal(calibrateGoal([0, 100, 110, 90, 0, 120]), 95); // median of active days 105 × 0.9 = 94.5 → 95
  assert.equal(calibrateGoal([0, 0]), null);
  const struggling = [40, 50, 30, 95, 60, 45, 50, 40, 100, 30, 55, 60, 50, 45];
  assert.equal(goalReview(struggling, 90)?.kind, "lower");
  const flying = Array(14).fill(140);
  assert.equal(goalReview(flying, 90)?.kind, "raise");
  assert.equal(goalReview(Array(14).fill(95), 90), null);
});

test("payday pays the lower of earned and cap", () => {
  assert.equal(payout(8650, 10000), 8650);
  assert.equal(payout(12000, 10000), 10000);
});

test("next payday", () => {
  assert.equal(nextPaydayAfter("2026-12-03", "fortnightly"), "2026-12-17");
  assert.equal(nextPaydayAfter("2026-01-31", "monthly"), "2026-02-28");
});
