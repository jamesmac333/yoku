import { useEffect, useRef, useState } from "react";

// Pull down from the top of the page to reload. Only in the Home Screen app:
// a browser tab already has its own refresh.

const TRIGGER = 70; // how far (after resistance) the pull must go before letting go reloads
const MAX_PULL = 110;

export function isHomeScreenApp() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

// A pull that starts inside something scrolled (a sheet, a list) scrolls that instead
function startsInScrolledArea(target: EventTarget | null) {
  for (let el = target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
    if (el.scrollTop > 0) return true;
  }
  return false;
}

export function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const pulling = useRef(false);
  const pullRef = useRef(0);

  useEffect(() => {
    if (refreshing || !isHomeScreenApp()) return;
    const set = (v: number) => { pullRef.current = v; setPull(v); };

    const onStart = (e: TouchEvent) => {
      start.current = null;
      pulling.current = false;
      if (e.touches.length !== 1 || window.scrollY > 0) return;
      // Sheets keep their own scrolling
      if (document.querySelector('[aria-modal="true"]') || startsInScrolledArea(e.target)) return;
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onMove = (e: TouchEvent) => {
      if (!start.current) return;
      const dx = e.touches[0].clientX - start.current.x;
      const dy = e.touches[0].clientY - start.current.y;
      if (!pulling.current) {
        if (dy < 8 || Math.abs(dx) > dy || window.scrollY > 0) {
          if (dy < 0 || Math.abs(dx) > 8) start.current = null;
          return;
        }
        pulling.current = true;
      }
      e.preventDefault();
      set(Math.min(MAX_PULL, Math.max(0, dy * 0.5)));
    };
    const onEnd = () => {
      if (!pulling.current) return;
      pulling.current = false;
      start.current = null;
      if (pullRef.current >= TRIGGER) {
        setRefreshing(true);
        set(TRIGGER);
        setTimeout(() => window.location.reload(), 350);
      } else set(0);
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [refreshing]);

  if (!pull && !refreshing) return null;
  const ready = pull >= TRIGGER;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <div className={`mt-2 flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] shadow-[0_6px_18px_rgba(30,27,46,0.15)] ${ready || refreshing ? "border-ink bg-ink" : "border-line bg-white"}`}
        style={{ transform: `translateY(${pull - 44}px)`, opacity: Math.min(1, pull / 40), transition: pulling.current ? "none" : "transform .25s ease, opacity .25s ease" }}>
        {refreshing ? (
          <svg className="ptr-spin" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3a7 7 0 1 1-6.6 4.7" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" style={{ transform: `rotate(${ready ? 180 : 0}deg)`, transition: "transform .2s ease" }}>
            <path d="M9 2.5v12M4 10l5 5 5-5" fill="none" stroke={ready ? "#fff" : "#1E1B2E"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <span className="sr-only">{refreshing ? "Refreshing" : ready ? "Let go to refresh" : "Pull to refresh"}</span>
      </div>
    </div>
  );
}
