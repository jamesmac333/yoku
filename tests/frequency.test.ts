import assert from "node:assert/strict";
import { test } from "node:test";
import * as v from "../server/validate.ts";
import { dueScore, frequencyLabel, takesDay } from "../src/shared/rules.ts";

test("times a week: accepted, labelled, and counted for suggestions", () => {
  assert.equal(v.frequency("x3"), "x3");
  assert.throws(() => v.frequency("x9"));
  assert.equal(frequencyLabel("x3"), "3× a week");
  assert.equal(frequencyLabel("adhoc"), "Random");
  assert.equal(takesDay("x4"), false);
  assert.equal(takesDay("weekly"), true);

  // Done two days ago: a three-times-a-week task is due again, a weekly one isn't yet
  const x3 = dueScore({ frequency: "x3", preferredDay: null }, "2026-12-02", "2026-12-04");
  const wk = dueScore({ frequency: "weekly", preferredDay: null }, "2026-12-02", "2026-12-04");
  assert.ok(x3 !== null && wk !== null && x3 > wk, `${x3} vs ${wk}`);
});
