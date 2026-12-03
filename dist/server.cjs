"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express2 = __toESM(require("express"), 1);
var import_path2 = __toESM(require("path"), 1);

// server/api.ts
var import_crypto2 = __toESM(require("crypto"), 1);
var import_express = __toESM(require("express"), 1);

// src/shared/model.ts
var FREQUENCIES = ["daily", "weekly", "fortnightly", "monthly", "adhoc"];
var PAY_FREQUENCIES = ["weekly", "fortnightly", "monthly"];
var COLOURS = [
  "fitness",
  "creative",
  "health",
  "hobby",
  "learning",
  "social",
  "garden",
  "cleaning",
  "cooking",
  "laundry",
  "organising",
  "pets"
];
var DEFAULT_SETTINGS = {
  onboarded: false,
  personalOn: true,
  householdOn: true,
  timeZone: "Pacific/Auckland",
  dayStartHour: 3,
  payFrequency: "fortnightly",
  nextPayday: null,
  payCapCents: 1e4,
  goalEnabled: true,
  goalPoints: null,
  goalBonusCents: 100,
  pricesCents: [150, 300, 450, 750],
  sound: true,
  haptics: true,
  reducedMotion: false
};

// server/session.ts
var import_crypto = __toESM(require("crypto"), 1);
var SESSION_COOKIE = "yoku_session";
var SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1e3;
function sign(payload, secret) {
  return import_crypto.default.createHmac("sha256", secret).update(payload).digest("base64url");
}
function createSessionToken(userId, secret, now2 = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ u: userId, exp: now2 + SESSION_TTL_MS })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}
function readSessionToken(token, secret, now2 = Date.now()) {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !import_crypto.default.timingSafeEqual(expected, given)) return null;
  try {
    const { u, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof u !== "string" || !u || typeof exp !== "number" || exp < now2) return null;
    return u;
  } catch {
    return null;
  }
}
function parseCookies(header) {
  const out = {};
  for (const part of (header || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function sessionCookie(token, secure) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1e3)}${secure ? "; Secure" : ""}`;
}
function clearedSessionCookie(secure) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

// server/validate.ts
var BadInput = class extends Error {
};
var isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
var isCents = (v, max = 1e6) => Number.isInteger(v) && v >= 0 && v <= max;
function text(v, field, max = 80) {
  if (typeof v !== "string") throw new BadInput(`${field} is missing.`);
  const s = v.trim().replace(/\s+/g, " ");
  if (!s) throw new BadInput(`${field} can't be empty.`);
  if (s.length > max) throw new BadInput(`${field} is too long.`);
  return s;
}
var level = (v) => {
  if (v === 0 || v === 1 || v === 2 || v === 3) return v;
  throw new BadInput("Difficulty must be Easy, Medium, Hard or Extreme.");
};
var frequency = (v) => {
  if (FREQUENCIES.includes(v)) return v;
  throw new BadInput("How often isn't one of the options.");
};
var side = (v) => {
  if (v === "personal" || v === "household") return v;
  throw new BadInput("Side must be personal or household.");
};
var weekday = (v) => {
  if (v === null || v === void 0) return null;
  if (Number.isInteger(v) && v >= 0 && v <= 6) return v;
  throw new BadInput("Preferred day isn't valid.");
};
var colour = (v) => {
  if (COLOURS.includes(v)) return v;
  throw new BadInput("Colour isn't valid.");
};
function settingsPatch(body) {
  if (!isObj(body)) throw new BadInput("Expected an object.");
  const out = {};
  for (const [k, v] of Object.entries(body)) {
    switch (k) {
      case "onboarded":
      case "personalOn":
      case "householdOn":
      case "goalEnabled":
      case "sound":
      case "haptics":
      case "reducedMotion":
        if (typeof v !== "boolean") throw new BadInput(`${k} must be true or false.`);
        out[k] = v;
        break;
      case "timeZone":
        if (typeof v !== "string") throw new BadInput("Time zone isn't valid.");
        try {
          new Intl.DateTimeFormat("en", { timeZone: v });
        } catch {
          throw new BadInput("Time zone isn't valid.");
        }
        out.timeZone = v;
        break;
      case "dayStartHour":
        if (!Number.isInteger(v) || v < 0 || v > 6) throw new BadInput("The day can reset between midnight and 6am.");
        out.dayStartHour = v;
        break;
      case "payFrequency":
        if (!PAY_FREQUENCIES.includes(v)) throw new BadInput("Pay frequency isn't valid.");
        out.payFrequency = v;
        break;
      case "nextPayday":
        if (v !== null && !isDate(v)) throw new BadInput("Next payday isn't a valid date.");
        out.nextPayday = v;
        break;
      case "payCapCents":
        if (!isCents(v)) throw new BadInput("Pay cap isn't valid.");
        out.payCapCents = v;
        break;
      case "goalPoints":
        if (v !== null && (!Number.isInteger(v) || v < 5 || v > 2e3)) throw new BadInput("Daily goal isn't valid.");
        out.goalPoints = v;
        break;
      case "goalBonusCents":
        if (!isCents(v, 1e4)) throw new BadInput("Goal bonus isn't valid.");
        out.goalBonusCents = v;
        break;
      case "pricesCents":
        if (!Array.isArray(v) || v.length !== 4 || !v.every((c) => isCents(c, 1e5))) throw new BadInput("Prices aren't valid.");
        out.pricesCents = v;
        break;
      default:
        throw new BadInput(`Unknown setting: ${k}`);
    }
  }
  return out;
}

// server/api.ts
var newId = () => import_crypto2.default.randomBytes(12).toString("base64url");
var now = () => (/* @__PURE__ */ new Date()).toISOString();
var userDoc = (uid) => `users/${uid}`;
var settingsDoc = (uid) => `users/${uid}/meta/settings`;
var tasksCol = (uid) => `users/${uid}/tasks`;
var groupsCol = (uid) => `users/${uid}/groups`;
var safeId = (id) => {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) throw new BadInput("Not found.");
  return id;
};
function createApi(o) {
  const api = import_express.default.Router();
  api.use(import_express.default.json({ limit: "64kb" }));
  api.use((req, res, next) => {
    if (req.method !== "GET" && req.get("x-yoku") !== "1") return res.status(403).json({ error: "Request refused." });
    next();
  });
  api.use((req, _res, next) => {
    req.userId = readSessionToken(parseCookies(req.headers.cookie)[SESSION_COOKIE], o.sessionSecret) ?? void 0;
    next();
  });
  const attempts = /* @__PURE__ */ new Map();
  const limited = (req) => {
    const key = (req.get("x-forwarded-for") || req.socket.remoteAddress || "?").split(",")[0].trim();
    const recent = (attempts.get(key) || []).filter((t) => t > Date.now() - 10 * 6e4);
    recent.push(Date.now());
    attempts.set(key, recent);
    return recent.length > 30;
  };
  async function signIn(res, identity) {
    const uid = identity.sub;
    const existing = await o.store.get(userDoc(uid));
    const user = existing ? { ...existing, email: identity.email } : { id: uid, name: identity.name || identity.email.split("@")[0], email: identity.email, createdAt: now() };
    await o.store.set(userDoc(uid), user);
    if (!await o.store.get(settingsDoc(uid))) await o.store.set(settingsDoc(uid), DEFAULT_SETTINGS);
    res.setHeader("Set-Cookie", sessionCookie(createSessionToken(uid, o.sessionSecret), o.secureCookies));
    return user;
  }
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
  api.use((req, res, next) => {
    if (!req.userId) return res.status(401).json({ error: "Please sign in.", code: "AUTH_REQUIRED" });
    next();
  });
  const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
  async function settingsOf(uid) {
    return { ...DEFAULT_SETTINGS, ...await o.store.get(settingsDoc(uid)) || {} };
  }
  api.get("/me", wrap(async (req, res) => {
    const user = await o.store.get(userDoc(req.userId));
    if (!user) {
      res.setHeader("Set-Cookie", clearedSessionCookie(o.secureCookies));
      return res.status(401).json({ error: "Please sign in.", code: "AUTH_REQUIRED" });
    }
    res.json({ user, settings: await settingsOf(req.userId) });
  }));
  api.put("/me", wrap(async (req, res) => {
    const user = await o.store.get(userDoc(req.userId));
    if (!user) return res.status(404).json({ error: "Not found." });
    const updated = { ...user, name: text(req.body?.name, "Name", 40) };
    await o.store.set(userDoc(req.userId), updated);
    res.json(updated);
  }));
  api.put("/settings", wrap(async (req, res) => {
    const next = { ...await settingsOf(req.userId), ...settingsPatch(req.body) };
    await o.store.set(settingsDoc(req.userId), next);
    res.json(next);
  }));
  api.get("/groups", wrap(async (req, res) => {
    res.json(await o.store.list(groupsCol(req.userId)));
  }));
  api.post("/groups", wrap(async (req, res) => {
    const g = {
      id: newId(),
      side: side(req.body?.side),
      name: text(req.body?.name, "Name", 40),
      colour: colour(req.body?.colour),
      archived: false,
      createdAt: now()
    };
    await o.store.set(`${groupsCol(req.userId)}/${g.id}`, g);
    res.status(201).json(g);
  }));
  api.get("/tasks", wrap(async (req, res) => {
    res.json(await o.store.list(tasksCol(req.userId)));
  }));
  api.post("/tasks", wrap(async (req, res) => {
    const uid = req.userId;
    const b = req.body || {};
    const groupId = safeId(String(b.groupId ?? ""));
    if (!await o.store.get(`${groupsCol(uid)}/${groupId}`)) throw new BadInput("That theme or category doesn't exist.");
    const t = {
      id: newId(),
      side: side(b.side),
      groupId,
      name: text(b.name, "Task"),
      level: level(b.level),
      frequency: frequency(b.frequency),
      preferredDay: weekday(b.preferredDay),
      repeatable: b.repeatable === true,
      archived: false,
      priceCents: null,
      memberId: uid,
      createdAt: now(),
      updatedAt: now()
    };
    await o.store.set(`${tasksCol(uid)}/${t.id}`, t);
    res.status(201).json(t);
  }));
  api.put("/tasks/:id", wrap(async (req, res) => {
    const uid = req.userId;
    const docPath = `${tasksCol(uid)}/${safeId(req.params.id)}`;
    const t = await o.store.get(docPath);
    if (!t) return res.status(404).json({ error: "Not found." });
    const b = req.body || {};
    const next = { ...t, updatedAt: now() };
    if ("name" in b) next.name = text(b.name, "Task");
    if ("level" in b) next.level = level(b.level);
    if ("frequency" in b) next.frequency = frequency(b.frequency);
    if ("preferredDay" in b) next.preferredDay = weekday(b.preferredDay);
    if ("repeatable" in b) next.repeatable = b.repeatable === true;
    if ("archived" in b) next.archived = b.archived === true;
    if ("groupId" in b) {
      const gid = safeId(String(b.groupId));
      if (!await o.store.get(`${groupsCol(uid)}/${gid}`)) throw new BadInput("That theme or category doesn't exist.");
      next.groupId = gid;
    }
    if ("priceCents" in b) {
      if (b.priceCents !== null && !(Number.isInteger(b.priceCents) && b.priceCents >= 0 && b.priceCents <= 1e5)) throw new BadInput("Price isn't valid.");
      next.priceCents = b.priceCents;
    }
    await o.store.set(docPath, next);
    res.json(next);
  }));
  api.use((err, _req, res, _next) => {
    if (err instanceof BadInput) return res.status(400).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: "Something went wrong. Try again." });
  });
  api.use((_req, res) => res.status(404).json({ error: "Not found." }));
  return api;
}

// server/config.ts
var import_crypto3 = __toESM(require("crypto"), 1);
var production = process.env.NODE_ENV === "production";
function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (production) throw new Error("SESSION_SECRET must be set in production.");
  console.warn("SESSION_SECRET is not set: using a temporary one, so you'll be signed out when the server restarts.");
  return import_crypto3.default.randomBytes(32).toString("hex");
}
var config = {
  production,
  port: Number(process.env.PORT) || 3e3,
  sessionSecret: sessionSecret(),
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  /** "firestore" on the live site; "file" keeps data in dev-data.json for local work */
  store: process.env.DATA_STORE || (production ? "firestore" : "file"),
  firestoreDatabase: process.env.FIRESTORE_DATABASE || "(default)",
  /** Local only: a "Sign in as a test user" button, for working without a Google client id */
  devLogin: !production && process.env.DEV_LOGIN === "true"
};
if (production && !config.googleClientId) throw new Error("GOOGLE_CLIENT_ID must be set in production.");
if (production && config.store !== "firestore") throw new Error("Production must use Firestore (DATA_STORE=firestore).");

// server/google.ts
var import_google_auth_library = require("google-auth-library");
function googleVerifier(clientId) {
  const client = new import_google_auth_library.OAuth2Client(clientId);
  return async (credential) => {
    if (!clientId) return null;
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email || p.email_verified === false) return null;
    return { sub: p.sub, name: p.given_name || p.name || "", email: p.email };
  };
}

// server/store.ts
var import_fs = __toESM(require("fs"), 1);
var import_path = __toESM(require("path"), 1);
var FileStore = class {
  file = import_path.default.resolve(process.env.DEV_DATA_FILE || "dev-data.json");
  data = import_fs.default.existsSync(this.file) ? JSON.parse(import_fs.default.readFileSync(this.file, "utf8")) : {};
  save() {
    import_fs.default.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }
  async get(p) {
    return this.data[p] ?? null;
  }
  async set(p, d) {
    this.data[p] = d;
    this.save();
  }
  async remove(p) {
    delete this.data[p];
    this.save();
  }
  async list(c) {
    const prefix = c + "/";
    return Object.entries(this.data).filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes("/")).map(([, v]) => v);
  }
};
var FirestoreStore = class {
  db;
  constructor(Firestore) {
    this.db = new Firestore({ databaseId: config.firestoreDatabase, ignoreUndefinedProperties: true });
  }
  async get(p) {
    const snap = await this.db.doc(p).get();
    return snap.exists ? snap.data() : null;
  }
  async set(p, d) {
    await this.db.doc(p).set(d);
  }
  async remove(p) {
    await this.db.doc(p).delete();
  }
  async list(c) {
    const snap = await this.db.collection(c).get();
    return snap.docs.map((d) => d.data());
  }
};
async function createStore() {
  if (config.store === "firestore") {
    const { Firestore } = await import("@google-cloud/firestore");
    return new FirestoreStore(Firestore);
  }
  return new FileStore();
}

// server.ts
async function main() {
  const app = (0, import_express2.default)();
  app.disable("x-powered-by");
  app.set("trust proxy", true);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.get("/healthz", (_req, res) => res.send("ok"));
  app.use(
    "/api",
    createApi({
      store: await createStore(),
      sessionSecret: config.sessionSecret,
      secureCookies: config.production,
      googleClientId: config.googleClientId,
      devLogin: config.devLogin,
      verifyGoogle: googleVerifier(config.googleClientId)
    })
  );
  if (config.production) {
    const dir = import_path2.default.resolve("dist/client");
    app.use(import_express2.default.static(dir, { index: false, maxAge: "1h" }));
    app.get("*", (_req, res) => res.sendFile(import_path2.default.join(dir, "index.html")));
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  }
  app.listen(config.port, () => console.log(`Yoku running on http://localhost:${config.port} (${config.store} store)`));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
//# sourceMappingURL=server.cjs.map
