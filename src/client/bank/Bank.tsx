import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { BankView, Group, Me, PayFrequency, Task } from "../../shared/model.ts";
import { addDays, appDate, formatCents } from "../../shared/rules.ts";
import { api } from "../api.ts";
import { Pill } from "../components/Pill.tsx";
import { Chip, PrimaryButton } from "../components/ui.tsx";

export const periodWord = (f: PayFrequency) => (f === "weekly" ? "week" : f === "monthly" ? "month" : "fortnight");
export const shortDate = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** The money side: earned so far this period, the next payday, lifetime total, and anything ready to pay */
export function Bank({ me, nav, onOpenPayday, onSettingsChanged }: { me: Me; nav: ReactNode; onOpenPayday: (payday: string) => void; onSettingsChanged: () => void }) {
  const s = me.settings;
  const [bank, setBank] = useState<BankView | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [b, t, g] = await Promise.all([api.bank(), api.tasks(), api.groups()]);
      setBank(b); setTasks(t); setGroups(g);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { if (s.householdOn) load(); }, [load, s.householdOn]);

  const header = <h1 className="m-0 text-[36px] font-extrabold leading-none tracking-[-0.02em]">Bank</h1>;

  if (!s.householdOn) {
    return (
      <main className="mx-auto flex min-h-full max-w-[560px] flex-col gap-4 px-5 pb-32 pt-8">
        {header}
        <TurnOnChores me={me} onDone={onSettingsChanged} />
        {nav}
      </main>
    );
  }

  const colourOfTask = (taskId: string | null) => groups.find((g) => g.id === tasks.find((t) => t.id === taskId)?.groupId)?.colour ?? "organising";
  const today = appDate(new Date(), s.timeZone, s.dayStartHour);
  const dayLabel = (d: string) => (d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : shortDate(d));

  return (
    <main className="mx-auto flex min-h-full max-w-[560px] flex-col gap-4 px-5 pb-32 pt-8 lg:max-w-[960px] lg:px-10 lg:pb-12 lg:pt-10">
      {header}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
      <div className="flex flex-col gap-4">
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      {bank?.readyToPay.map((p) => (
        <section key={p.id} aria-label="Ready to pay" className="flex flex-col gap-2.5 rounded-[24px] border-2 border-ink p-5">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-creative px-2.5 py-1 text-[13px] font-extrabold">Ready to pay</span>
            <span className="text-xs font-bold text-quiet">Payday {shortDate(p.payday)}</span>
          </div>
          <span className="text-[15px] font-bold">Pay yourself <b>{formatCents(p.payoutCents)}</b> from that {periodWord(s.payFrequency)}.</span>
          <PrimaryButton onClick={() => onOpenPayday(p.payday)}>Open payday</PrimaryButton>
        </section>
      ))}
      {bank && (
        <>
          <section className="flex flex-col gap-1.5 rounded-[24px] bg-card p-[22px]">
            <span className="text-sm font-bold text-quiet">Earned so far this {periodWord(s.payFrequency)}</span>
            <span className="text-[52px] font-extrabold leading-none tracking-[-0.03em]">{formatCents(bank.earnedThisPeriodCents)}</span>
            <span className="text-[13px] font-bold text-quiet">
              {bank.choresThisPeriod === 0 ? "Pop a household task and it'll land here" : `${bank.choresThisPeriod} household task${bank.choresThisPeriod === 1 ? "" : "s"} popped`}
              {bank.goalDaysThisPeriod > 0 ? ` · ${bank.goalDaysThisPeriod} daily goal${bank.goalDaysThisPeriod === 1 ? "" : "s"} reached` : ""}
            </span>
            {s.earnGoalCents ? <EarnGoal earned={bank.earnedThisPeriodCents} goal={s.earnGoalCents} cap={s.payCapCents} /> : null}
          </section>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-0.5 rounded-[20px] bg-card p-4"><span className="text-xs font-bold text-quiet">Next payday</span><span className="text-[22px] font-extrabold">{bank.nextPayday ? shortDate(bank.nextPayday) : "Not set"}</span></div>
            <div className="flex flex-col gap-0.5 rounded-[20px] bg-card p-4"><span className="text-xs font-bold text-quiet">Lifetime household money</span><span className="text-[22px] font-extrabold">{formatCents(bank.lifetimeCents)}</span></div>
          </div>
          </>
      )}
      </div>
      {bank && (
        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-1" aria-label="Recent">
            <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Recent</span>
            {bank.recent.length === 0 && <span className="py-2 text-sm font-semibold text-quiet">Nothing yet.</span>}
            {bank.recent.map((c) => (
              <div key={c.id} className="flex items-center gap-3 border-b border-line py-2">
                <Pill level={c.level} colour={colourOfTask(c.taskId)} width={44} />
                <span className="flex flex-1 flex-col"><span className="text-sm font-extrabold">{c.name}</span><span className="text-xs font-semibold text-quiet">{dayLabel(c.date)}</span></span>
                <span className="text-sm font-extrabold">+{formatCents(c.cents)}</span>
              </div>
            ))}
          </section>
          {bank.recent.length === 0 && bank.nextPayday && (
            <p className="m-0 rounded-[20px] border-[1.5px] border-dashed border-[#D9D6E2] p-4 text-center text-[13px] font-semibold leading-relaxed text-quiet">
              Your payday is {shortDate(bank.nextPayday)}. You'll see one number to pay yourself, then tick it off.
            </p>
          )}
        </div>
      )}
      </div>
      {nav}
    </main>
  );
}

/** Chores are off: turn them on, setting a payday if there isn't one */
function TurnOnChores({ me, onDone }: { me: Me; onDone: () => void }) {
  const s = me.settings;
  const today = appDate(new Date(), s.timeZone, s.dayStartHour);
  const [freq, setFreq] = useState<PayFrequency>(s.payFrequency);
  const [next, setNext] = useState(s.nextPayday && s.nextPayday > today ? s.nextPayday : addDays(today, 14));
  const [cap, setCap] = useState(String(s.payCapCents / 100));
  const [error, setError] = useState("");
  const turnOn = async () => {
    try {
      await api.updateSettings({ householdOn: true, payFrequency: freq, nextPayday: next, payCapCents: Math.round(parseFloat(cap || "0") * 100) });
      onDone();
    } catch (e) { setError((e as Error).message); }
  };
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-3 pt-6 text-center">
        <Pill level={2} colour="cleaning" width={96} />
        <h2 className="m-0 text-[22px] font-extrabold">Household habits are switched off</h2>
        <p className="m-0 max-w-[320px] text-sm font-medium leading-relaxed text-quiet">Turn on household habits to earn pocket money for jobs around the house, paid on your payday.</p>
      </div>
      <div className="flex flex-col gap-3 rounded-[22px] bg-card p-[18px]">
        <span className="text-[15px] font-extrabold">How often are you paid?</span>
        <div className="flex flex-wrap gap-2">{(["weekly", "fortnightly", "monthly"] as PayFrequency[]).map((f) => <Chip key={f} on={freq === f} onClick={() => setFreq(f)}>{f[0].toUpperCase() + f.slice(1)}</Chip>)}</div>
        <label className="flex items-center justify-between gap-3"><span className="text-[15px] font-extrabold">Next payday</span>
          <input type="date" min={addDays(today, 1)} value={next} onChange={(e) => setNext(e.target.value)} className="rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-base font-extrabold" /></label>
        <label className="flex items-center justify-between gap-3"><span className="text-[15px] font-extrabold">Pay cap</span>
          <span className="flex items-center gap-1 font-extrabold">$<input inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} className="w-24 rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-right font-extrabold" aria-label="Pay cap in dollars" /></span></label>
      </div>
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      <PrimaryButton onClick={turnOn}>Turn on household habits</PrimaryButton>
      <span className="text-center text-xs font-semibold text-quiet">Then add household tasks in the Library.</span>
    </section>
  );
}

/** Progress toward this period's earnings goal */
function EarnGoal({ earned, goal, cap }: { earned: number; goal: number; cap: number }) {
  const done = earned >= goal;
  const pct = Math.min(100, Math.round((earned / goal) * 100));
  return (
    <div className="mt-2.5 flex flex-col gap-2" aria-label="Earnings goal">
      <div className="h-3 overflow-hidden rounded-full bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(earned, goal)}>
        <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${Math.max(pct, earned > 0 ? 4 : 0)}%`, background: done ? "#FFBC52" : "#FFA982" }} />
      </div>
      <span className="flex items-baseline justify-between gap-2 text-[13px] font-bold">
        {done ? <span>Goal reached. Nice work</span> : <span>{formatCents(earned)} of your {formatCents(goal)} goal</span>}
        <span className="text-xs font-semibold text-quiet">{earned >= cap ? "Cap reached" : `Cap ${formatCents(cap)}`}</span>
      </span>
    </div>
  );
}
