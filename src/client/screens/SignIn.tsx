import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { AppIcon, Wordmark } from "../components/Logo.tsx";
import { isHomeScreenApp } from "../components/PullToRefresh.tsx";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (o: { client_id: string; callback?: (r: { credential: string }) => void; ux_mode?: string; login_uri?: string }) => void;
          renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
        };
      };
    };
  }
}

function loadGoogleScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts) return resolve();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Couldn't load Google sign-in."));
    document.head.appendChild(s);
  });
}

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const [devLogin, setDevLogin] = useState(false);
  const [error, setError] = useState(() => {
    // Back from Google's redirect sign-in with a problem
    const failed = new URLSearchParams(window.location.search).get("signin") === "failed";
    if (failed) window.history.replaceState(null, "", "/");
    return failed ? "Google sign-in didn't go through. Try again." : "";
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.config().then(async (cfg) => {
      if (cancelled) return;
      setDevLogin(cfg.devLogin);
      if (!cfg.googleClientId) return;
      await loadGoogleScript();
      if (cancelled || !buttonRef.current || !window.google) return;
      // The Home Screen app can't hear back from a sign-in popup, so it goes to Google and back instead
      if (isHomeScreenApp()) {
        window.google.accounts.id.initialize({ client_id: cfg.googleClientId, ux_mode: "redirect", login_uri: `${window.location.origin}/api/auth/google/redirect` });
      } else window.google.accounts.id.initialize({
        client_id: cfg.googleClientId,
        callback: async ({ credential }) => {
          setBusy(true);
          setError("");
          try {
            await api.signInWithGoogle(credential);
            onSignedIn();
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        },
      });
      const width = Math.min(360, buttonRef.current.offsetWidth || 340);
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline", size: "large", shape: "pill", text: "continue_with", width,
      });
    }).catch((e) => setError((e as Error).message));
    return () => { cancelled = true; };
  }, [onSignedIn]);

  async function devSignIn() {
    setBusy(true);
    try {
      await api.signInDev();
      onSignedIn();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-full max-w-[420px] flex-col px-5 pb-10 pt-8">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <AppIcon size={120} />
        <h1 className="m-0"><Wordmark size={64} /></h1>
        <p className="m-0 max-w-[270px] text-[17px] font-semibold leading-snug text-quiet">
          Pop through a better day. Habits earn points, chores earn pocket money.
        </p>
        <p className="m-0 max-w-[320px] text-sm font-medium leading-relaxed text-quiet">
          Yoku turns your day into a blister pack: each habit or chore is a pill you pop when it's done. Habits earn points toward an
          optional daily goal, and household chores earn pocket money you pay yourself on payday. No streaks, no guilt.
        </p>
      </div>
      <div className="flex flex-col items-center gap-3 pt-10">
        <div ref={buttonRef} className="flex min-h-[44px] w-full justify-center" aria-busy={busy} />
        {devLogin && (
          <button type="button" onClick={devSignIn} disabled={busy}
            className="w-full rounded-[18px] border-[1.5px] border-dashed border-ink bg-white p-4 text-base font-extrabold text-ink">
            Sign in as a test user (local only)
          </button>
        )}
        {error && <p role="alert" className="m-0 text-center text-sm font-bold text-[#B4235A]">{error}</p>}
        <p className="m-0 text-center text-xs font-semibold leading-relaxed text-quiet">
          We only use your name and email. No passwords, no ads, no selling your data.{" "}
          <a href="/privacy" className="font-extrabold text-ink">Privacy and terms</a>
        </p>
      </div>
    </main>
  );
}
