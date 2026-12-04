import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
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
    <main className="relative flex min-h-full flex-col overflow-hidden bg-white lg:flex-row lg:items-stretch">
      {/* The collage: rounded colour blocks and a little pill card, bleeding off the edge */}
      <div className="relative order-first h-[290px] w-full flex-none overflow-hidden sm:h-[360px] lg:order-last lg:h-auto lg:min-h-full lg:w-[52%]" aria-hidden="true">
        <Collage />
      </div>

      <div className="flex flex-1 flex-col justify-between px-6 pb-8 pt-8 sm:px-10 lg:justify-center lg:px-16 lg:py-16">
        <div className="flex flex-col gap-3">
          <h1 className="m-0 text-[88px] font-extrabold leading-[0.9] tracking-[-0.05em] text-ink sm:text-[112px] lg:text-[148px]">Yoku</h1>
          <p className="m-0 pl-1 text-[17px] font-semibold text-[#46425A] lg:text-lg">Pop a little progress every day.</p>
          <p className="m-0 mt-3 max-w-[400px] pl-1 text-sm font-medium leading-relaxed text-quiet">
            Your day as a blister pack: each habit or chore is a pill you pop when it's done. Habits earn points toward an optional
            daily goal, and chores earn pocket money you pay yourself on payday. No streaks, no guilt.
          </p>
        </div>

        <div className="mt-10 flex max-w-[400px] flex-col gap-3">
          <div ref={buttonRef} className="flex min-h-[44px] w-full" aria-busy={busy} />
          {devLogin && (
            <button type="button" onClick={devSignIn} disabled={busy}
              className="w-full rounded-[18px] border-[1.5px] border-dashed border-ink bg-white p-4 text-base font-extrabold text-ink">
              Sign in as a test user (local only)
            </button>
          )}
          {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
          <p className="m-0 text-xs font-semibold leading-relaxed text-quiet">
            We only use your name and email. No passwords, no ads, no selling your data.{" "}
            <a href="/privacy" className="font-extrabold text-ink">Privacy and terms</a>
          </p>
        </div>
      </div>
    </main>
  );
}

/** A flat pill pocket for the collage: white pocket, pastel pill with a darker edge */
function MiniPocket({ shape, fill, edge }: { shape: "capsule" | "round"; fill: string; edge: string }) {
  return (
    <svg viewBox="0 0 120 72" className="h-auto w-full" aria-hidden="true">
      <rect x="6" y="6" width="108" height="60" rx="30" fill="#FFFFFF" />
      {shape === "capsule"
        ? <rect x="20" y="17" width="80" height="38" rx="19" fill={fill} stroke={edge} strokeWidth="2.5" />
        : <circle cx="60" cy="36" r="20" fill={fill} stroke={edge} strokeWidth="2.5" />}
    </svg>
  );
}

/** Rounded blocks in the app's colours, laid out like a bento grid that runs off the page */
function Collage() {
  const block = "absolute rounded-[22px] lg:rounded-[30px]";
  return (
    <div className="absolute inset-0">
      {/* pill card */}
      <div className={`${block} left-[4%] top-[-8%] h-[52%] w-[46%] bg-[#BEC2CB] p-[3%]`}>
        <div className="grid h-full grid-cols-2 content-end gap-x-[6%] gap-y-[8%] pb-[6%]">
          <MiniPocket shape="capsule" fill="#CFE5C3" edge="#A3CF8F" />
          <MiniPocket shape="capsule" fill="#FFB3C8" edge="#FF7FA3" />
          <MiniPocket shape="round" fill="#A8DCE6" edge="#6BBCCB" />
          <MiniPocket shape="capsule" fill="#FFDB94" edge="#FFBC52" />
        </div>
      </div>
      {/* navy, top right */}
      <div className={`${block} left-[54%] top-[-10%] h-[42%] w-[56%] bg-[#1E1B2E]`} />
      {/* yellow, bottom left */}
      <div className={`${block} left-[4%] top-[49%] h-[62%] w-[46%] bg-[#FFDB94]`} />
      {/* blue, tall middle */}
      <div className={`${block} left-[54%] top-[38%] h-[72%] w-[22%] bg-[#A8DCE6]`} />
      {/* pink, right */}
      <div className={`${block} left-[80%] top-[38%] h-[30%] w-[26%] bg-[#FFB3C8]`} />
      {/* green, bottom right */}
      <div className={`${block} left-[80%] top-[72%] h-[40%] w-[26%] bg-[#CFE5C3]`} />
    </div>
  );
}
