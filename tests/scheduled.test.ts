import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createApi } from "../server/api.ts";
import { MemoryStore } from "../server/store.ts";

test("a one-off scheduled for tomorrow is in tomorrow's pack, and can be cancelled before then", async () => {
  let now = new Date("2026-12-04T21:00:00Z"); // Saturday 5 Dec, 10am in Auckland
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
    return { status: r.status, body: await r.json() };
  };
  try {
    await call("POST", "/auth/google", { credential: "james" });
    await call("POST", "/onboarding", { personalOn: true, householdOn: false, choreRewards: "points", themes: [{ name: "Get fitter", colour: "fitness", steps: [{ name: "Run", level: 1, frequency: "daily", preferredDay: null }] }], chores: [], money: {} });

    // Not for today or the past
    assert.equal((await call("POST", "/scheduled", { name: "Buy cat treats", level: 0, date: "2026-12-05" })).status, 400);
    const made = await call("POST", "/scheduled", { name: "Buy cat treats", level: 0, date: "2026-12-06" });
    assert.equal(made.status, 201);
    assert.deepEqual(made.body.map((x: { name: string }) => x.name), ["Buy cat treats"]);
    await call("POST", "/scheduled", { name: "Book vet", level: 1, date: "2026-12-09" });

    // Not in today's pack
    assert.equal((await call("GET", "/today")).body.pack.items.length, 0);

    // Cancel one
    const vet = (await call("GET", "/scheduled")).body.find((x: { name: string }) => x.name === "Book vet");
    assert.deepEqual((await call("DELETE", `/scheduled/${vet.id}`)).body.map((x: { name: string }) => x.name), ["Buy cat treats"]);

    // Next morning it's waiting in the pack, and no longer "coming up"
    now = new Date("2026-12-05T19:00:00Z"); // Sunday 6 Dec, 8am
    const items = (await call("GET", "/today")).body.pack.items;
    assert.deepEqual(items.map((i: { name: string; scheduled?: boolean }) => [i.name, i.scheduled]), [["Buy cat treats", true]]);
    assert.deepEqual((await call("GET", "/scheduled")).body, []);
    // And it pops like any one-off
    assert.equal((await call("POST", `/today/items/${items[0].id}/pop`, {})).status, 200);
  } finally {
    server.close();
  }
});
