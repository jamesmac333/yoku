import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appDate, calibrateGoal, dueScore, goalReview, rewardFor,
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

