import { useState, type ReactNode } from "react";
import type { Me } from "../shared/model.ts";
import { Bank } from "./bank/Bank.tsx";
import { PaydayFlow } from "./bank/Payday.tsx";
import { Library } from "./library/Library.tsx";
import { Today } from "./today/Today.tsx";

export type Tab = "today" | "library" | "bank";

function TabIcon({ tab, on }: { tab: Tab; on: boolean }) {
  const c = on ? "#1E1B2E" : "#A19DB0";
  if (tab === "today")
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <rect x="2" y="4" width="22" height="18" rx="5" fill="none" stroke={c} strokeWidth="2.2" />
        <circle cx="9" cy="13" r="3" fill={c} /><circle cx="17" cy="13" r="3" fill="none" stroke={c} strokeWidth="2" />
      </svg>
    );
  if (tab === "library")
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        {[[3, 3], [14.5, 3], [3, 14.5], [14.5, 14.5]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="8.5" height="8.5" rx="3" fill="none" stroke={c} strokeWidth="2.2" />)}
      </svg>
    );
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <circle cx="13" cy="13" r="10" fill="none" stroke={c} strokeWidth="2.2" />
      <path d="M16 9.5c-.8-.9-1.9-1.3-3-1.3-1.8 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.4-1.3 2.3-3.1 2.3-1.3 0-2.5-.5-3.3-1.4M13 6.5v13" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function TabBar({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const tabs: [Tab, string][] = [["today", "Today"], ["library", "Library"], ["bank", "Bank"]];
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur" style={{ paddingBottom: "max(env(safe-area-inset-bottom), 12px)" }}>
      <div className="mx-auto flex max-w-[560px] px-6 pt-2.5">
        {tabs.map(([t, label]) => (
          <button key={t} type="button" onClick={() => onTab(t)} aria-current={tab === t ? "page" : undefined}
            className="flex flex-1 flex-col items-center gap-0.5 border-0 bg-transparent p-0">
            <TabIcon tab={t} on={tab === t} />
            <span className={`text-[11px] font-extrabold ${tab === t ? "text-ink" : "text-[#A19DB0]"}`}>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

/** The signed-in app: three tabs, plus payday which takes over the screen */
export function Shell({ me, onSignedOut, onSettingsChanged }: { me: Me; onSignedOut: () => void; onSettingsChanged: () => void }) {
  const [tab, setTab] = useState<Tab>("today");
  const [payday, setPayday] = useState<string | null>(null);
  const nav: ReactNode = <TabBar tab={tab} onTab={(t) => { setTab(t); window.scrollTo(0, 0); }} />;

  if (payday) {
    return <PaydayFlow me={me} payday={payday} onDone={() => { setPayday(null); onSettingsChanged(); }} />;
  }
  if (tab === "library") return <Library me={me} nav={nav} />;
  if (tab === "bank") return <Bank me={me} nav={nav} onOpenPayday={setPayday} onSettingsChanged={onSettingsChanged} />;
  return <Today me={me} nav={nav} onOpenPayday={setPayday} onSignedOut={onSignedOut} onSettingsChanged={onSettingsChanged} />;
}
