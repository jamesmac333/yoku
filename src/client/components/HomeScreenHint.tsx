import { useState } from "react";
import { CloseIcon } from "./ui.tsx";
import { isHomeScreenApp } from "./PullToRefresh.tsx";

const DISMISSED_KEY = "yoku.homeScreenHint.dismissed";

function shouldShow(): boolean {
  try {
    return /iPhone|iPod/.test(navigator.userAgent) && !isHomeScreenApp() && !localStorage.getItem(DISMISSED_KEY);
  } catch {
    return false;
  }
}

/** On an iPhone in Safari, explains once how to put Yoku on the Home Screen */
export function HomeScreenHint() {
  const [visible, setVisible] = useState(shouldShow);
  if (!visible) return null;
  const dismiss = () => {
    try { localStorage.setItem(DISMISSED_KEY, "1"); } catch { /* private browsing */ }
    setVisible(false);
  };
  return (
    <aside className="flex items-start gap-3 rounded-[20px] bg-card p-3.5 pr-1.5">
      <img src="/apple-touch-icon.png?v=1" alt="" className="h-11 w-11 flex-none rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="m-0 text-[15px] font-extrabold">Put Yoku on your Home Screen</p>
        <p className="m-0 mt-1 text-[13px] font-medium leading-relaxed text-quiet">
          Tap{" "}
          <svg className="-mt-1 inline" width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="Share">
            <path d="M8 1.5v8.5M5 4.5l3-3 3 3M4.5 7H3.5v7h9V7h-1" fill="none" stroke="#1E1B2E" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>{" "}
          below, then <b className="text-ink">Add to Home Screen</b>. It opens full screen, like an app.
        </p>
      </div>
      <button type="button" onClick={dismiss} aria-label="Don't show this again" className="flex h-10 w-10 flex-none items-center justify-center border-0 bg-transparent text-xl font-bold text-quiet"><CloseIcon /></button>
    </aside>
  );
}
