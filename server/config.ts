import crypto from "crypto";

const production = process.env.NODE_ENV === "production";

function sessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (production) throw new Error("SESSION_SECRET must be set in production.");
  console.warn("SESSION_SECRET is not set: using a temporary one, so you'll be signed out when the server restarts.");
  return crypto.randomBytes(32).toString("hex");
}

export const config = {
  production,
  port: Number(process.env.PORT) || 3000,
  sessionSecret: sessionSecret(),
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  /** "firestore" on the live site; "file" keeps data in dev-data.json for local work */
  store: (process.env.DATA_STORE || (production ? "firestore" : "file")) as "firestore" | "file",
  firestoreDatabase: process.env.FIRESTORE_DATABASE || "(default)",
  /** Local only: a "Sign in as a test user" button. On by default locally when there's no Google client id. */
  devLogin: !production && (process.env.DEV_LOGIN === "true" || (!process.env.GOOGLE_CLIENT_ID && process.env.DEV_LOGIN !== "false")),
};

if (production && !config.googleClientId) throw new Error("GOOGLE_CLIENT_ID must be set in production.");
if (production && config.store !== "firestore") throw new Error("Production must use Firestore (DATA_STORE=firestore).");
