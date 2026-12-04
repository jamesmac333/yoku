import { useEffect, useState, type ReactNode } from "react";
import { LEVELS, type Me, type PayFrequency, type Settings as S, type Task } from "../../shared/model.ts";
import { addDays, appDate, formatCents, likelyEarnings, paysMoney, pricesForGoal, suggestedGoal } from "../../shared/rules.ts";
import { PriceReveal } from "../components/PriceReveal.tsx";
import { api } from "../api.ts";
import { Sheet } from "../components/Sheet.tsx";
import { canTapFeel } from "../today/feel.ts";
import { Chip, FIELD, PrimaryButton, TextButton, PlusIcon, MinusIcon } from "../components/ui.tsx";

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-[30px] w-[52px] flex-none rounded-full border-0 p-0 transition-colors ${on ? "bg-ink" : "bg-[#D9D6E2]"}`}>
      <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow-[0_1px_3px_rgba(30,27,46,0.25)] transition-all ${on ? "left-[25px]" : "left-[3px]"}`} />
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5" aria-label={title}>
      <h2 className="m-0 px-1 text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">{title}</h2>
      <div className="flex flex-col rounded-[22px] bg-card px-4">{children}</div>
    </section>
  );
}

function Row({ label, sub, children }: { label: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-[60px] items-center justify-between gap-3 border-b border-[#E9E7EE] py-3 last:border-b-0">
      <span className="flex min-w-0 flex-col"><span className="text-[15px] font-extrabold">{label}</span>{sub && <span className="text-xs font-semibold text-quiet">{sub}</span>}</span>
      {children}
    </div>
  );
}

const INPUT = "rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-base font-extrabold text-ink outline-none focus:border-ink";

/** A dollar amount that saves when you leave the box */
function Money({ cents, onSave, label, max = 100_000 }: { cents: number; onSave: (c: number) => void; label: string; max?: number }) {
  const [v, setV] = useState((cents / 100).toFixed(2));
  const commit = () => {
    const c = Math.round(parseFloat(v || "0") * 100);
    if (!Number.isFinite(c) || c < 0 || c > max) { setV((cents / 100).toFixed(2)); return; }
    setV((c / 100).toFixed(2));
    if (c !== cents) onSave(c);
  };
  return (
    <span className="flex items-center gap-1 font-extrabold">$<input inputMode="decimal" aria-label={label} value={v} onChange={(e) => setV(e.target.value)}
      onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} className={`${INPUT} w-[88px] text-right`} /></span>
  );
}

const HOURS = [0, 1, 2, 3, 4, 5, 6];
const hourText = (h: number) => (h === 0 ? "Midnight" : `${h}am`);
const zones = (() => { try { return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone"); } catch { return []; } })();

export function Settings({ me, onBack, onChanged, onSignedOut }: { me: Me; onBack: () => void; onChanged: () => void; onSignedOut: () => void }) {
  const [s, setS] = useState<S>(me.settings);
  const [name, setName] = useState(me.user.name);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const today = appDate(new Date(), s.timeZone, s.dayStartHour);
  // Household tasks, to work out prices from the earnings goal and what they add up to
  const [chores, setChores] = useState<Task[]>([]);
  const [recalc, setRecalc] = useState<{ prices: [number, number, number, number]; goal: number } | null>(null);
  const money = paysMoney(s);
  useEffect(() => {
    if (money) api.tasks().then((t) => setChores(t.filter((x) => x.side === "household" && !x.archived))).catch(() => {});
  }, [money]);
  const goal = s.earnGoalCents ?? suggestedGoal(s.payCapCents);
  const period = s.payFrequency === "weekly" ? "week" : s.payFrequency === "monthly" ? "month" : "fortnight";
  const likely = likelyEarnings(chores, s.pricesCents, s.payFrequency, s.choresPerDay);

  async function save(patch: Partial<S>) {
    setError("");
    const before = s;
    setS({ ...s, ...patch });
    try {
      setS(await api.updateSettings(patch));
      setSaved(true); setTimeout(() => setSaved(false), 1400);
      onChanged();
    } catch (e) { setS(before); setError((e as Error).message); }
  }
  async function saveName() {
    const n = name.trim();
    if (!n || n === me.user.name) { setName(me.user.name); return; }
    try { await api.updateMe(n); onChanged(); setSaved(true); setTimeout(() => setSaved(false), 1400); } catch (e) { setError((e as Error).message); }
  }

  // Earning money needs a payday in the future; offer one two weeks out if there isn't one
  const payday = (r: S["choreRewards"]): Partial<S> => (r === "money" && (!s.nextPayday || s.nextPayday <= today) ? { nextPayday: addDays(today, 14) } : {});

  const goalNote = !s.goalEnabled ? "Points still count, with no target" : s.goalPoints ? `${s.goalPoints} points a day` : "Yoku suggests one after 14 days";

  return (
    <main className="mx-auto flex min-h-full max-w-[560px] flex-col gap-5 px-5 pb-32 pt-8 lg:max-w-[640px] lg:pb-12 lg:pt-10">
      <div className="flex items-center justify-between">
        <TextButton quiet onClick={onBack}>← Profile</TextButton>
        <span aria-live="polite" className={`text-xs font-extrabold text-quiet transition-opacity ${saved ? "opacity-100" : "opacity-0"}`}>Saved</span>
      </div>
      <h1 className="-mt-2 m-0 text-[36px] font-extrabold leading-none tracking-[-0.02em]">Settings</h1>
      {error && <p role="alert" className="m-0 rounded-2xl bg-[#FFE4EC] px-4 py-3 text-sm font-bold text-[#B4235A]">{error}</p>}

      <Section title="You">
        <Row label="Name">
          <input aria-label="Name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={saveName}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} className={`${INPUT} w-[160px] text-right`} />
        </Row>
        <Row label="Signed in as" sub={me.user.email} />
      </Section>

      <Section title="What you track">
        <Row label="Personal habits" sub="Small tasks that build your habits, for points">
          <Switch label="Personal habits" on={s.personalOn} onChange={(v) => save({ personalOn: v })} />
        </Row>
        <Row label="Household habits" sub={s.choreRewards === "points" ? "Jobs around the house, for points" : "Jobs around the house, for pocket money"}>
          <Switch label="Household habits" on={s.householdOn} onChange={(v) => save(v ? { householdOn: true, ...payday(s.choreRewards) } : { householdOn: false })} />
        </Row>
        {s.householdOn && (
          <div className="flex flex-col gap-2.5 py-3">
            <span className="flex flex-col"><span className="text-[15px] font-extrabold">Household habits earn</span>
              <span className="text-xs font-semibold text-quiet">Pocket money you pay yourself on payday, or points like your habits</span></span>
            <span className="flex gap-1.5" role="radiogroup" aria-label="Household habits earn">
              <Chip on={s.choreRewards === "money"} onClick={() => s.choreRewards !== "money" && save({ choreRewards: "money", ...payday("money") })}>Pocket money</Chip>
              <Chip on={s.choreRewards === "points"} onClick={() => s.choreRewards !== "points" && save({ choreRewards: "points" })}>Points</Chip>
            </span>
          </div>
        )}
      </Section>

      <Section title="Daily goal">
        <Row label="Daily goal" sub={goalNote}>
          <Switch label="Daily goal" on={s.goalEnabled} onChange={(v) => save({ goalEnabled: v })} />
        </Row>
        {s.goalEnabled && (
          <Row label="Points a day" sub={s.goalPoints ? "Change it whenever you like" : "Or set one now"}>
            <span className="flex items-center gap-2">
              <button type="button" aria-label="Lower goal" onClick={() => save({ goalPoints: Math.max(5, (s.goalPoints ?? 60) - 5) })} className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-white text-ink"><MinusIcon /></button>
              <span className="min-w-[44px] text-center text-[17px] font-extrabold">{s.goalPoints ?? "—"}</span>
              <button type="button" aria-label="Raise goal" onClick={() => save({ goalPoints: Math.min(2000, (s.goalPoints ?? 55) + 5) })} className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-white text-ink"><PlusIcon /></button>
            </span>
          </Row>
        )}
        {s.goalEnabled && paysMoney(s) && (
          <Row label="Goal bonus" sub="Added to your pay on days you reach it">
            <Money label="Goal bonus" cents={s.goalBonusCents} max={10_000} onSave={(c) => save({ goalBonusCents: c })} />
          </Row>
        )}
      </Section>

      {paysMoney(s) && (
        <Section title="Pay">
          <div className="flex flex-col gap-2.5 border-b border-[#E9E7EE] py-3">
            <span className="text-[15px] font-extrabold">How often you're paid</span>
            <span className="flex gap-1.5">{(["weekly", "fortnightly", "monthly"] as PayFrequency[]).map((f) => (
              <Chip key={f} small on={s.payFrequency === f} onClick={() => save({ payFrequency: f })}>{f[0].toUpperCase() + f.slice(1)}</Chip>
            ))}</span>
          </div>
          <Row label="Next payday">
            <input type="date" aria-label="Next payday" min={addDays(today, 1)} value={s.nextPayday ?? ""} className={INPUT}
              onChange={(e) => { if (e.target.value && e.target.value > today) save({ nextPayday: e.target.value }); }} />
          </Row>
          <Row label="Earnings goal" sub={s.earnGoalCents === null ? `Not set yet. ${formatCents(goal)} is a good start` : s.earnGoalCents > s.payCapCents ? "Higher than your cap, so you'd never reach it" : `What you'd like to earn each ${period}`}>
            <Money key={`goal-${goal}`} label="Earnings goal" cents={goal} onSave={(c) => save({ earnGoalCents: c })} />
          </Row>
          <Row label="Household tasks on a typical day" sub="Prices assume about this many, so keeping lots of tasks as options doesn't make each one worth less">
            <span className="flex items-center gap-2">
              <button type="button" aria-label="Fewer a day" onClick={() => save({ choresPerDay: Math.max(1, s.choresPerDay - 1) })} className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-white text-ink"><MinusIcon /></button>
              <span className="min-w-[24px] text-center text-lg font-extrabold">{s.choresPerDay}</span>
              <button type="button" aria-label="More a day" onClick={() => save({ choresPerDay: Math.min(20, s.choresPerDay + 1) })} className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-white text-ink"><PlusIcon /></button>
            </span>
          </Row>
          <Row label="Re-balance prices automatically"
            sub={s.autoPrices ? "When you add or change household tasks, prices shift to keep you near your goal" : "Off, because you set a price by hand"}>
            <Switch label="Re-balance prices automatically" on={s.autoPrices} onChange={(v) => save(v ? { autoPrices: true, earnGoalCents: goal } : { autoPrices: false })} />
          </Row>
          <Row label="Pay cap" sub={`The most you'll ever pay yourself each ${period}`}>
            <Money label="Pay cap" cents={s.payCapCents} onSave={(c) => save({ payCapCents: c })} />
          </Row>
          {LEVELS.map((l, i) => (
            <Row key={l} label={`${l} task`} sub={i === 0 ? "What each level pays, unless a task has its own price" : undefined}>
              <Money key={`${l}-${s.pricesCents[i]}`} label={`${l} task price`} cents={s.pricesCents[i]} onSave={(c) => { const p = [...s.pricesCents] as S["pricesCents"]; p[i] = c; save({ pricesCents: p }); }} />
            </Row>
          ))}
          <div className="flex flex-col gap-2.5 py-3">
            {chores.length > 0 && (
              <span className="text-[13px] font-semibold leading-relaxed text-quiet">
                At these prices, doing about {Math.min(s.choresPerDay, 99)} household task{s.choresPerDay === 1 ? "" : "s"} a day earns about <b className="text-ink">{formatCents(likely)}</b> a {period}
                {Math.abs(likely - goal) > goal * 0.15 ? `, not quite your ${formatCents(goal)} goal.` : ", right around your goal."}
              </span>
            )}
            <button type="button" disabled={!chores.length} onClick={() => setRecalc({ prices: pricesForGoal(chores, goal, s.payFrequency, s.choresPerDay), goal })}
              className="self-start rounded-full border-[1.5px] border-ink bg-white px-4 py-2.5 text-[13px] font-extrabold text-ink disabled:opacity-30">
              Recalculate my prices from my goal
            </button>
          </div>
        </Section>
      )}

      <Section title="Your day">
        <Row label="New day starts at" sub="Late nights still count as the day before">
          <select aria-label="New day starts at" value={s.dayStartHour} onChange={(e) => save({ dayStartHour: Number(e.target.value) })} className={INPUT}>
            {HOURS.map((h) => <option key={h} value={h}>{hourText(h)}</option>)}
          </select>
        </Row>
        <Row label="Time zone">
          <select aria-label="Time zone" value={s.timeZone} onChange={(e) => save({ timeZone: e.target.value })} className={`${INPUT} max-w-[190px]`}>
            {(zones.includes(s.timeZone) ? zones : [s.timeZone, ...zones]).map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
          </select>
        </Row>
      </Section>

      <Section title="Feel">
        <Row label="Pop sound"><Switch label="Pop sound" on={s.sound} onChange={(v) => save({ sound: v })} /></Row>
        {canTapFeel() && (
          <Row label="Tap feel" sub="A light tap when you pop (iPhone needs iOS 18)"><Switch label="Tap feel" on={s.haptics} onChange={(v) => save({ haptics: v })} /></Row>
        )}
        <Row label="Reduce motion" sub="Calmer pops and no flip"><Switch label="Reduce motion" on={s.reducedMotion} onChange={(v) => save({ reducedMotion: v })} /></Row>
      </Section>

      <Section title="Your data">
        <Row label="Download my data" sub="Everything Yoku stores, as a JSON file">
          <a href="/api/export" download="yoku-data.json" className="rounded-xl bg-white px-3.5 py-2 text-[13px] font-extrabold text-ink no-underline">Download</a>
        </Row>
      </Section>

      <Section title="Start over or leave">
        <Row label="Start over" sub="Delete everything and go through setup again">
          <button type="button" onClick={() => setResetting(true)} className="rounded-xl border-0 bg-white px-3.5 py-2 text-[13px] font-extrabold text-[#B4235A]">Start over</button>
        </Row>
        <Row label="Delete my account" sub="Remove your account and everything in it, for good">
          <button type="button" onClick={() => setDeleting(true)} className="rounded-xl border-0 bg-white px-3.5 py-2 text-[13px] font-extrabold text-[#B4235A]">Delete</button>
        </Row>
      </Section>
      {recalc && (
        <Sheet title="New prices" onClose={() => setRecalc(null)}>
          <div className="flex flex-col gap-4">
            <PriceReveal prices={recalc.prices} likelyCents={likelyEarnings(chores, recalc.prices, s.payFrequency, s.choresPerDay)} capCents={s.payCapCents} payFrequency={s.payFrequency} scroll={false} />
            <span className="text-xs font-semibold leading-relaxed text-quiet">Worked out from your {formatCents(recalc.goal)} goal and your household tasks. Tasks with their own price keep it.</span>
            <PrimaryButton onClick={() => { save({ pricesCents: recalc.prices, earnGoalCents: recalc.goal, autoPrices: true }); setRecalc(null); }}>Use these prices</PrimaryButton>
            <TextButton quiet onClick={() => setRecalc(null)}>Keep mine</TextButton>
          </div>
        </Sheet>
      )}
      {resetting && <StartOverSheet onClose={() => setResetting(false)} onDone={onChanged} />}
      {deleting && <DeleteAccountSheet onClose={() => setDeleting(false)} onDone={onSignedOut} />}

      <a href="/privacy" className="text-center text-[13px] font-extrabold text-ink">Privacy and terms</a>
      <button type="button" onClick={async () => { await api.signOut(); onSignedOut(); }}
        className="rounded-[18px] border-[1.5px] border-line bg-white p-4 text-base font-extrabold text-ink">Sign out</button>
    </main>
  );
}

function StartOverSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ok = text.trim().toLowerCase() === "start over";
  const go = async () => {
    setBusy(true); setError("");
    try { await api.startOver(); window.scrollTo(0, 0); onDone(); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Sheet title="Start over" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (ok && !busy) go(); }}>
        <h2 className="m-0 text-[22px] font-extrabold">Start over?</h2>
        <p className="m-0 text-sm font-medium leading-relaxed text-quiet">
          This deletes your habits and their tasks, every pop, your pay history and your settings, then takes you back through setup. You'll stay signed in. It can't be undone.
        </p>
        <label className="flex flex-col gap-2"><span className="text-[15px] font-extrabold">Type "start over" to confirm</span>
          <input autoFocus className={FIELD} value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="none" autoComplete="off" /></label>
        {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
        <PrimaryButton type="submit" disabled={!ok || busy}>{busy ? "Starting over…" : "Delete everything and start over"}</PrimaryButton>
        <TextButton quiet onClick={onClose}>Cancel</TextButton>
      </form>
    </Sheet>
  );
}

function DeleteAccountSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ok = text.trim().toLowerCase() === "delete my account";
  const go = async () => {
    setBusy(true); setError("");
    try { await api.deleteAccount(); onDone(); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Sheet title="Delete my account" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (ok && !busy) go(); }}>
        <h2 className="m-0 text-[22px] font-extrabold">Delete your account?</h2>
        <p className="m-0 text-sm font-medium leading-relaxed text-quiet">
          This permanently deletes your account: your name and email, every habit and task, every pop, your pay history and your settings.
          You'll be signed out. It can't be undone. Backups are cleared within 14 days.
        </p>
        <p className="m-0 text-sm font-medium leading-relaxed text-quiet">Want a copy first? Use Download my data before you delete.</p>
        <label className="flex flex-col gap-2"><span className="text-[15px] font-extrabold">Type "delete my account" to confirm</span>
          <input autoFocus className={FIELD} value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="none" autoComplete="off" /></label>
        {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
        <button type="submit" disabled={!ok || busy} className="rounded-[18px] border-0 bg-[#B4235A] p-4 text-base font-extrabold text-white disabled:opacity-40">
          {busy ? "Deleting…" : "Delete my account for good"}
        </button>
        <TextButton quiet onClick={onClose}>Cancel</TextButton>
      </form>
    </Sheet>
  );
}
