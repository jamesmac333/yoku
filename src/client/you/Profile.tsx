import { useEffect, useState, type ReactNode } from "react";

import type { DayTotals, Me, MonthTotals, ProfileStats } from "../../shared/model.ts";
import { formatCents, paysMoney } from "../../shared/rules.ts";
import { api, peek, remember } from "../api.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { ChevronIcon } from "../components/ui.tsx";

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];
const monthYear = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-NZ", { month: "long", year: "numeric", timeZone: "UTC" });

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span aria-hidden="true" className="flex flex-none items-center justify-center rounded-full border-2 border-laundry-deep bg-laundry font-extrabold text-ink"
      style={{ width: size, height: size, fontSize: size * 0.42 }}>{name.slice(0, 1).toUpperCase()}</span>
  );
}

/** Your stats: totals, the last week, and what you pop most. No streaks to lose. */
export function Profile({ me, nav, onSettings }: { me: Me; nav: ReactNode; onSettings: () => void }) {
  const s = me.settings;
  const [p, setP] = useState<ProfileStats | null>(() => peek<ProfileStats>("/stats/profile") ?? null);
  const [error, setError] = useState("");
  useEffect(() => { api.profile().then(setP).catch((e) => setError((e as Error).message)); }, []);

  // Chart points; if personal habits are off, chart chores money instead
  const byMoney = !s.personalOn;
  const val = (d: ProfileStats["week"][number]) => (byMoney ? d.cents : d.points);
  const max = Math.max(1, ...(p?.week.map(val) ?? [1]));

  return (
    <main className="mx-auto flex min-h-full max-w-[560px] flex-col gap-4 px-5 pb-32 pt-8 lg:max-w-[880px] lg:pb-12">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <Avatar name={me.user.name} size={56} />
          <div className="flex flex-col">
            <h1 className="m-0 text-[28px] font-extrabold leading-tight tracking-[-0.02em]">{me.user.name}</h1>
            {p && <span className="text-[13px] font-semibold text-quiet">Popping since {monthYear(p.memberSince)}</span>}
          </div>
        </div>
        <button type="button" onClick={onSettings} aria-label="Settings" className="flex h-11 w-11 items-center justify-center rounded-full border-0 bg-card">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#1E1B2E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3.2" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
          </svg>
        </button>
      </header>
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      {p && (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-2.5">
              {([
                [String(p.totalPops), "pills popped"],
                [p.totalPoints.toLocaleString("en-NZ"), "points earned"],
                [String(p.activeDays), p.activeDays === 1 ? "day with a pop" : "days with a pop"],
                [String(p.bestDayPoints), "points on your best day"],
              ] as const).map(([a, b]) => (
                <div key={b} className="flex flex-col gap-0.5 rounded-[20px] bg-hero p-4">
                  <span className="text-[26px] font-extrabold leading-none tracking-[-0.02em]">{a}</span>
                  <span className="text-xs font-bold text-quiet">{b}</span>
                </div>
              ))}
            </div>
            {paysMoney(s) && (
              <div className="flex items-center justify-between rounded-[20px] bg-card p-4">
                <span className="text-sm font-bold text-quiet">Lifetime household money</span>
                <span className="text-[22px] font-extrabold">{formatCents(p.lifetimeCents)}</span>
              </div>
            )}

            <section aria-label="This week" className="flex flex-col gap-3 rounded-[22px] bg-card p-[18px]">
              <div className="flex items-baseline justify-between">
                <h2 className="m-0 text-lg font-extrabold">The last 7 days</h2>
                <span className="text-xs font-bold text-quiet">{p.week.reduce((n, d) => n + d.points, 0)} pts{paysMoney(s) ? ` · ${formatCents(p.week.reduce((n, d) => n + d.cents, 0))}` : ""}</span>
              </div>
              <div className="flex h-[132px] items-end gap-2" role="img"
                aria-label={p.week.map((d) => `${new Date(d.date + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "long", timeZone: "UTC" })}: ${byMoney ? formatCents(d.cents) : `${d.points} points`}`).join(", ")}>
                {p.week.map((d, i) => {
                  const v = val(d);
                  const today = i === 6;
                  const [c, deep] = byMoney ? COLOUR.garden : COLOUR.goal;
                  return (
                    <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                      <span className="text-[11px] font-extrabold text-quiet">{v ? (byMoney ? formatCents(v) : v) : ""}</span>
                      <span className="w-full max-w-[34px] rounded-[10px]" style={{ height: `${v ? Math.max(8, (v / max) * 78) : 4}%`, background: v ? (today ? deep : c) : "#E4E2EA" }} />
                      <span className={`text-[11px] font-extrabold ${today ? "text-ink" : "text-quiet"}`}>{WEEKDAY[new Date(d.date + "T12:00:00Z").getUTCDay()]}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="flex flex-col gap-4">
            <MonthCalendar memberSince={p.memberSince} today={p.week[6].date} money={paysMoney(s)} />

            <section aria-label="Most popped" className="flex flex-col gap-1">
              <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Most popped this month</span>
              {p.top.length === 0 && <span className="py-2 text-sm font-semibold text-quiet">Nothing yet.</span>}
              {p.top.map((t, i) => (
                <div key={t.name + i} className="flex items-center gap-3 border-b border-line py-2.5">
                  <Pill level={t.level} colour={t.colour ?? (t.side === "household" ? "organising" : "learning")} width={48} />
                  <span className="flex-1 text-[15px] font-extrabold">{t.name}</span>
                  <span className="text-sm font-extrabold text-quiet">{t.pops}×</span>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}
      {nav}
    </main>
  );
}

const shiftMonth = (ym: string, n: number) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const longDay = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** A month of days, each filled in by how much you popped. Tap a day for its totals. */
function MonthCalendar({ memberSince, today, money }: { memberSince: string; today: string; money: boolean }) {
  const thisMonth = today.slice(0, 7);
  const first = memberSince.slice(0, 7) < thisMonth ? memberSince.slice(0, 7) : thisMonth;
  const [ym, setYm] = useState(thisMonth);
  const [data, setData] = useState<Record<string, MonthTotals>>({});
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    if (data[ym]) return;
    api.month(ym).then((m) => setData((d) => ({ ...d, [ym]: m }))).catch(() => {});
  }, [ym, data]);

  const month = data[ym];
  const [y, m] = ym.split("-").map(Number);
  const startDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dates = Array.from({ length }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`);
  const days = month?.days ?? {};
  const active = Object.values(days).filter((d) => d.pops > 0).length;
  const most = Math.max(1, ...Object.values(days).map((d) => d.pops));
  const shade = (t?: DayTotals) => (!t?.pops ? null : t.pops / most > 0.66 ? 2 : t.pops / most > 0.33 ? 1 : 0);
  const fills = [COLOUR.creative[0] + "66", COLOUR.creative[0], COLOUR.creative[1]];
  const sel = picked && picked.startsWith(ym) ? picked : null;
  const selT = sel ? days[sel] : undefined;
  const title = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-NZ", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <section aria-label="Calendar" className="flex flex-col gap-3 rounded-[22px] bg-card p-[18px]">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" disabled={ym <= first} onClick={() => { setYm(shiftMonth(ym, -1)); setPicked(null); }}
          className="flex h-9 w-9 items-center justify-center rounded-full border-0 bg-white text-ink disabled:opacity-30"><ChevronIcon dir="left" /></button>
        <h2 className="m-0 text-lg font-extrabold">{title}</h2>
        <button type="button" aria-label="Next month" disabled={ym >= thisMonth} onClick={() => { setYm(shiftMonth(ym, 1)); setPicked(null); }}
          className="flex h-9 w-9 items-center justify-center rounded-full border-0 bg-white text-ink disabled:opacity-30"><ChevronIcon dir="right" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center" role="grid" aria-label={`${title}: ${active} days with a pop`}>
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="text-[11px] font-extrabold text-quiet">{d}</span>)}
        {Array.from({ length: startDow }, (_, i) => <span key={`b${i}`} />)}
        {dates.map((d) => {
          const t = days[d];
          const level = shade(t);
          const future = d > today || d < memberSince; // after today, or before you joined
          return (
            <button key={d} type="button" disabled={future} onClick={() => setPicked(sel === d ? null : d)}
              aria-label={`${longDay(d)}: ${t?.pops ? `${t.pops} popped` : "nothing popped"}`} aria-pressed={sel === d}
              className={`flex aspect-square items-center justify-center rounded-full border-0 p-0 text-[12px] font-extrabold ${future ? "text-[#C9C6D3]" : level === 2 ? "text-white" : "text-ink"}`}
              style={{ background: level === null ? (future ? "transparent" : "#ECEAF1") : fills[level], outline: d === today ? "2px solid #1E1B2E" : sel === d ? "2px solid #A19DB0" : undefined, outlineOffset: 1 }}>
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
      <span className="min-h-[18px] text-[13px] font-semibold text-quiet" aria-live="polite">
        {sel ? `${longDay(sel)}: ${selT?.pops ? `${selT.pops} popped · ${selT.points} pts${money && selT.cents ? ` · ${formatCents(selT.cents)}` : ""}` : "nothing popped"}`
          : !month ? "" : active === 0 ? "Nothing popped this month yet." : `${active} day${active === 1 ? "" : "s"} with a pop this month.`}
      </span>
    </section>
  );
}

