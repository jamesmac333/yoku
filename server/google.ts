import { OAuth2Client } from "google-auth-library";
import type { GoogleIdentity } from "./api.ts";

/** Verifies a Google Identity Services ID token for our client id */
export function googleVerifier(clientId: string) {
  const client = new OAuth2Client(clientId);
  return async (credential: string): Promise<GoogleIdentity | null> => {
    if (!clientId) return null;
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email || p.email_verified === false) return null;
    return { sub: p.sub, name: p.given_name || p.name || "", email: p.email };
  };
}
