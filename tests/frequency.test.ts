import assert from "node:assert/strict";
import { test } from "node:test";
import * as v from "../server/validate.ts";
import { dueScore, frequencyLabel, likelyEarnings, pricesForGoal, takesDay } from "../src/shared/rules.ts";

test("times a week: accepted, labelled, and counted for prices and suggestions", () => {
  assert.equal(v.frequency("x3"), "x3");
  assert.throws(() => v.frequency("x9"));
  assert.equal(frequencyLabel("x3"), "3× a week");
  assert.equal(frequencyLabel("adhoc"), "Random");
  assert.equal(takesDay("x4"), false);
  assert.equal(takesDay("weekly"), true);

  // Three times a week earns three times what once a week does
  const prices = [150, 300, 450, 750];
  assert.equal(likelyEarnings([{ level: 1, frequency: "x3" }], prices, "weekly"), 3 * likelyEarnings([{ level: 1, frequency: "weekly" }], prices, "weekly"));
  const goal = pricesForGoal([{ level: 0, frequency: "x4" }, { level: 1, frequency: "weekly" }], 4000, "fortnightly");
  assert.ok(Math.abs(likelyEarnings([{ level: 0, frequency: "x4" }, { level: 1, frequency: "weekly" }], goal, "fortnightly") - 4000) <= 400);

  // Done two days ago: a three-times-a-week task is due again, a weekly one isn't yet
  const x3 = dueScore({ frequency: "x3", preferredDay: null }, "2026-12-02", "2026-12-04");
  const wk = dueScore({ frequency: "weekly", preferredDay: null }, "2026-12-02", "2026-12-04");
  assert.ok(x3 !== null && wk !== null && x3 > wk, `${x3} vs ${wk}`);
});
