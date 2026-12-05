import express, { type NextFunction, type Request, type Response } from "express";
import { DEFAULT_SETTINGS, type Group, type Settings, type Task, type User } from "../src/shared/model.ts";
import { clearedSessionCookie, createSessionToken, parseCookies, readSessionToken, SESSION_COOKIE, sessionCookie } from "./session.ts";
import type { Store } from "./store.ts";
import { completeOnboarding, Conflict, newId, NotFound, Yoku, type AddInput } from "./service.ts";
import * as v from "./validate.ts";

export interface GoogleIdentity {
  sub: string;
  name: string;
  email: string;
}

export interface ApiOptions {
  store: Store;
  sessionSecret: string;
  secureCookies: boolean;
  googleClientId: string;
  devLogin: boolean;
  /** Checks a Google ID token and returns who it belongs to, or null */
  verifyGoogle: (credential: string) => Promise<GoogleIdentity | null>;
  /** The clock, so tests can move time */
  now?: () => Date;
}

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}


// Paths are always built from the verified session user id, never from anything the app sends.
const userDoc = (uid: string) => `users/${uid}`;
const settingsDoc = (uid: string) => `users/${uid}/meta/settings`;
const tasksCol = (uid: string) => `users/${uid}/tasks`;
const groupsCol = (uid: string) => `users/${uid}/groups`;
const safeId = (id: string) => {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) throw new v.BadInput("Not found.");
  return id;
};

export function createApi(o: ApiOptions) {
  const clock = o.now ?? (() => new Date());
  const now = () => clock().toISOString();
  const yoku = (req: Request) => new Yoku(o.store, req.userId!, clock);
  const api = express.Router();
  api.use(express.json({ limit: "64kb" }));

  // Simple sign-in rate limit per address
  const attempts = new Map<string, number[]>();
  const limited = (req: Request) => {
    const key = (req.get("x-forwarded-for") || req.socket.remoteAddress || "?").split(",")[0].trim();
    const recent = (attempts.get(key) || []).filter((t) => t > Date.now() - 10 * 60_000);
    recent.push(Date.now());
    attempts.set(key, recent);
    return recent.length > 30;
  };

  // Google's redirect sign-in, used by the Home Screen app (popups can't report back there).
  // Google posts a form here, so it comes before the x-yoku check; the ID token is the proof,
  // plus Google's double-submit cookie when the browser sends it.
  api.post("/auth/google/redirect", express.urlencoded({ extended: false, limit: "16kb" }), async (req, res) => {
    const fail = () => res.redirect(303, "/?signin=failed");
    if (limited(req)) return fail();
    const credential = req.body?.credential;
    if (typeof credential !== "string" || credential.length > 4096) return fail();
    const cookie = parseCookies(req.headers.cookie).g_csrf_token;
    if (cookie && cookie !== req.body?.g_csrf_token) return fail();
    const identity = await o.verifyGoogle(credential).catch(() => null);
    if (!identity) return fail();
    await signIn(res, identity);
    res.redirect(303, "/");
  });

  // Writes must come from our own app: browsers can't add this header cross-site without a CORS preflight we never allow.
  api.use((req, res, next) => {
    if (req.method !== "GET" && req.get("x-yoku") !== "1") return res.status(403).json({ error: "Request refused." });
    next();
  });

  // Who is calling, from the signed session cookie
  api.use((req, _res, next) => {
    req.userId = readSessionToken(parseCookies(req.headers.cookie)[SESSION_COOKIE], o.sessionSecret) ?? undefined;
    next();
  });


  async function signIn(res: Response, identity: GoogleIdentity) {
    const uid = identity.sub;
    const existing = await o.store.get<User>(userDoc(uid));
    const user: User = existing
      ? { ...existing, email: identity.email } // keep the name they chose; email follows Google
      : { id: uid, name: identity.name || identity.email.split("@")[0], email: identity.email, createdAt: now() };
    await o.store.set(userDoc(uid), user);
    if (!(await o.store.get(settingsDoc(uid)))) await o.store.set(settingsDoc(uid), DEFAULT_SETTINGS);
    res.setHeader("Set-Cookie", sessionCookie(createSessionToken(uid, o.sessionSecret), o.secureCookies));
    return user;
  }

  // Public: what the sign-in screen needs
  api.get("/config", (_req, res) => {
    res.json({ googleClientId: o.googleClientId, devLogin: o.devLogin });
  });

  api.post("/auth/google", async (req, res) => {
    if (limited(req)) return res.status(429).json({ error: "Too many tries. Wait a few minutes." });
    const credential = req.body?.credential;
    if (typeof credential !== "string" || credential.length > 4096) return res.status(400).json({ error: "Sign-in failed." });
    const identity = await o.verifyGoogle(credential).catch(() => null);
    if (!identity) return res.status(401).json({ error: "Google sign-in couldn't be checked. Try again." });
    await signIn(res, identity);
    res.json({ ok: true });
  });

  if (o.devLogin) {
    api.post("/auth/dev", async (_req, res) => {
      await signIn(res, { sub: "dev-user-0001", name: "James", email: "dev@example.com" });
      res.json({ ok: true });
    });
  }

  api.post("/auth/signout", (_req, res) => {
    res.setHeader("Set-Cookie", clearedSessionCookie(o.secureCookies));
    res.json({ ok: true });
  });

  // Everything below needs a signed-in user
  api.use((req, res, next) => {
    if (!req.userId) return res.status(401).json({ error: "Please sign in.", code: "AUTH_REQUIRED" });
    next();
  });

  const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

  async function settingsOf(uid: string): Promise<Settings> {
    return { ...DEFAULT_SETTINGS, ...((await o.store.get<Settings>(settingsDoc(uid))) || {}) };
  }

  api.get("/me", wrap(async (req, res) => {
    const user = await o.store.get<User>(userDoc(req.userId!));
    if (!user) {
      res.setHeader("Set-Cookie", clearedSessionCookie(o.secureCookies));
      return res.status(401).json({ error: "Please sign in.", code: "AUTH_REQUIRED" });
    }
    await yoku(req).retireMoney();
    res.json({ user, settings: await settingsOf(req.userId!) });
  }));

  api.put("/me", wrap(async (req, res) => {
    const user = await o.store.get<User>(userDoc(req.userId!));
    if (!user) return res.status(404).json({ error: "Not found." });
    const updated = { ...user, name: v.text(req.body?.name, "Name", 40) };
    await o.store.set(userDoc(req.userId!), updated);
    res.json(updated);
  }));

  api.put("/settings", wrap(async (req, res) => {
    res.json(await yoku(req).saveSettings(v.settingsPatch(req.body)));
  }));

  // Themes (personal) and categories (household)
  api.get("/groups", wrap(async (req, res) => {
    res.json(await o.store.list<Group>(groupsCol(req.userId!)));
  }));

  api.post("/groups", wrap(async (req, res) => {
    const g: Group = {
      id: newId(), side: v.side(req.body?.side), name: v.text(req.body?.name, "Name", 40),
      colour: v.colour(req.body?.colour), archived: false, createdAt: now(),
    };
    await o.store.set(`${groupsCol(req.userId!)}/${g.id}`, g);
    res.status(201).json(g);
  }));

  // Tasks and chores
  api.get("/tasks", wrap(async (req, res) => {
    res.json(await o.store.list<Task>(tasksCol(req.userId!)));
  }));

  api.post("/tasks", wrap(async (req, res) => {
    const uid = req.userId!;
    const b = req.body || {};
    const groupId = safeId(String(b.groupId ?? ""));
    if (!(await o.store.get(`${groupsCol(uid)}/${groupId}`))) throw new v.BadInput("That habit doesn't exist.");
    const t: Task = {
      id: newId(), side: v.side(b.side), groupId, name: v.text(b.name, "Task"), level: v.level(b.level),
      frequency: v.frequency(b.frequency), preferredDay: v.weekday(b.preferredDay), repeatable: b.repeatable === true,
      archived: false, priceCents: null, memberId: uid, lastDone: null, createdAt: now(), updatedAt: now(),
    };
    await o.store.set(`${tasksCol(uid)}/${t.id}`, t);
    if (t.side === "household") await yoku(req).reprice();
    res.status(201).json(t);
  }));

  api.put("/tasks/:id", wrap(async (req, res) => {
    const uid = req.userId!;
    const docPath = `${tasksCol(uid)}/${safeId(req.params.id)}`;
    const t = await o.store.get<Task>(docPath);
    if (!t) return res.status(404).json({ error: "Not found." });
    const b = req.body || {};
    const next: Task = { ...t, updatedAt: now() };
    if ("name" in b) next.name = v.text(b.name, "Task");
    if ("level" in b) next.level = v.level(b.level);
    if ("frequency" in b) next.frequency = v.frequency(b.frequency);
    if ("preferredDay" in b) next.preferredDay = v.weekday(b.preferredDay);
    if ("repeatable" in b) next.repeatable = b.repeatable === true;
    if ("archived" in b) next.archived = b.archived === true;
    if ("groupId" in b) {
      const gid = safeId(String(b.groupId));
      if (!(await o.store.get(`${groupsCol(uid)}/${gid}`))) throw new v.BadInput("That habit doesn't exist.");
      next.groupId = gid;
    }
    if ("priceCents" in b) {
      if (b.priceCents !== null && !(Number.isInteger(b.priceCents) && b.priceCents >= 0 && b.priceCents <= 100_000)) throw new v.BadInput("Price isn't valid.");
      next.priceCents = b.priceCents;
    }
    await o.store.set(docPath, next);
    // A new household job, or one that's harder, more frequent or gone, moves what each level pays
    const pricing = ["level", "frequency", "archived", "groupId", "priceCents"].some((k) => k in b);
    if (pricing && (t.side === "household" || next.side === "household")) await yoku(req).reprice();
    await yoku(req).syncTaskInPack(next);
    res.json(next);
  }));

  api.put("/groups/:id", wrap(async (req, res) => {
    const docPath = `${groupsCol(req.userId!)}/${safeId(req.params.id)}`;
    const g = await o.store.get<Group>(docPath);
    if (!g) return res.status(404).json({ error: "Not found." });
    const b = req.body || {};
    const next: Group = { ...g };
    if ("name" in b) next.name = v.text(b.name, "Name", 40);
    if ("colour" in b) next.colour = v.colour(b.colour);
    if ("archived" in b) next.archived = b.archived === true;
    await o.store.set(docPath, next);
    if (next.side === "household" && next.archived !== g.archived) await yoku(req).reprice();
    res.json(next);
  }));

  api.post("/onboarding", wrap(async (req, res) => {
    res.json(await completeOnboarding(o.store, req.userId!, v.onboarding(req.body), clock));
  }));

  // Today's pack
  const addInput = (b: unknown): AddInput => {
    const x = (b || {}) as Record<string, unknown>;
    if (typeof x.taskId === "string") return { taskId: safeId(x.taskId) };
    const one = x.oneOff as Record<string, unknown> | undefined;
    if (one && typeof one === "object") return { oneOff: { name: v.text(one.name, "One-off"), level: v.level(one.level) } };
    throw new v.BadInput("Pick a task or write a one-off.");
  };
  const itemId = (req: Request) => safeId(req.params.itemId);

  api.get("/today", wrap(async (req, res) => res.json(await yoku(req).todayView())));
  api.post("/today/items", wrap(async (req, res) => {
    const b = req.body || {};
    const inputs = Array.isArray(b.items) ? b.items.slice(0, 30).map(addInput) : [addInput(b)];
    res.json(await yoku(req).add(inputs));
  }));
  api.delete("/today/items/:itemId", wrap(async (req, res) => res.json(await yoku(req).remove(itemId(req)))));

  // One-offs scheduled for a later day
  api.get("/scheduled", wrap(async (req, res) => res.json(await yoku(req).scheduledOneOffs())));
  api.post("/scheduled", wrap(async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (!v.isDate(b.date)) throw new v.BadInput("Pick a day for it.");
    res.status(201).json(await yoku(req).scheduleOneOff(v.text(b.name, "One-off"), v.level(b.level), b.date as string));
  }));
  api.delete("/scheduled/:id", wrap(async (req, res) => res.json(await yoku(req).cancelScheduled(String(req.params.id)))));
  api.post("/today/items/:itemId/swap", wrap(async (req, res) => res.json(await yoku(req).swap(itemId(req), addInput(req.body)))));
  api.post("/today/items/:itemId/pop", wrap(async (req, res) => {
    const at = req.body?.at;
    if (at !== undefined && (typeof at !== "string" || at.length > 40)) throw new v.BadInput("Bad pop time.");
    res.json(await yoku(req).pop(itemId(req), at));
  }));
  api.post("/today/items/:itemId/undo", wrap(async (req, res) => res.json(await yoku(req).undo(itemId(req)))));
  api.post("/today/confirm", wrap(async (req, res) => res.json(await yoku(req).confirm())));
  api.put("/today/energy", wrap(async (req, res) => {
    const e = (req.body as { energy?: unknown })?.energy;
    if (e !== "low" && e !== "steady" && e !== "bright") throw new v.BadInput("Pick low, steady or bright.");
    await yoku(req).setEnergy(e);
    res.status(204).end();
  }));
  api.get("/recommendations", wrap(async (req, res) => res.json(await yoku(req).recommendations())));

  // Money
  api.get("/bank", wrap(async (req, res) => res.json(await yoku(req).bank())));
  // Treat shop
  const treatId = (req: express.Request) => {
    const id = String(req.params.id);
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) throw new v.BadInput("Not found.");
    return id;
  };
  api.get("/shop", wrap(async (req, res) => res.json(await yoku(req).shop())));
  api.post("/shop/treats", wrap(async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    res.status(201).json(await yoku(req).stockTreat({ name: v.text(b.name, "Treat", 40), tier: v.tier(b.tier), nudge: v.nudge(b.nudge ?? 0), icon: v.treatIcon(b.icon), colour: v.colour(b.colour) }));
  }));
  api.put("/shop/treats/:id", wrap(async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const patch: Parameters<ReturnType<typeof yoku>["updateTreat"]>[1] = {};
    if (b.name !== undefined) patch.name = v.text(b.name, "Treat", 40);
    if (b.tier !== undefined) patch.tier = v.tier(b.tier);
    if (b.nudge !== undefined) patch.nudge = v.nudge(b.nudge);
    if (b.icon !== undefined) patch.icon = v.treatIcon(b.icon);
    if (b.colour !== undefined) patch.colour = v.colour(b.colour);
    res.json(await yoku(req).updateTreat(treatId(req), patch));
  }));
  api.delete("/shop/treats/:id", wrap(async (req, res) => res.json(await yoku(req).removeTreat(treatId(req)))));
  api.post("/shop/checkout", wrap(async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (!Number.isInteger(b.total) || (b.total as number) < 0) throw new v.BadInput("Total is missing.");
    res.json(await yoku(req).checkout(v.basket(b.items), b.total as number));
  }));
  api.post("/shop/tickets/:id/use", wrap(async (req, res) => res.json(await yoku(req).useTicket(treatId(req)))));

  api.get("/stats/week", wrap(async (req, res) => res.json(await yoku(req).weekWrap())));
  api.get("/stats/profile", wrap(async (req, res) => {
    res.json(await yoku(req).profile());
  }));

  api.post("/account/start-over", wrap(async (req, res) => {
    if (req.body?.confirm !== "start over") throw new v.BadInput('Type "start over" to confirm.');
    await yoku(req).startOver();
    res.json({ ok: true });
  }));

  api.get("/stats/month/:ym", wrap(async (req, res) => {
    const ym = String(req.params.ym);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) throw new v.BadInput("Use a month like 2026-12.");
    res.json(await yoku(req).month(ym));
  }));

  api.post("/account/delete", wrap(async (req, res) => {
    if (req.body?.confirm !== "delete my account") throw new v.BadInput('Type "delete my account" to confirm.');
    await yoku(req).deleteAccount();
    res.setHeader("Set-Cookie", clearedSessionCookie(o.secureCookies));
    res.json({ ok: true });
  }));

  api.get("/export", wrap(async (req, res) => {
    res.setHeader("content-disposition", 'attachment; filename="yoku-data.json"');
    res.json({ exportedAt: now(), ...(await yoku(req).exportAll()) });
  }));

  api.get("/stats/groups", wrap(async (req, res) => res.json(await yoku(req).groupStats())));
  api.get("/periods/:id", wrap(async (req, res) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.id)) throw new NotFound("That payday doesn't exist.");
    res.json(await yoku(req).periodDetail(req.params.id));
  }));
  api.post("/periods/:id/paid", wrap(async (req, res) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.id)) throw new NotFound("That payday doesn't exist.");
    res.json(await yoku(req).markPaid(req.params.id));
  }));

  api.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof v.BadInput) return res.status(400).json({ error: err.message });
    if (err instanceof NotFound) return res.status(404).json({ error: err.message });
    if (err instanceof Conflict) return res.status(409).json({ error: err.message });
    // A structured line marked ERROR, which Google Cloud's error alert watches for (no personal data, just where and what)
    console.error(JSON.stringify({ severity: "ERROR", message: err instanceof Error ? err.stack ?? err.message : String(err), method: req.method, path: req.baseUrl + req.route?.path }));
    res.status(500).json({ error: "Something went wrong. Try again." });
  });

  api.use((_req, res) => res.status(404).json({ error: "Not found." }));
  return api;
}
