import { useEffect, useState, type ReactNode } from "react";
import { type Me, type Settings as S } from "../../shared/model.ts";
import { api } from "../api.ts";
import { Sheet } from "../components/Sheet.tsx";
import { canTapFeel } from "../today/feel.ts";
import { SplitPie } from "../components/SplitPie.tsx";
import { earnsText } from "../../shared/rules.ts";
import type { SplitView } from "../../shared/model.ts";
import { FIELD, PrimaryButton, TextButton, PlusIcon, MinusIcon, Switch } from "../components/ui.tsx";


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
  // The points split, loaded when both kinds of habit are on
  const [split, setSplit] = useState<SplitView | null>(null);
  useEffect(() => { if (s.personalOn && s.householdOn) api.split().then(setSplit).catch(() => {}); }, [s.personalOn, s.householdOn]);
  async function saveSplit(n: number) {
    setError("");
    try {
      const v = await api.setSplit(n);
      setSplit(v);
      setS((x) => ({ ...x, split: v.split, personalX: v.personalX, householdX: v.householdX }));
      setSaved(true); setTimeout(() => setSaved(false), 1400);
      onChanged();
    } catch (e) { setError((e as Error).message); }
  }

  async function saveName() {
    const n = name.trim();
    if (!n || n === me.user.name) { setName(me.user.name); return; }
    try { await api.updateMe(n); onChanged(); setSaved(true); setTimeout(() => setSaved(false), 1400); } catch (e) { setError((e as Error).message); }
  }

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
        <Row label="Personal habits" sub={`Small tasks that build your habits, for ${s.split ? earnsText("personal", s) : "points"}`}>
          <Switch label="Personal habits" on={s.personalOn} onChange={(v) => save({ personalOn: v })} />
        </Row>
        <Row label="Household habits" sub={`Jobs around the house, for ${earnsText("household", s)}`}>
          <Switch label="Household habits" on={s.householdOn} onChange={(v) => save({ householdOn: v })} />
        </Row>
      </Section>

      {s.personalOn && s.householdOn && (
        <Section title="Where your points come from">
          <div className="flex flex-col gap-3 py-4">
            <span className="text-sm font-semibold leading-snug text-quiet">Drag the handle to split your points. Task values change to match what you usually do; points you've already earned stay as they are.</span>
            {split ? <SplitPie value={split.split} mix={split.mix} onChange={saveSplit} /> : <span className="h-[320px]" />}
            {split && !split.set && <span className="text-center text-xs font-bold text-quiet">This is what you earn now. Move it to set your own split.</span>}
          </div>
        </Section>
      )}

      <Section title="Daily goal">
        <Row label="Daily goal" sub={goalNote}>
          <Switch label="Daily goal" on={s.goalEnabled} onChange={(v) => save({ goalEnabled: v })} />
        </Row>
        {s.goalEnabled && (
          <Row label="Points a day" sub={s.goalPoints ? "Change it whenever you like" : "Or set one now"}>
            <span className="flex items-center gap-2">
              <button type="button" aria-label="Lower goal" onClick={() => save({ goalPoints: Math.max(5, (s.goalPoints ?? 60) - 5) })} className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-white text-ink"><MinusIcon /></button>
              <span className="min-w-[44px] text-center text-[17px] font-extrabold">{s.goalPoints ?? <span className="text-xs font-bold text-quiet">Not set</span>}</span>
              <button type="button" aria-label="Raise goal" onClick={() => save({ goalPoints: Math.min(2000, (s.goalPoints ?? 55) + 5) })} className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-white text-ink"><PlusIcon /></button>
            </span>
          </Row>
        )}
      </Section>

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
          <a href="/api/export" download="yoku-data.json" className="rounded-full border-0 bg-chip px-4 py-2 text-[13px] font-extrabold whitespace-nowrap text-ink no-underline">Download</a>
        </Row>
      </Section>

      <Section title="Start over or leave">
        <Row label="Start over" sub="Delete everything and go through setup again">
          <button type="button" onClick={() => setResetting(true)} className="rounded-full border-0 bg-[#FDE4E4] px-4 py-2 text-[13px] font-extrabold whitespace-nowrap text-[#C4363B]">Start over</button>
        </Row>
        <Row label="Delete my account" sub="Remove your account and everything in it, for good">
          <button type="button" onClick={() => setDeleting(true)} className="rounded-full border-0 bg-[#FDE4E4] px-4 py-2 text-[13px] font-extrabold whitespace-nowrap text-[#C4363B]">Delete</button>
        </Row>
      </Section>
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
