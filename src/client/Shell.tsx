import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { api } from "./api.ts";
import { LEVELS, type Me } from "../shared/model.ts";
import { formatCents, paysMoney } from "../shared/rules.ts";
import { Shop } from "./shop/Shop.tsx";
import { PaydayFlow } from "./bank/Payday.tsx";
import { Wordmark } from "./components/Logo.tsx";
import { Library } from "./library/Library.tsx";
import { Today } from "./today/Today.tsx";
import { Profile } from "./you/Profile.tsx";
import { Settings } from "./you/Settings.tsx";

export type Tab = "today" | "library" | "shop" | "you";

/** Each tab's colour: the selected tab's icon and label are drawn in it, bolder */
const TAB_COLOUR: Record<Tab, string> = { today: "var(--tab-today)", library: "var(--tab-library)", shop: "var(--tab-shop)", you: "var(--tab-you)" };
const tint = (c: string) => `color-mix(in srgb, ${c} 20%, white)`;

function TabIcon({ tab, on, name }: { tab: Tab; on: boolean; name: string }) {
  const c = on ? TAB_COLOUR[tab] : "#A19DB0";
  const w = on ? 2.7 : 2.2;
  const fill = on ? tint(TAB_COLOUR[tab]) : "none";
  if (tab === "you")
    return <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full text-[12px] font-extrabold" aria-hidden="true"
      style={{ border: `${on ? 2.5 : 2}px solid ${c}`, background: on ? tint(c) : "#fff", color: c }}>{name.slice(0, 1).toUpperCase()}</span>;
  if (tab === "today")
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <rect x="2" y="4" width="22" height="18" rx="5" fill={fill} stroke={c} strokeWidth={w} />
        <circle cx="9" cy="13" r="3" fill={c} /><circle cx="17" cy="13" r="3" fill={on ? "#fff" : "none"} stroke={c} strokeWidth={w - 0.2} />
      </svg>
    );
  if (tab === "library")
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        {[[3, 3], [14.5, 3], [3, 14.5], [14.5, 14.5]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="8.5" height="8.5" rx="3" fill={fill} stroke={c} strokeWidth={w} />)}
      </svg>
    );
  // Shop: a little shopfront. The awning's scalloped edge is the bottom of the roof shape itself
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d="M5.5 13v9h15v-9" fill={on ? "#fff" : "none"} />
      <path d="M10.5 22v-5h5v5" />
      <path d="M5 3.5h16l2.5 6.5a2.6 2.6 0 0 1-5.2 0 2.6 2.6 0 0 1-5.3 0 2.6 2.6 0 0 1-5.3 0 2.6 2.6 0 0 1-5.2 0L5 3.5Z" fill={fill} />
    </svg>
  );
}

/** Bottom tab bar on phones; a sidebar on wide screens */
function TabBar({ tab, onTab, name }: { tab: Tab; onTab: (t: Tab) => void; name: string }) {
  const tabs = [["today", "Today"], ["library", "Library"], ["shop", "Shop"], ["you", "You"]] as [Tab, string][];
  // Screens with something pinned to the bottom (the shop's counter) sit it just above the tab bar
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--nav-h", window.matchMedia("(min-width: 1024px)").matches ? "0px" : `${el.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    window.addEventListener("resize", set);
    return () => { ro.disconnect(); window.removeEventListener("resize", set); };
  }, []);
  return (
    <nav ref={ref} aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[max(env(safe-area-inset-bottom),12px)] lg:inset-y-0 lg:right-auto lg:w-60 lg:border-r lg:border-t-0 lg:bg-white lg:pb-0">
      <div className="hidden px-7 pb-8 pt-9 lg:block"><Wordmark size={40} /></div>
      <div className="mx-auto flex max-w-[560px] px-4 pt-2.5 lg:max-w-none lg:flex-col lg:gap-1 lg:px-3 lg:pt-0">
        {tabs.map(([t, label]) => (
          <button key={t} type="button" onClick={() => onTab(t)} aria-current={tab === t ? "page" : undefined}
            style={tab === t ? { ["--on" as string]: TAB_COLOUR[t] } : undefined}
            className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl border-0 bg-transparent p-0 lg:flex-none lg:flex-row lg:gap-3.5 lg:px-4 lg:py-3 ${tab === t ? "lg:bg-[color-mix(in_srgb,var(--on)_14%,white)]" : "lg:hover:bg-black/[0.03]"}`}>
            <TabIcon tab={t} on={tab === t} name={name} />
            <span className={`text-[11px] lg:text-[15px] ${tab === t ? "font-black" : "font-bold text-[#A19DB0] lg:text-quiet"}`} style={tab === t ? { color: TAB_COLOUR[t] } : undefined}>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

/** The signed-in app: four tabs, with Settings under You, plus payday which takes over the screen */
export function Shell({ me, onSignedOut, onSettingsChanged }: { me: Me; onSignedOut: () => void; onSettingsChanged: () => void }) {
  // Straight after setup this opens on the Shop; otherwise on Today
  const [tab, setTab] = useState<Tab>(() => {
    try { if (sessionStorage.getItem("yoku.startTab") === "shop") { sessionStorage.removeItem("yoku.startTab"); return "shop"; } } catch { /* storage unavailable */ }
    return "today";
  });
  const [settings, setSettings] = useState(false);
  const [payday, setPayday] = useState<string | null>(null);
  // Switching tabs: the browser's own cross-fade (where it has one), so the new screen and its colours
  // arrive together instead of in steps. The tab bar is left out of the fade so it stays still.
  const go = (t: Tab) => {
    const swap = () => { flushSync(() => { setTab(t); setSettings(false); }); window.scrollTo(0, 0); };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (t !== tab && doc.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) doc.startViewTransition(swap);
    else swap();
  };
  // Load the other tabs' data in the background once Today is up, so they open with nothing to wait for
  useEffect(() => {
    const t = window.setTimeout(() => {
      api.shop().catch(() => {});
      api.groupStats().catch(() => {});
      api.profile().catch(() => {});
    }, 1200);
    return () => window.clearTimeout(t);
  }, []);
  // Shop and You have their own colours; keep the phone's status bar matching.
  // Set before paint, so the colours change in the same frame as the screen.
  useLayoutEffect(() => {
    const section = payday ? "bank" : tab;
    document.documentElement.dataset.section = section;
    const page = section === "bank" || section === "shop" ? "#FFF6E2" : section === "you" ? "#F2EEFC" : "#FFFFFF";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", page);
  }, [tab, payday]);
  const nav: ReactNode = <TabBar tab={tab} onTab={go} name={me.user.name} />;

  // Changing household tasks can re-balance prices on the server: refresh, and say so if they moved
  useEffect(() => {
    const refresh = () => onSettingsChanged();
    window.addEventListener("yoku:tasks-changed", refresh);
    return () => window.removeEventListener("yoku:tasks-changed", refresh);
  }, [onSettingsChanged]);
  const [repriced, setRepriced] = useState<string | null>(null);
  const lastPrices = useRef(me.settings.pricesCents.join());
  useEffect(() => {
    const now = me.settings.pricesCents.join();
    const moved = now !== lastPrices.current;
    lastPrices.current = now;
    // Changes made in Settings are already on screen there
    if (!moved || settings || !paysMoney(me.settings) || !me.settings.autoPrices || !me.settings.earnGoalCents) return;
    setRepriced(LEVELS.map((l, i) => `${l} ${formatCents(me.settings.pricesCents[i]).replace(/\.00$/, "")}`).join(" · "));
    const t = window.setTimeout(() => setRepriced(null), 5000);
    return () => window.clearTimeout(t);
  }, [me.settings, settings]);

  let screen: ReactNode;
  if (payday) screen = <PaydayFlow me={me} payday={payday} onDone={() => { setPayday(null); onSettingsChanged(); }} />;
  else if (tab === "library") screen = <Library me={me} nav={nav} />;
  else if (tab === "shop") screen = <Shop me={me} nav={nav} />;
  else if (tab === "you" && settings) screen = <>{<Settings me={me} onBack={() => { setSettings(false); window.scrollTo(0, 0); }} onChanged={onSettingsChanged} onSignedOut={onSignedOut} />}{nav}</>;
  else if (tab === "you") screen = <Profile me={me} nav={nav} onSettings={() => { setSettings(true); window.scrollTo(0, 0); }} />;
  else screen = <Today me={me} nav={nav} onOpenPayday={setPayday} onProfile={() => go("you")} onShop={() => go("shop")} onSettingsChanged={onSettingsChanged} />;

  // Payday and the morning pick are full screen; everything else leaves room for the sidebar on wide screens
  return (
    <div className={payday ? "" : "lg:pl-60"}>
      {screen}
      {repriced && (
        <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
          <div className="fade-in flex max-w-[420px] flex-col gap-0.5 rounded-[18px] bg-ink px-4 py-3 text-white shadow-[0_10px_24px_rgba(30,27,46,0.25)]">
            <span className="text-sm font-extrabold">Prices re-balanced for your {formatCents(me.settings.earnGoalCents ?? 0)} goal</span>
            <span className="text-xs font-bold text-white/75">{repriced}</span>
          </div>
        </div>
      )}
    </div>
  );
}

