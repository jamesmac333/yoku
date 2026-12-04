import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_COLOUR, CHORE_BANK, CHORE_CATEGORIES, colourFor, ideasFor, STARTER_HABITS, type BankTask } from "../../shared/bank.ts";
import { LEVELS, type ChoreRewards, type ColourKey, type Frequency, type Level, type PayFrequency, type Weekday } from "../../shared/model.ts";
import { addDays, appDate, LEVEL_WEIGHT, TIMES_PER_WEEK, WEEKS_PER_PERIOD } from "../../shared/rules.ts";
import { api, type StepInput } from "../api.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { Card, Chip, Dot, FIELD, Heading, PrimaryButton, TextButton } from "../components/ui.tsx";

type Screen = "purpose" | "personal" | "household" | "rewards";
interface ThemeDraft { name: string; colour: ColourKey; steps: StepInput[] }

const FREQ_LABEL: Record<Frequency, string> = { daily: "Daily", weekly: "Weekly", fortnightly: "Fortnightly", monthly: "Monthly", adhoc: "Ad hoc" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dollars = (cents: number) => "$" + (cents / 100).toFixed(2).replace(/\.00$/, "");
// The daily-goal bonus starts at $1; it and exact prices can be changed later in Settings
const DEFAULT_BONUS = 100;
// Prices when there's nothing to base them on yet
const START_PRICES: [number, number, number, number] = [150, 300, 450, 750];
const round50 = (c: number) => Math.max(50, Math.round(c / 50) * 50);

/** Prices that earn about the goal each pay period if every picked task is done as often as planned */
function pricesForGoal(chores: Pick<StepInput, "level" | "frequency">[], goalCents: number, payFrequency: PayFrequency): [number, number, number, number] {
  const units = chores.reduce((sum, c) => sum + LEVEL_WEIGHT[c.level] * TIMES_PER_WEEK[c.frequency] * WEEKS_PER_PERIOD[payFrequency], 0);
  if (!units || goalCents <= 0) return START_PRICES;
  return ([0, 1, 2, 3] as Level[]).map((l) => round50((goalCents / units) * LEVEL_WEIGHT[l])) as [number, number, number, number];
}
const toCents = (v: string) => Math.round(parseFloat(v.replace(/[^0-9.]/g, "") || "0") * 100);

export function Onboarding({ name, timeZone, onDone }: { name: string; timeZone: string; onDone: () => void }) {
  const [purpose, setPurpose] = useState<"personal" | "household" | "both" | null>(null);
  const [screen, setScreen] = useState<Screen>("purpose");
  const [personalHabits, setPersonalHabits] = useState<ThemeDraft[]>([]);
  const [householdHabits, setHouseholdHabits] = useState<ThemeDraft[]>([]);
  const [modes, setModes] = useState<{ personal: Mode; household: Mode }>({ personal: { kind: "pick" }, household: { kind: "pick" } });
  const today = appDate(new Date(), timeZone, 3);
  const [payFrequency, setPayFrequency] = useState<PayFrequency>("fortnightly");
  const [nextPayday, setNextPayday] = useState(addDays(today, 14));
  const [rewards, setRewards] = useState<ChoreRewards>("money");
  const [goal, setGoal] = useState("40");
  const [cap, setCap] = useState("60");
  // The cap follows the goal (1.5×) until it's changed by hand
  const [capTouched, setCapTouched] = useState(false);
  // Prices are shown with a little reveal once pay is filled in; changing pay hides them again
  const [revealed, setRevealed] = useState(false);
  const capCents = toCents(cap);
  const goalCents = toCents(goal);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Before a choice, count the steps as if both were picked
  const personal = purpose !== "household";
  const household = purpose !== "personal";
  const flow: Screen[] = ["purpose", ...(personal ? (["personal"] as Screen[]) : []), ...(household ? (["household", "rewards"] as Screen[]) : [])];
  const index = flow.indexOf(screen);
  const last = index === flow.length - 1;

  const chores = useMemo(
    () => householdHabits.flatMap((h) => h.steps.map((s) => ({ ...s, category: h.name, colour: h.colour }))),
    [householdHabits],
  );
  const prices = useMemo(
    () => pricesForGoal(chores, goalCents, payFrequency),
    [chores, payFrequency, goalCents],
  );

  // The builder on the current screen, if there is one
  const side = screen === "personal" || screen === "household" ? screen : null;
  const copy = side === "household" ? HOUSEHOLD_COPY : PERSONAL_COPY;
  const habits = side === "household" ? householdHabits : personalHabits;
  const setHabits = side === "household" ? setHouseholdHabits : setPersonalHabits;
  const mode = side ? modes[side] : null;
  const setMode = (m: Mode) => side && setModes({ ...modes, [side]: m });
  const editing = mode?.kind === "edit" ? habits[mode.i] : null;

  const goScreen = (delta: number) => {
    setError("");
    const next = flow[Math.min(flow.length - 1, Math.max(0, index + delta))];
    setScreen(next);
    window.scrollTo(0, 0);
  };
  const scrollTop = () => window.scrollTo(0, 0);

  // Back steps within the builder first: an empty habit is dropped, a habit with tasks returns to the list
  const back = () => {
    if (side && mode) {
      if (mode.kind === "edit") {
        const h = habits[mode.i];
        if (!h.steps.length) {
          const rest = habits.filter((_, j) => j !== mode.i);
          setHabits(rest);
          setMode(rest.length ? { kind: "list" } : { kind: "pick" });
        } else setMode({ kind: "list" });
        return scrollTop();
      }
      if (mode.kind === "pick" && habits.length) { setMode({ kind: "list" }); return scrollTop(); }
    }
    goScreen(-1);
  };

  async function finish() {
    setSaving(true);
    setError("");
    try {
      await api.completeOnboarding({
        personalOn: personal,
        householdOn: household,
        choreRewards: rewards,
        themes: personal ? personalHabits : [],
        chores: household ? chores : [],
        money: household && rewards === "money" ? { payFrequency, nextPayday, payCapCents: capCents, goalBonusCents: DEFAULT_BONUS, pricesCents: prices } : {},
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  const nextLabel = (s: Screen | undefined) =>
    s === "personal" ? "Next: personal habits" : s === "household" ? "Next: household habits" : s === "rewards" ? "Next: rewards" : "Continue";

  // The main button for each screen and builder step
  let button: { label: string; disabled: boolean; onClick: () => void } | null = null;
  let note = "";
  if (screen === "purpose") button = { label: nextLabel(flow[1]), disabled: purpose === null, onClick: () => goScreen(1) };
  else if (side && mode?.kind === "edit" && editing) {
    const n = editing.steps.length;
    button = { label: `Save ${editing.name}`, disabled: n === 0, onClick: () => { setMode({ kind: "list" }); scrollTop(); } };
    const easy = editing.steps.some((st) => st.level === 0), big = editing.steps.some((st) => st.level >= 2);
    note = n === 0 ? "Add at least one task"
      : side === "personal" && !easy ? "Add something easy for your rough days"
      : side === "personal" && !big ? "Add something bigger for your best days"
      : n < ENOUGH ? `${n} task${n === 1 ? "" : "s"}. ${ENOUGH} or more gives you options on different days`
      : `${n} tasks, from rough days to good ones. Nice`;
  } else if (side && mode?.kind === "list") {
    button = last ? { label: saving ? "Saving…" : "Done", disabled: saving, onClick: finish } : { label: nextLabel(flow[index + 1]), disabled: false, onClick: () => goScreen(1) };
  } else if (screen === "rewards") {
    const payOk = nextPayday > today && goalCents >= 500 && capCents >= goalCents;
    if (rewards === "money" && !revealed) {
      button = { label: "Work out my prices", disabled: !payOk, onClick: () => setRevealed(true) };
      note = !(nextPayday > today) ? "Pick a payday after today" : goalCents < 500 ? "Set a goal of at least $5" : capCents < goalCents ? "Make the cap at least as big as your goal" : "";
    } else {
      button = { label: saving ? "Saving…" : "Fill my first pack", disabled: saving || (rewards === "money" && !payOk), onClick: finish };
      note = "You can change any of this later in Settings.";
    }
  }

  return (
    <main className="mx-auto flex min-h-full max-w-[440px] flex-col gap-[22px] px-5 pb-40 pt-8">
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          {index > 0 ? <TextButton quiet onClick={back}>← Back</TextButton> : <span />}
          <span className="text-xs font-extrabold text-quiet">Step {index + 1} of {flow.length}</span>
        </div>
        <div className="flex gap-1.5" aria-hidden="true">
          {flow.map((s, i) => <span key={s} className="h-[5px] flex-1 rounded-[3px]" style={{ background: i <= index ? (s === "personal" ? SIDE.personal.strong : s === "household" || s === "rewards" ? SIDE.household.strong : "#1E1B2E") : "#ECEAF1" }} />)}
        </div>
      </div>

      {(side || screen === "rewards") && <SideBanner side={side ?? "household"} />}
      {screen === "purpose" && <Purpose name={name} value={purpose} onChange={setPurpose} />}
      {side && mode?.kind === "pick" && (
        <PickHabit key={`${side}-pick`} copy={copy} habits={habits} onPick={(n) => {
          setHabits([...habits, { name: n, colour: habitColour(copy.side, n, habits.map((h) => h.colour)), steps: [] }]);
          setMode({ kind: "edit", i: habits.length });
          scrollTop();
        }} />
      )}
      {side && mode?.kind === "edit" && editing && (
        <EditHabit key={`${side}-${mode.i}`} copy={copy} habit={editing} onChange={(h) => setHabits(habits.map((x, j) => (j === mode.i ? h : x)))} />
      )}
      {side && mode?.kind === "list" && (
        <HabitList copy={copy} habits={habits}
          onEdit={(i) => { setMode({ kind: "edit", i }); scrollTop(); }}
          onAdd={() => { setMode({ kind: "pick" }); scrollTop(); }}
          onRemove={(i) => { const rest = habits.filter((_, j) => j !== i); setHabits(rest); if (!rest.length) setMode({ kind: "pick" }); }} />
      )}
      {screen === "rewards" && (
        <>
          <Rewards value={rewards} onChange={setRewards} />
          {rewards === "money" && (
            <Payday {...{ payFrequency, nextPayday, goal, cap, prices, today, revealed, chores }}
              setGoal={(g) => { setGoal(g); if (!capTouched) setCap(String(Math.round(toCents(g) * 1.5 / 100))); setRevealed(false); }}
              setPayFrequency={(f) => { setPayFrequency(f); setRevealed(false); }}
              setNextPayday={(d) => { setNextPayday(d); setRevealed(false); }}
              setCap={(c) => { setCap(c); setCapTouched(true); setRevealed(false); }} />
          )}
        </>
      )}

      {button && (
        <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-white from-70% to-transparent pt-8" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
          <div className="mx-auto flex max-w-[440px] flex-col gap-2 px-5">
            {error && <p role="alert" className="m-0 text-center text-sm font-bold text-[#B4235A]">{error}</p>}
            <PrimaryButton disabled={button.disabled} onClick={button.onClick}>{button.label}</PrimaryButton>
            <span className="min-h-4 text-center text-xs font-semibold text-quiet">{note}</span>
          </div>
        </div>
      )}
    </main>
  );
}

/** Colours that tell personal and household apart all through setup */
const SIDE = {
  personal: { tint: "#E7E2FF", strong: "#7B68D9", title: "Personal habits", sub: "Earns points", pill: [1, "laundry"] as [Level, ColourKey] },
  household: { tint: "#FFE4D2", strong: "#E98A57", title: "Household habits", sub: "Your jobs at home", pill: [2, "cooking"] as [Level, ColourKey] },
};

function SideBanner({ side }: { side: "personal" | "household" }) {
  const c = SIDE[side];
  return (
    <div className="-mt-1 flex items-center gap-3 rounded-[20px] px-4 py-3" style={{ background: c.tint }}>
      <Pill level={c.pill[0]} colour={c.pill[1]} width={44} />
      <span className="flex flex-col whitespace-nowrap">
        <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={{ color: c.strong }}>Setting up</span>
        <span className="text-[15px] font-extrabold">{c.title}</span>
      </span>
      <span className="ml-auto whitespace-nowrap text-right text-xs font-bold text-ink/60">{c.sub}</span>
    </div>
  );
}

// ---------- 1. What do you want to track?

function Purpose({ name, value, onChange }: { name: string; value: string | null; onChange: (v: "personal" | "household" | "both") => void }) {
  const options: { key: "personal" | "household" | "both"; title: string; sub: string; pills: [Level, ColourKey][] }[] = [
    { key: "personal", title: "Personal habits", sub: "Things you want to get better at, like fitness or reading. Earns points.", pills: [[1, "fitness"]] },
    { key: "household", title: "Household habits", sub: "Your jobs around the house, like dishes or the lawns. Earns pocket money or points.", pills: [[2, "cleaning"]] },
    { key: "both", title: "Both", sub: "One pack with both mixed together.", pills: [[0, "creative"], [1, "garden"]] },
  ];
  const how: [string, string, Level, ColourKey][] = [
    ["Pick a habit", "Like “Get fitter” or “Keep the kitchen tidy”", 3, "fitness"],
    ["Add small tasks to it", "Like “10 push-ups” or “Wipe the benches”", 0, "cleaning"],
    ["Pop them each day", "Every task is a pill in your daily pack", 1, "creative"],
  ];
  return (
    <>
      <Heading title={`Kia ora ${name}`} sub="Yoku turns the things you want to do into a pack of pills you pop through the day." />
      <ol className="m-0 flex list-none flex-col gap-2.5 rounded-[22px] bg-card p-4" aria-label="How Yoku works">
        {how.map(([t, s, l, c], i) => (
          <li key={t} className="flex items-center gap-3">
            <span className="flex w-12 flex-none justify-center"><Pill level={l} colour={c} width={l === 3 ? 34 : 44} /></span>
            <span className="flex flex-col">
              <span className="text-[14px] font-extrabold">{i + 1}. {t}</span>
              <span className="text-xs font-semibold text-quiet">{s}</span>
            </span>
          </li>
        ))}
      </ol>
      <h2 className="m-0 -mb-2 text-xl font-extrabold">What do you want to track?</h2>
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
      <span className="-mt-2 text-xs font-semibold text-quiet">You can turn the other on any time in Settings.</span>
    </>
  );
}

// ---------- Shared pickers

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

// ---------- 2 and 3. The habit builder, used for personal and household habits

type Mode = { kind: "pick" } | { kind: "edit"; i: number } | { kind: "list" };

interface SideCopy {
  side: "personal" | "household";
  pickTitle: string;
  pickSub: string;
  pickExample: string;
  starters: readonly string[];
  tasksTitle: string;
  tasksSub: (habit: string) => string;
  taskExample: string;
  listTitle: string;
  listSub: string;
  another: string;
  defaultFrequency: Frequency;
}

const PERSONAL_COPY: SideCopy = {
  side: "personal",
  pickTitle: "What personal habit do you want to build?",
  pickSub: "Something you'd genuinely like to be doing more of. Start with one; you can add more after. Then you'll fill it with tasks you can do during the day to help form it.",
  pickExample: "e.g. Sleep better",
  starters: STARTER_HABITS.map((h) => h.name),
  tasksTitle: "Add some tasks",
  tasksSub: (h) => `What could you do to build “${h}”? Pick a range of tasks, some easy enough for your worst days, others hard enough for your best.`,
  taskExample: "e.g. 10 push-ups",
  listTitle: "Your personal habits",
  listSub: "Add another habit, or move on. You can add more any time in the Library.",
  another: "Add another habit",
  defaultFrequency: "daily",
};

const HOUSEHOLD_COPY: SideCopy = {
  side: "household",
  pickTitle: "What do you look after around the house?",
  pickSub: "Pick an area, like the kitchen or the garden. Next you'll add the jobs you do in it. These are your own jobs, not the whole household's.",
  pickExample: "e.g. Car",
  starters: CHORE_CATEGORIES,
  tasksTitle: "Add the jobs you do",
  tasksSub: (h) => `Which jobs do you do for “${h}”? Each one becomes a pill you can pop when it's done.`,
  taskExample: "e.g. Wipe the benches",
  listTitle: "Your household habits",
  listSub: "Add another area, or move on. You can add more any time in the Library.",
  another: "Add another area",
  defaultFrequency: "weekly",
};

const ENOUGH = 3;
const DAY_KIND = ["Rough day", "Normal day", "Good day", "Best day"];
const tidy = (raw: string, max: number) => raw.trim().replace(/\s+/g, " ").slice(0, max);

function ideasForSide(side: "personal" | "household", habit: string): BankTask[] {
  if (side === "personal") return ideasFor(habit);
  return CHORE_BANK.filter((b) => b.category.toLowerCase() === habit.toLowerCase());
}

function habitColour(side: "personal" | "household", name: string, used: ColourKey[]): ColourKey {
  if (side === "household") {
    const cat = CHORE_CATEGORIES.find((c) => c.toLowerCase() === name.toLowerCase());
    if (cat) return CATEGORY_COLOUR[cat];
  }
  return colourFor(name, used);
}

/** Name a habit: type one or tap a starter, then go straight to its tasks */
function PickHabit({ copy, habits, onPick }: { copy: SideCopy; habits: ThemeDraft[]; onPick: (name: string) => void }) {
  const [text, setText] = useState("");
  const taken = (n: string) => habits.some((h) => h.name.toLowerCase() === n.toLowerCase());
  const pick = (raw: string) => {
    const name = tidy(raw, 40);
    if (!name || taken(name)) return;
    onPick(name.charAt(0).toUpperCase() + name.slice(1));
  };
  return (
    <>
      <Heading title={habits.length ? (copy.side === "personal" ? "Add another habit" : "Add another area") : copy.pickTitle} sub={copy.pickSub} />
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); pick(text); }}>
        <input autoFocus className={`${FIELD} min-w-0 flex-1`} value={text} onChange={(e) => setText(e.target.value)} placeholder={copy.pickExample}
          aria-label={copy.side === "personal" ? "A habit to build" : "An area of the house"} maxLength={40} />
        <button type="submit" disabled={!text.trim() || taken(tidy(text, 40))} className="rounded-2xl border-0 bg-ink px-4 text-sm font-extrabold text-white disabled:opacity-30">Next</button>
      </form>
      <Card>
        <span className="text-[13px] font-extrabold text-quiet">{copy.side === "personal" ? "Or one of these, if it rings true" : "Or start with one of these"}</span>
        <div className="flex flex-wrap gap-2">
          {copy.starters.filter((s) => !taken(s)).map((s) => (
            <Chip key={s} colour={habitColour(copy.side, s, [])} onClick={() => pick(s)}>{s}</Chip>
          ))}
        </div>
      </Card>
    </>
  );
}

/** Add one task: a plain text box that grows difficulty, frequency and Add buttons once you start */
function TaskComposer({ copy, habit, taken, onAdd }: { copy: SideCopy; habit: ThemeDraft; taken: (n: string) => boolean; onAdd: (s: StepInput) => void }) {
  const [text, setText] = useState("");
  const [active, setActive] = useState(false);
  const [level, setLevel] = useState<Level>(0);
  const [frequency, setFrequency] = useState<Frequency>(copy.defaultFrequency);
  const [day, setDay] = useState<Weekday | null>(null);
  const name = tidy(text, 80);
  const reset = () => { setText(""); setActive(false); setLevel(0); setFrequency(copy.defaultFrequency); setDay(null); };
  const submit = () => {
    if (!name || taken(name)) return;
    onAdd({ name: name.charAt(0).toUpperCase() + name.slice(1), level, frequency, preferredDay: frequency === "daily" || frequency === "adhoc" ? null : day });
    reset();
  };
  const open = active || !!text;
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }}
      className={`flex flex-col gap-3 rounded-[20px] border-[1.5px] bg-white transition-[padding,border-color] duration-200 ${open ? "border-ink p-3.5" : "border-line p-0"}`}>
      <input value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setActive(true)} placeholder={`Add a task, ${copy.taskExample}`}
        aria-label={`A small task for ${habit.name}`} maxLength={80}
        className={`border-0 bg-transparent text-[15px] font-extrabold text-ink outline-none placeholder:font-semibold placeholder:text-[#A19DB0] ${open ? "p-0" : "px-4 py-3.5"}`} />
      {open && (
        <div className="flex flex-col gap-3 [animation:fade-in_.2s_ease]">
          <span className="text-[13px] font-extrabold">How hard is it?{copy.side === "household" ? " Harder jobs earn more." : " Easy for rough days, harder for your best."}</span>
          <LevelPicker value={level} onChange={setLevel} colour={habit.colour} />
          <span className="text-[13px] font-extrabold">How often?</span>
          <FrequencyPicker value={frequency} onChange={(f) => setFrequency(f)} day={day} onDay={setDay} />
          <div className="flex items-center justify-between">
            <TextButton quiet onClick={reset}>Cancel</TextButton>
            <button type="submit" disabled={!name || taken(name)} className="rounded-full border-0 bg-ink px-5 py-2.5 text-[13px] font-extrabold text-white disabled:opacity-30">
              {taken(name) ? "Already added" : "Add task"}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

/** Fill one habit with small tasks */
function EditHabit({ copy, habit, onChange }: { copy: SideCopy; habit: ThemeDraft; onChange: (h: ThemeDraft) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const ideas = ideasForSide(copy.side, habit.name).slice(0, 6).sort((a, b) => a.level - b.level);
  const has = (n: string) => habit.steps.some((s) => s.name.toLowerCase() === n.toLowerCase());
  const set = (i: number, patch: Partial<StepInput>) => onChange({ ...habit, steps: habit.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const remove = (i: number) => { onChange({ ...habit, steps: habit.steps.filter((_, j) => j !== i) }); setOpen(null); };
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="inline-flex items-center gap-2 self-start rounded-full px-3 py-1 text-xs font-extrabold" style={{ background: COLOUR[habit.colour][0] }}>
          <Dot colour={habit.colour} />{habit.name}
        </span>
        <Heading title={copy.tasksTitle} sub={copy.tasksSub(habit.name)} />
      </div>

      {habit.steps.length > 0 && (
        <section className="flex flex-col gap-2" aria-label={`Tasks for ${habit.name}`}>
          {habit.steps.map((s, i) => (
            <div key={s.name} className={`flex flex-col gap-3 rounded-2xl bg-card p-3 [animation:fade-in_.25s_ease] ${open === i ? "ring-[1.5px] ring-ink" : ""}`}>
              <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}
                className="flex items-center gap-2.5 border-0 bg-transparent p-0 text-left text-ink">
                <Pill level={s.level} colour={habit.colour} width={52} />
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-extrabold">{s.name}</span>
                  <span className="text-xs font-semibold text-quiet">{LEVELS[s.level]} · {FREQ_LABEL[s.frequency]}{s.preferredDay !== null ? ` · ${DAYS[s.preferredDay]}` : ""}</span>
                </span>
                <span className="text-xs font-extrabold text-quiet">{open === i ? "Close" : "Edit"}</span>
              </button>
              {open === i && (
                <div className="flex flex-col gap-2.5">
                  <span className="text-[13px] font-extrabold">How hard is it?{copy.side === "household" ? " Harder jobs earn more." : " Easy for rough days, harder for your best."}</span>
                  <LevelPicker value={s.level} onChange={(l) => set(i, { level: l })} colour={habit.colour} />
                  <span className="text-[13px] font-extrabold">How often?</span>
                  <FrequencyPicker value={s.frequency} day={s.preferredDay}
                    onChange={(f) => set(i, { frequency: f, preferredDay: f === "daily" || f === "adhoc" ? null : s.preferredDay })}
                    onDay={(d) => set(i, { preferredDay: d })} />
                  <div className="flex items-center justify-between">
                    <TextButton quiet onClick={() => remove(i)}>Remove</TextButton>
                    <button type="button" onClick={() => setOpen(null)} className="rounded-full border-0 bg-ink px-4 py-2 text-[13px] font-extrabold text-white">Done</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      <TaskComposer copy={copy} habit={habit} taken={has} onAdd={(st) => { onChange({ ...habit, steps: [...habit.steps, st] }); setOpen(null); }} />

      {ideas.length > 0 && (
        <aside className="flex flex-col gap-2 rounded-[20px] border-[1.5px] border-dashed border-line px-4 py-3.5">
          <span className="text-[13px] font-extrabold">Need some inspiration?</span>
          <span className="text-xs font-semibold leading-relaxed text-quiet">Things like these, from a rough day to a great one. Think about what would actually fit your life, and make it your own.</span>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {ideas.map((b) => (
              <li key={b.name} className="flex items-center gap-2 text-[13px] font-semibold text-quiet">
                <Pill level={b.level} colour={habit.colour} width={26} />
                <span className="italic">“{b.name}”</span>
                {copy.side === "personal" && <span className="ml-auto whitespace-nowrap text-[11px] font-bold not-italic text-quiet/80">{DAY_KIND[b.level]}</span>}
              </li>
            ))}
          </ul>
        </aside>
      )}
    </>
  );
}

/** Every habit made so far, with a way to add another */
function HabitList({ copy, habits, onEdit, onAdd, onRemove }: { copy: SideCopy; habits: ThemeDraft[]; onEdit: (i: number) => void; onAdd: () => void; onRemove: (i: number) => void }) {
  return (
    <>
      <Heading title={copy.listTitle} sub={copy.listSub} />
      <div className="flex flex-col gap-3">
        {habits.map((h, i) => (
          <Card key={h.name}>
            <div className="flex items-center gap-2.5">
              <Dot colour={h.colour} />
              <h2 className="m-0 flex-1 text-[17px] font-extrabold">{h.name}</h2>
              <TextButton quiet onClick={() => onRemove(i)}>Remove</TextButton>
              <TextButton onClick={() => onEdit(i)}>Edit</TextButton>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-2">
              {h.steps.map((s) => (
                <span key={s.name} className="inline-flex items-center gap-1.5 text-[13px] font-bold">
                  <Pill level={s.level} colour={h.colour} width={30} />{s.name}
                </span>
              ))}
            </div>
          </Card>
        ))}
        <button type="button" onClick={onAdd}
          className="rounded-[22px] border-2 border-dashed border-[#D0CCDB] bg-transparent px-4 py-4 text-[15px] font-extrabold text-ink">
          + {copy.another}
        </button>
      </div>
    </>
  );
}


// ---------- 4. How household habits are rewarded

function Rewards({ value, onChange }: { value: ChoreRewards; onChange: (v: ChoreRewards) => void }) {
  const options: { key: ChoreRewards; title: string; sub: string }[] = [
    { key: "money", title: "Pocket money", sub: "Each household task earns a little money, based on how hard it is. You pay yourself on payday." },
    { key: "points", title: "Points", sub: "Household tasks earn points, just like personal habits. No money involved." },
  ];
  return (
    <>
      <Heading title="How should household habits be rewarded?" sub="Paying yourself is a great motivator, but it isn't for everyone. You can switch any time." />
      <div className="flex flex-col gap-3" role="radiogroup" aria-label="Household habits earn">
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

// ---------- Pocket money: pay details, then what each difficulty is worth

type ChoreItem = StepInput & { category: string; colour: ColourKey };

function Payday(p: {
  payFrequency: PayFrequency; setPayFrequency: (f: PayFrequency) => void; nextPayday: string; setNextPayday: (d: string) => void;
  goal: string; setGoal: (g: string) => void; cap: string; setCap: (c: string) => void; prices: number[]; today: string; revealed: boolean; chores: ChoreItem[];
}) {
  const period = p.payFrequency === "monthly" ? "month" : p.payFrequency === "weekly" ? "week" : "fortnight";
  const row = "flex items-center justify-between gap-3 border-b border-line py-3.5";
  return (
    <>
      <p className="m-0 -mb-1 text-sm font-medium leading-relaxed text-quiet">
        Pop a household task and its price goes into your Bank. Harder tasks earn more. Tell us about your pay and we'll work out what each one is worth.
      </p>
      <div className="flex flex-col rounded-[22px] bg-card px-[18px] py-1">
        <label className={row}>
          <span className="text-[15px] font-extrabold">When's your next payday?</span>
          <input type="date" min={addDays(p.today, 1)} value={p.nextPayday} onChange={(e) => p.setNextPayday(e.target.value)}
            className="rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-sm font-extrabold text-ink" />
        </label>
        <div className="flex flex-col gap-2.5 border-b border-line py-3.5">
          <span className="text-[15px] font-extrabold">How often are you paid?</span>
          <div className="flex flex-wrap gap-2">
            {(["weekly", "fortnightly", "monthly"] as PayFrequency[]).map((f) => (
              <Chip key={f} on={p.payFrequency === f} onClick={() => p.setPayFrequency(f)}>{f[0].toUpperCase() + f.slice(1)}</Chip>
            ))}
          </div>
        </div>
        <label className={row}>
          <span className="flex flex-col gap-0.5"><span className="text-[15px] font-extrabold">What would you like to earn?</span>
            <span className="text-xs font-medium text-quiet">Your goal each {period}. Prices are set so you'd reach it</span></span>
          <span className="flex items-center gap-1 text-[15px] font-extrabold">$
            <input inputMode="decimal" value={p.goal} onChange={(e) => p.setGoal(e.target.value)} aria-label="Goal in dollars"
              className="w-24 rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-right text-[15px] font-extrabold text-ink" />
          </span>
        </label>
        <label className="flex items-center justify-between gap-3 py-3.5">
          <span className="flex flex-col gap-0.5"><span className="text-[15px] font-extrabold">Payout cap</span>
            <span className="text-xs font-medium text-quiet">The most you'll ever pay yourself each {period}, for big weeks</span></span>
          <span className="flex items-center gap-1 text-[15px] font-extrabold">$
            <input inputMode="decimal" value={p.cap} onChange={(e) => p.setCap(e.target.value)} aria-label="Payout cap in dollars"
              className="w-24 rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-right text-[15px] font-extrabold text-ink" />
          </span>
        </label>
      </div>
      {p.revealed && <PriceReveal prices={p.prices} chores={p.chores} payFrequency={p.payFrequency} cap={toCents(p.cap)} period={period} />}
    </>
  );
}

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A dollar amount that counts up from $0 after a delay */
function CountUp({ cents, delay }: { cents: number; delay: number }) {
  const [shown, setShown] = useState(reduceMotion() ? cents : 0);
  useEffect(() => {
    if (reduceMotion()) return setShown(cents);
    let raf = 0;
    const start = performance.now() + delay, dur = 650;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / dur));
      setShown(Math.round((cents * (1 - Math.pow(1 - k, 3))) / 10) * 10);
      if (k < 1) raf = requestAnimationFrame(tick);
      else setShown(cents);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cents, delay]);
  return <>{dollars(shown)}</>;
}

/** The big reveal: each difficulty's pill drops in and its price counts up */
function PriceReveal({ prices, chores, payFrequency, cap, period }: { prices: number[]; chores: ChoreItem[]; payFrequency: PayFrequency; cap: number; period: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "center" }); }, []);
  const weeks = WEEKS_PER_PERIOD[payFrequency];
  const likely = Math.round(chores.reduce((sum, c) => sum + prices[c.level] * TIMES_PER_WEEK[c.frequency] * weeks, 0) / 50) * 50;
  return (
    <div ref={ref} className="price-reveal flex flex-col gap-3.5 rounded-[22px] p-[18px]" style={{ background: SIDE.household.tint }} aria-live="polite">
      <h2 className="m-0 text-lg font-extrabold">Here's what each task is worth</h2>
      <div className="grid grid-cols-4 gap-2">
        {LEVELS.map((n, i) => (
          <div key={n} className="price-tile flex flex-col items-center gap-1 rounded-2xl bg-white px-1 pb-3 pt-4" style={{ animationDelay: `${150 + i * 160}ms` }}>
            <span className="price-pill" style={{ animationDelay: `${150 + i * 160}ms` }}><Pill level={i as Level} colour="cooking" width={56} /></span>
            <span className="text-xs font-extrabold">{n}</span>
            <span className="text-[19px] font-extrabold tracking-tight"><CountUp cents={prices[i]} delay={350 + i * 160} /></span>
          </div>
        ))}
      </div>
      <span className="price-note text-[13px] font-semibold leading-relaxed text-ink/70">
        Do what you've picked and you'll earn about <b className="text-ink">{dollars(Math.min(likely, cap))}</b> a {period}. Extra tasks and big weeks
        top out at your {dollars(cap)} cap. You can fine-tune any price in Settings.
      </span>
    </div>
  );
}
