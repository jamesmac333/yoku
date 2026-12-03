import { useMemo, useState } from "react";
import { CATEGORY_COLOUR, CHORE_BANK, CHORE_CATEGORIES, colourFor, ideasFor, STARTER_THEMES, type BankTask } from "../../shared/bank.ts";
import { LEVELS, type ChoreRewards, type ColourKey, type Frequency, type Level, type PayFrequency, type Weekday } from "../../shared/model.ts";
import { addDays, appDate, suggestPrices } from "../../shared/rules.ts";
import { api, type StepInput } from "../api.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { Card, Chip, Dot, FIELD, Heading, PrimaryButton, TextButton } from "../components/ui.tsx";

type Screen = "purpose" | "themes" | "tasks" | "chores" | "rewards";
interface ThemeDraft { name: string; colour: ColourKey; steps: StepInput[] }
interface ChoreDraft extends StepInput { category: string; colour: ColourKey }

const FREQ_LABEL: Record<Frequency, string> = { daily: "Daily", weekly: "Weekly", fortnightly: "Fortnightly", monthly: "Monthly", adhoc: "Ad hoc" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dollars = (cents: number) => (cents / 100).toFixed(2).replace(/\.00$/, "");
const toCents = (s: string) => Math.round(parseFloat(s.replace(/[^0-9.]/g, "") || "0") * 100);

export function Onboarding({ name, timeZone, onDone }: { name: string; timeZone: string; onDone: () => void }) {
  const [purpose, setPurpose] = useState<"personal" | "household" | "both" | null>(null);
  const [screen, setScreen] = useState<Screen>("purpose");
  const [themes, setThemes] = useState<ThemeDraft[]>([]);
  const [chores, setChores] = useState<ChoreDraft[]>([]);
  const today = appDate(new Date(), timeZone, 3);
  const [payFrequency, setPayFrequency] = useState<PayFrequency>("fortnightly");
  const [nextPayday, setNextPayday] = useState(addDays(today, 14));
  const [cap, setCap] = useState("100");
  const [bonus, setBonus] = useState("1");
  const [priceOverrides, setPriceOverrides] = useState<(string | null)[]>([null, null, null, null]);
  const [rewards, setRewards] = useState<ChoreRewards>("money");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const personal = purpose === "personal" || purpose === "both";
  const household = purpose === "household" || purpose === "both";
  const flow: Screen[] = ["purpose", ...(personal ? (["themes", "tasks"] as Screen[]) : []), ...(household ? (["chores", "rewards"] as Screen[]) : [])];
  const index = flow.indexOf(screen);
  const last = index === flow.length - 1;

  const suggested = useMemo(
    () => suggestPrices(chores, toCents(cap), payFrequency, { enabled: true, bonusCents: toCents(bonus) }),
    [chores, cap, payFrequency, bonus],
  );
  const prices = suggested.map((p, i) => (priceOverrides[i] !== null ? toCents(priceOverrides[i]!) : p)) as [number, number, number, number];

  const go = (delta: number) => {
    setError("");
    setScreen(flow[Math.min(flow.length - 1, Math.max(0, index + delta))]);
    window.scrollTo(0, 0);
  };

  async function finish() {
    setSaving(true);
    setError("");
    try {
      await api.completeOnboarding({
        personalOn: personal,
        householdOn: household,
        choreRewards: rewards,
        themes: personal ? themes : [],
        chores: household ? chores : [],
        money: household && rewards === "money" ? { payFrequency, nextPayday, payCapCents: toCents(cap), goalBonusCents: toCents(bonus), pricesCents: prices } : {},
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  const canContinue =
    (screen === "purpose" && purpose !== null) ||
    (screen === "themes" && themes.length > 0) ||
    (screen === "tasks" && (household || themes.some((t) => t.steps.length > 0))) ||
    (screen === "chores" && (personal || chores.length > 0)) ||
    (screen === "rewards" && (rewards === "points" || (!!nextPayday && nextPayday > today && toCents(cap) > 0)));

  const footerNote =
    screen === "themes" ? `${themes.length} theme${themes.length === 1 ? "" : "s"}` :
    screen === "tasks" ? (() => { const n = themes.reduce((sum, t) => sum + t.steps.length, 0); return `${n} task${n === 1 ? "" : "s"} across ${themes.length} theme${themes.length === 1 ? "" : "s"}`; })() :
    screen === "chores" ? `${chores.length} chore${chores.length === 1 ? "" : "s"} picked` :
    screen === "rewards" ? "You can change any of this later in Settings." : "";

  return (
    <main className="mx-auto flex min-h-full max-w-[440px] flex-col gap-[22px] px-5 pb-9 pt-8">
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          {index > 0 ? <TextButton quiet onClick={() => go(-1)}>← Back</TextButton> : <span />}
          <span className="text-xs font-extrabold text-quiet">{index + 1} of {flow.length}</span>
        </div>
        <div className="flex gap-1.5" aria-hidden="true">
          {flow.map((s, i) => <span key={s} className={`h-[5px] flex-1 rounded-[3px] ${i <= index ? "bg-ink" : "bg-line"}`} />)}
        </div>
      </div>

      {screen === "purpose" && <Purpose name={name} value={purpose} onChange={setPurpose} />}
      {screen === "themes" && <Themes themes={themes} setThemes={setThemes} />}
      {screen === "tasks" && <Tasks themes={themes} setThemes={setThemes} />}
      {screen === "chores" && <Chores chores={chores} setChores={setChores} />}
      {screen === "rewards" && (
        <>
          <Rewards value={rewards} onChange={setRewards} />
          {rewards === "money" && (
            <Payday {...{ payFrequency, setPayFrequency, nextPayday, setNextPayday, cap, setCap, bonus, setBonus, prices, priceOverrides, setPriceOverrides, today, choreCount: chores.length }} />
          )}
        </>
      )}

      <div className="mt-auto flex flex-col gap-2.5 pt-2">
        {error && <p role="alert" className="m-0 text-center text-sm font-bold text-[#B4235A]">{error}</p>}
        <PrimaryButton disabled={!canContinue || saving} onClick={last ? finish : () => go(1)}>
          {saving ? "Saving…" : last ? (household ? "Fill my first pack" : "Done") : "Continue"}
        </PrimaryButton>
        {footerNote && <span className="text-center text-xs font-semibold text-quiet">{footerNote}</span>}
      </div>
    </main>
  );
}

// ---------- 1. What do you want to track?

function Purpose({ name, value, onChange }: { name: string; value: string | null; onChange: (v: "personal" | "household" | "both") => void }) {
  const options: { key: "personal" | "household" | "both"; title: string; sub: string; pills: [Level, ColourKey][] }[] = [
    { key: "personal", title: "Personal habits", sub: "Small tasks that build the habits you care about. Earns points.", pills: [[1, "fitness"]] },
    { key: "household", title: "Household chores", sub: "Jobs around the house. Earns pocket money on your payday, or points.", pills: [[2, "cleaning"]] },
    { key: "both", title: "Both", sub: "One pack with habits and chores mixed together.", pills: [[0, "creative"], [1, "garden"]] },
  ];
  return (
    <>
      <Heading title="What do you want to track?" sub={`Kia ora ${name}. Pick one or both. You can turn the other on any time in Settings.`} />
      <div className="flex flex-col gap-3" role="radiogroup" aria-label="What do you want to track?">
        {options.map((o) => {
          const on = value === o.key;
          return (
            <button key={o.key} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.key)}
              className={`flex items-center gap-3.5 rounded-[22px] border-2 p-[18px] text-left ${on ? "border-ink bg-white" : "border-transparent bg-card"}`}>
              <span className="flex w-16 flex-col items-center">{o.pills.map(([l, c], i) => <Pill key={i} level={l} colour={c} width={o.pills.length > 1 ? 56 : 68} />)}</span>
              <span className="flex flex-1 flex-col gap-1">
                <span className="text-[17px] font-extrabold">{o.title}</span>
                <span className="text-[13px] font-medium leading-snug text-quiet">{o.sub}</span>
              </span>
              <span aria-hidden="true" className={`flex h-6 w-6 flex-none items-center justify-center rounded-full border-2 text-[13px] font-extrabold text-white ${on ? "border-ink bg-ink" : "border-[#C9C6D3] bg-white"}`}>{on ? "✓" : ""}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---------- 2. Your themes

function Themes({ themes, setThemes }: { themes: ThemeDraft[]; setThemes: (t: ThemeDraft[]) => void }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const name = raw.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!name || themes.some((t) => t.name.toLowerCase() === name.toLowerCase())) return;
    const label = name.charAt(0).toUpperCase() + name.slice(1);
    setThemes([...themes, { name: label, colour: colourFor(name, themes.map((t) => t.colour)), steps: [] }]);
    setText("");
  };
  return (
    <>
      <Heading title="What personal habits are you trying to build?" sub="Type your own or pick from below. Each one becomes a theme, and next you'll add small tasks to it." />
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); add(text); }}>
        <div className="flex gap-2">
          <input className={`${FIELD} min-w-0 flex-1`} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. sleeping better" aria-label="Add a theme" maxLength={40} />
          <button type="submit" disabled={!text.trim()} className="rounded-2xl border-0 bg-ink px-4 text-sm font-extrabold text-white disabled:opacity-30">Add</button>
        </div>
        {themes.length > 0 && (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {themes.map((t) => {
              const [c, d] = COLOUR[t.colour];
              return (
                <li key={t.name} className="inline-flex items-center gap-2 rounded-full border-[1.5px] py-2.5 pl-3.5 pr-2 text-sm font-extrabold" style={{ background: c, borderColor: d }}>
                  {t.name}
                  <button type="button" aria-label={`Remove ${t.name}`} onClick={() => setThemes(themes.filter((x) => x !== t))} className="border-0 bg-transparent px-1 text-base font-extrabold text-ink/60">×</button>
                </li>
              );
            })}
          </ul>
        )}
      </form>
      <Card>
        <span className="text-[13px] font-extrabold text-quiet">Or start with one of these</span>
        <div className="flex flex-wrap gap-2">
          {STARTER_THEMES.filter((s) => !themes.some((t) => t.name === s)).map((s) => <Chip key={s} onClick={() => add(s)}>+ {s}</Chip>)}
        </div>
      </Card>
    </>
  );
}

// ---------- 3. Small tasks

function LevelPicker({ value, onChange, colour }: { value: Level; onChange: (l: Level) => void; colour: ColourKey }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Difficulty">
      {LEVELS.map((n, i) => {
        const on = value === i;
        return (
          <button key={n} type="button" role="radio" aria-checked={on} onClick={() => onChange(i as Level)}
            className={`inline-flex items-center gap-1 rounded-full border-[1.5px] py-[5px] pl-1 pr-2.5 text-xs font-extrabold ${on ? "border-ink bg-ink text-white" : "border-line bg-white text-ink"}`}>
            <Pill level={i as Level} colour={colour} width={32} />{n}
          </button>
        );
      })}
    </div>
  );
}

function FrequencyPicker({ value, onChange, day, onDay }: { value: Frequency; onChange: (f: Frequency) => void; day: Weekday | null; onDay: (d: Weekday | null) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(FREQ_LABEL) as Frequency[]).map((f) => <Chip key={f} small on={value === f} onClick={() => onChange(f)}>{FREQ_LABEL[f]}</Chip>)}
      </div>
      {value !== "daily" && value !== "adhoc" && (
        <label className="flex items-center gap-2 text-xs font-bold text-quiet">
          Preferred day
          <select value={day ?? ""} onChange={(e) => onDay(e.target.value === "" ? null : (Number(e.target.value) as Weekday))}
            className="rounded-xl border-[1.5px] border-line bg-white px-2 py-1.5 text-xs font-extrabold text-ink">
            <option value="">Any day</option>
            {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

function StepComposer({ theme, onAdd, onCancel, initial }: { theme: ThemeDraft; onAdd: (s: StepInput) => void; onCancel?: () => void; initial?: StepInput }) {
  const ideas = ideasFor(theme.name);
  const [name, setName] = useState(initial?.name ?? "");
  const [level, setLevel] = useState<Level>(initial?.level ?? 0);
  const [frequency, setFrequency] = useState<Frequency>(initial?.frequency ?? "daily");
  const [day, setDay] = useState<Weekday | null>(initial?.preferredDay ?? null);
  const submit = () => {
    if (!name.trim()) return;
    onAdd({ name: name.trim().replace(/\s+/g, " ").slice(0, 80), level, frequency, preferredDay: frequency === "daily" || frequency === "adhoc" ? null : day });
    setName("");
    setLevel(0);
  };
  return (
    <form className="flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-ink bg-white p-3.5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <input autoFocus={!!initial} value={name} onChange={(e) => setName(e.target.value)} placeholder={`e.g. ${ideas[0]?.name.toLowerCase() ?? "5-minute practice"}`} aria-label={`A small task for ${theme.name}`}
        maxLength={80} className="border-0 p-0 text-[15px] font-extrabold text-ink outline-none placeholder:font-semibold placeholder:text-[#A19DB0]" />
      <LevelPicker value={level} onChange={setLevel} colour={theme.colour} />
      <FrequencyPicker value={frequency} onChange={setFrequency} day={day} onDay={setDay} />
      {level >= 2 && (
        <span className="rounded-xl bg-card px-3 py-2.5 text-xs font-semibold leading-relaxed text-quiet">
          Big one. Want to add a smaller version too, for low-energy days?
        </span>
      )}
      <div className="flex justify-end gap-3">
        {onCancel && <TextButton quiet onClick={onCancel}>Cancel</TextButton>}
        <button type="submit" disabled={!name.trim()} className="border-0 bg-transparent p-1 text-[13px] font-extrabold text-ink disabled:opacity-30">Add task</button>
      </div>
    </form>
  );
}

function Tasks({ themes, setThemes }: { themes: ThemeDraft[]; setThemes: (t: ThemeDraft[]) => void }) {
  const [composing, setComposing] = useState<string | null>(null);
  const [ideasOpen, setIdeasOpen] = useState<string | null>(null);
  // An idea tapped from the bank, waiting in the step box to be edited and added
  const [draft, setDraft] = useState<{ theme: string; step: StepInput; key: number } | null>(null);
  const update = (t: ThemeDraft, steps: StepInput[]) => setThemes(themes.map((x) => (x === t ? { ...x, steps } : x)));
  return (
    <>
      <Heading title="Small tasks" sub="Things you can do during the day that build each habit. Small enough to manage on a tired day." />
      {themes.map((t) => {
        const ideas = ideasFor(t.name).filter((i) => !t.steps.some((s) => s.name === i.name));
        const showComposer = t.steps.length === 0 || composing === t.name || draft?.theme === t.name;
        const initial = draft?.theme === t.name ? draft.step : undefined;
        return (
          <Card key={t.name}>
            <div className="flex items-center gap-2.5"><Dot colour={t.colour} /><h2 className="m-0 text-[17px] font-extrabold">{t.name}</h2></div>
            <span className="text-[13px] font-semibold text-quiet">What's one small task you could do toward this today?</span>
            {t.steps.map((s, i) => (
              <div key={i} className="flex items-center gap-2.5 rounded-2xl bg-white p-3">
                <Pill level={s.level} colour={t.colour} width={56} />
                <div className="flex flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-extrabold">{s.name}</span>
                  <span className="text-xs font-semibold text-quiet">{LEVELS[s.level]} · {FREQ_LABEL[s.frequency]}{s.preferredDay !== null ? ` · ${DAYS[s.preferredDay]}` : ""}</span>
                </div>
                <TextButton quiet onClick={() => update(t, t.steps.filter((_, j) => j !== i))}>Remove</TextButton>
              </div>
            ))}
            {showComposer && (
              <StepComposer key={draft?.theme === t.name ? draft.key : "blank"} theme={t} initial={initial}
                onAdd={(s) => { update(t, [...t.steps, s]); setComposing(null); setDraft(null); }}
                onCancel={t.steps.length || initial ? () => { setComposing(null); setDraft(null); } : undefined} />
            )}
            <div className="flex items-center justify-between pt-0.5">
              {!showComposer ? <TextButton onClick={() => setComposing(t.name)}>+ Another task</TextButton> : <span />}
              {ideas.length > 0 && (
                <TextButton quiet onClick={() => setIdeasOpen(ideasOpen === t.name ? null : t.name)}>
                  Ideas ({ideas.length}) {ideasOpen === t.name ? "▴" : "▾"}
                </TextButton>
              )}
            </div>
            {ideasOpen === t.name && (
              <div className="flex flex-wrap gap-2">
                <span className="w-full text-xs font-semibold text-quiet">Tap one to put it in the box above, then make it yours.</span>
                {ideas.map((i: BankTask) => (
                  <Chip key={i.name} small onClick={() => setDraft({ theme: t.name, step: { name: i.name, level: i.level, frequency: i.frequency, preferredDay: null }, key: Date.now() })}>{i.name}</Chip>
                ))}
              </div>
            )}
          </Card>
        );
      })}
    </>
  );
}

// ---------- 4. Pick chores

function Chores({ chores, setChores }: { chores: ChoreDraft[]; setChores: (c: ChoreDraft[]) => void }) {
  const [adding, setAdding] = useState<string | null>(null);
  // The chore just picked (or tapped again), asking how hard it is and how often
  const [asking, setAsking] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [customLevel, setCustomLevel] = useState<Level>(0);
  const [customFreq, setCustomFreq] = useState<Frequency>("weekly");
  const picked = (name: string) => chores.some((c) => c.name === name);
  const tap = (b: BankTask) => {
    if (!picked(b.name)) setChores([...chores, { name: b.name, level: b.level, frequency: b.frequency, preferredDay: null, category: b.category, colour: CATEGORY_COLOUR[b.category] }]);
    setAsking(asking === b.name && picked(b.name) ? null : b.name);
  };
  const set = (name: string, patch: Partial<ChoreDraft>) => setChores(chores.map((c) => (c.name === name ? { ...c, ...patch } : c)));
  const addCustom = (category: string) => {
    const name = custom.trim().replace(/\s+/g, " ").slice(0, 80);
    if (!name || picked(name)) return;
    setChores([...chores, { name, level: customLevel, frequency: customFreq, preferredDay: null, category, colour: CATEGORY_COLOUR[category] ?? "organising" }]);
    setCustom(""); setCustomLevel(0); setAdding(null);
  };
  const customs = chores.filter((c) => !CHORE_BANK.some((b) => b.name === c.name));
  return (
    <>
      <Heading title="Pick your chores" sub="Tap the ones you do, then say how hard each one is for you and how often it needs doing." />
      {[...CHORE_CATEGORIES, "Other chores"].map((cat) => {
        const bank = CHORE_BANK.filter((b) => b.category === cat);
        const mine = customs.filter((c) => c.category === cat);
        const colour = CATEGORY_COLOUR[cat] ?? "organising";
        const count = chores.filter((c) => c.category === cat).length;
        if (cat === "Other chores" && !mine.length && adding !== cat) {
          return <div key={cat}><TextButton quiet onClick={() => setAdding(cat)}>+ Add a chore that doesn't fit these</TextButton></div>;
        }
        const open = chores.find((x) => x.name === asking && x.category === cat);
        return (
          <section key={cat} className="flex flex-col gap-2.5" aria-label={cat}>
            <div className="flex items-baseline justify-between">
              <h2 className="m-0 text-lg font-extrabold">{cat}</h2>
              {count > 0 && <span className="text-xs font-bold text-quiet">{count} picked</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {bank.map((b) => <Chip key={b.name} colour={colour} on={picked(b.name)} onClick={() => tap(b)}>{b.name}</Chip>)}
              {mine.map((m) => <Chip key={m.name} colour={colour} on onClick={() => setAsking(asking === m.name ? null : m.name)}>{m.name}</Chip>)}
              {adding !== cat && <TextButton quiet onClick={() => { setAdding(cat); setCustom(""); }}>+ Add your own</TextButton>}
            </div>
            {open && (
              <div role="group" aria-label={`About ${open.name}`} className="flex flex-col gap-3 rounded-2xl border-[1.5px] border-ink bg-white p-3.5">
                <span className="text-sm font-extrabold">How hard is “{open.name}” for you?</span>
                <LevelPicker value={open.level} onChange={(l) => set(open.name, { level: l })} colour={colour} />
                <span className="text-sm font-extrabold">How often does it need doing?</span>
                <FrequencyPicker value={open.frequency} day={open.preferredDay}
                  onChange={(f) => set(open.name, { frequency: f, preferredDay: f === "daily" || f === "adhoc" ? null : open.preferredDay })}
                  onDay={(d) => set(open.name, { preferredDay: d })} />
                <span className="text-xs font-semibold text-quiet">This only shapes suggestions. Nothing repeats on its own.</span>
                <div className="flex items-center justify-between">
                  <TextButton quiet onClick={() => { setChores(chores.filter((c) => c.name !== open.name)); setAsking(null); }}>Remove</TextButton>
                  <button type="button" onClick={() => setAsking(null)} className="rounded-full border-0 bg-ink px-4 py-2 text-[13px] font-extrabold text-white">Done</button>
                </div>
              </div>
            )}
            {adding === cat && (
              <form className="flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-ink bg-white p-3.5" onSubmit={(e) => { e.preventDefault(); addCustom(cat); }}>
                <input autoFocus value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. give the cat her medicine" aria-label={`Your own ${cat} chore`}
                  maxLength={80} className="border-0 p-0 text-[15px] font-extrabold text-ink outline-none placeholder:font-semibold placeholder:text-[#A19DB0]" />
                <span className="text-sm font-extrabold">How hard is it for you?</span>
                <LevelPicker value={customLevel} onChange={setCustomLevel} colour={colour} />
                <span className="text-sm font-extrabold">How often does it need doing?</span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(FREQ_LABEL) as Frequency[]).map((f) => <Chip key={f} small on={customFreq === f} onClick={() => setCustomFreq(f)}>{FREQ_LABEL[f]}</Chip>)}
                </div>
                <div className="flex justify-end gap-3">
                  <TextButton quiet onClick={() => setAdding(null)}>Cancel</TextButton>
                  <button type="submit" disabled={!custom.trim()} className="border-0 bg-transparent p-1 text-[13px] font-extrabold disabled:opacity-30">Add chore</button>
                </div>
              </form>
            )}
          </section>
        );
      })}
    </>
  );
}

// ---------- 5. How chores are rewarded

function Rewards({ value, onChange }: { value: ChoreRewards; onChange: (v: ChoreRewards) => void }) {
  const options: { key: ChoreRewards; title: string; sub: string }[] = [
    { key: "money", title: "Pocket money", sub: "Each chore is worth a little money. Pay yourself on payday, with a cap so it stays affordable." },
    { key: "points", title: "Points", sub: "Chores earn points like your habits. No money involved." },
  ];
  return (
    <>
      <Heading title="How should chores be rewarded?" sub="Paying yourself is a great motivator, but it isn't for everyone. You can switch any time." />
      <div className="flex flex-col gap-3" role="radiogroup" aria-label="Chores earn">
        {options.map((o) => {
          const on = value === o.key;
          return (
            <button key={o.key} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.key)}
              className={`flex items-center gap-3.5 rounded-[22px] border-2 p-[18px] text-left ${on ? "border-ink bg-white" : "border-transparent bg-card"}`}>
              <span aria-hidden="true" className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-chip text-lg font-extrabold">{o.key === "money" ? "$" : "pts"}</span>
              <span className="flex flex-1 flex-col gap-1">
                <span className="text-[17px] font-extrabold">{o.title}</span>
                <span className="text-[13px] font-medium leading-snug text-quiet">{o.sub}</span>
              </span>
              <span aria-hidden="true" className={`flex h-6 w-6 flex-none items-center justify-center rounded-full border-2 text-[13px] font-extrabold text-white ${on ? "border-ink bg-ink" : "border-[#C9C6D3] bg-white"}`}>{on ? "✓" : ""}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---------- 6. Payday and prices

function Payday(p: {
  payFrequency: PayFrequency; setPayFrequency: (f: PayFrequency) => void; nextPayday: string; setNextPayday: (d: string) => void;
  cap: string; setCap: (s: string) => void; bonus: string; setBonus: (s: string) => void; prices: number[];
  priceOverrides: (string | null)[]; setPriceOverrides: (o: (string | null)[]) => void; today: string; choreCount: number;
}) {
  const money = "w-24 rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-right text-[15px] font-extrabold text-ink";
  const row = "flex items-center justify-between gap-3 border-b border-line py-3.5";
  return (
    <>
      <h2 className="m-0 mt-2 text-xl font-extrabold">Payday and prices</h2>
      <p className="-mt-3 m-0 text-sm font-medium leading-relaxed text-quiet">Set your payday and limit. We'll suggest what each chore is worth.</p>
      <div className="flex flex-col rounded-[22px] bg-card px-[18px] py-1">
        <div className="flex flex-col gap-2.5 border-b border-line py-3.5">
          <span className="text-[15px] font-extrabold">How often are you paid?</span>
          <div className="flex flex-wrap gap-2">
            {(["weekly", "fortnightly", "monthly"] as PayFrequency[]).map((f) => (
              <Chip key={f} on={p.payFrequency === f} onClick={() => p.setPayFrequency(f)}>{f[0].toUpperCase() + f.slice(1)}</Chip>
            ))}
          </div>
        </div>
        <label className={row}>
          <span className="text-[15px] font-extrabold">Next payday</span>
          <input type="date" min={addDays(p.today, 1)} value={p.nextPayday} onChange={(e) => p.setNextPayday(e.target.value)}
            className="rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-sm font-extrabold text-ink" />
        </label>
        <label className={row}>
          <span className="flex flex-col gap-0.5"><span className="text-[15px] font-extrabold">Pay cap</span>
            <span className="text-xs font-medium text-quiet">The most you'll pay yourself each {p.payFrequency === "monthly" ? "month" : p.payFrequency === "weekly" ? "week" : "fortnight"}</span></span>
          <span className="flex items-center gap-1 text-[15px] font-extrabold">$<input inputMode="decimal" value={p.cap} onChange={(e) => p.setCap(e.target.value)} className={money} aria-label="Pay cap in dollars" /></span>
        </label>
        <label className="flex items-center justify-between gap-3 py-3.5">
          <span className="flex flex-col gap-0.5"><span className="text-[15px] font-extrabold">Daily goal bonus</span>
            <span className="text-xs font-medium text-quiet">Starts once your goal is set after 2 weeks. You can turn the goal off.</span></span>
          <span className="flex items-center gap-1 text-[15px] font-extrabold">$<input inputMode="decimal" value={p.bonus} onChange={(e) => p.setBonus(e.target.value)} className={money} aria-label="Daily goal bonus in dollars" /></span>
        </label>
      </div>
      <Card>
        <div className="flex items-baseline justify-between"><h2 className="m-0 text-lg font-extrabold">Suggested prices</h2><span className="text-xs font-bold text-quiet">Updates live</span></div>
        <div className="grid grid-cols-4 gap-2">
          {LEVELS.map((n, i) => (
            <label key={n} className="flex flex-col items-center gap-1 rounded-2xl bg-white px-1 py-3">
              <Pill level={i as Level} colour="cleaning" width={64} />
              <span className="text-xs font-extrabold">{n}</span>
              <span className="flex items-center text-lg font-extrabold tracking-tight">$
                <input inputMode="decimal" aria-label={`${n} chore price in dollars`}
                  value={p.priceOverrides[i] ?? dollars(p.prices[i])}
                  onChange={(e) => p.setPriceOverrides(p.priceOverrides.map((o, j) => (j === i ? e.target.value : o)))}
                  className="w-12 border-0 bg-transparent p-0 text-lg font-extrabold text-ink outline-none" />
              </span>
            </label>
          ))}
        </div>
        <span className="text-xs font-medium leading-relaxed text-quiet">
          Based on your {p.choreCount} chores and a ${p.cap || 0} cap, leaving room for goal bonuses. Tap a price to change it.
        </span>
      </Card>
    </>
  );
}
