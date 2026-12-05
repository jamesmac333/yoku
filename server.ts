import express from "express";
import path from "path";
import { createApi } from "./server/api.ts";
import { config } from "./server/config.ts";
import { googleVerifier } from "./server/google.ts";
import { createStore } from "./server/store.ts";

async function main() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);

  // Same security headers the Vercel front end sets, for when the server is reached directly
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  app.get("/api/health", (_req, res) => res.send("ok")); // /healthz is reserved by Cloud Run

  app.use(
    "/api",
    createApi({
      store: await createStore(),
      sessionSecret: config.sessionSecret,
      secureCookies: config.production,
      googleClientId: config.googleClientId,
      devLogin: config.devLogin,
      verifyGoogle: googleVerifier(config.googleClientId),
      // Local testing only: pretend it's another time (e.g. DEV_NOW=2026-12-06T09:00:00+13:00)
      ...(config.devLogin && process.env.DEV_NOW ? { now: () => new Date(process.env.DEV_NOW!) } : {}),
    }),
  );

  if (config.production) {
    const dir = path.resolve("dist/client");
    app.use(express.static(dir, { index: false, maxAge: "1h" }));
    app.get("*", (_req, res) => res.sendFile(path.join(dir, "index.html")));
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
