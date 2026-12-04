import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CATEGORY_COLOUR, CHORE_BANK, CHORE_CATEGORIES, colourFor, ideasFor, STARTER_HABITS, type BankTask } from "../../shared/bank.ts";
import { LEVELS, type ChoreRewards, type ColourKey, type Frequency, type Level, type PayFrequency, type Weekday } from "../../shared/model.ts";
import { addDays, appDate, likelyEarnings, pricesForGoal } from "../../shared/rules.ts";
import { PriceReveal } from "../components/PriceReveal.tsx";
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
const toCents = (v: string) => Math.round(parseFloat(v.replace(/[^0-9.]/g, "") || "0") * 100);

/** The habit open in the pop-up: a new one (i is null) or one already saved */
interface OpenHabit { side: "personal" | "household"; i: number | null; habit: ThemeDraft }

/** Setup so far, kept on this device so leaving the site part-way through loses nothing */
interface Draft {
  purpose: "personal" | "household" | "both" | null; screen: Screen; personalHabits: ThemeDraft[]; householdHabits: ThemeDraft[];
  open: OpenHabit | null; payFrequency: PayFrequency; nextPayday: string; rewards: ChoreRewards; goal: string; cap: string; capTouched: boolean;
}
const draftKey = (uid: string) => `yoku:setup:${uid}`;
function readDraft(uid: string): Partial<Draft> {
  try { return JSON.parse(localStorage.getItem(draftKey(uid)) || "{}") as Partial<Draft>; } catch { return {}; }
}
const writeDraft = (uid: string, d: Draft | null) => {
  try { if (d) localStorage.setItem(draftKey(uid), JSON.stringify(d)); else localStorage.removeItem(draftKey(uid)); } catch { /* storage unavailable */ }
};

/** Each part of setup has its own page colour, so moving on is obvious before reading a word */
const PAGE: Record<Screen, { bg: string; strong: string }> = {
  purpose: { bg: "#FFFFFF", strong: "#1E1B2E" },
  personal: { bg: "#EEEAFF", strong: "#7B68D9" },
  household: { bg: "#FFEADC", strong: "#E98A57" },
  rewards: { bg: "#FFF3D6", strong: "#E0A126" },
};

const validHabit = (h: ThemeDraft) => !!h.name.trim() && h.steps.length > 0;

export function Onboarding({ userId, name, timeZone, onDone }: { userId: string; name: string; timeZone: string; onDone: () => void }) {
  const today = appDate(new Date(), timeZone, 3);
  const [draft] = useState(() => readDraft(userId));
  const [purpose, setPurpose] = useState<"personal" | "household" | "both" | null>(draft.purpose ?? null);
  const [screen, setScreen] = useState<Screen>(draft.screen ?? "purpose");
  const [personalHabits, setPersonalHabits] = useState<ThemeDraft[]>(draft.personalHabits ?? []);
  const [householdHabits, setHouseholdHabits] = useState<ThemeDraft[]>(draft.householdHabits ?? []);
  const [open, setOpen] = useState<OpenHabit | null>(draft.open ?? null);
  // The sheet plays a short shrink before it goes, and the habit it saved pops into the list
  const [closing, setClosing] = useState(false);
  const [popped, setPopped] = useState<string | null>(null);
  // Which way the last move went, for the slide between steps
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [payFrequency, setPayFrequency] = useState<PayFrequency>(draft.payFrequency ?? "fortnightly");
  const [nextPayday, setNextPayday] = useState(draft.nextPayday && draft.nextPayday > today ? draft.nextPayday : addDays(today, 14));
  const [rewards, setRewards] = useState<ChoreRewards>(draft.rewards ?? "money");
  const [goal, setGoal] = useState(draft.goal ?? "40");
  const [cap, setCap] = useState(draft.cap ?? "60");
  // The cap follows the goal (1.5×) until it's changed by hand
  const [capTouched, setCapTouched] = useState(draft.capTouched ?? false);
  useEffect(() => {
    writeDraft(userId, { purpose, screen, personalHabits, householdHabits, open, payFrequency, nextPayday, rewards, goal, cap, capTouched });
  }, [userId, purpose, screen, personalHabits, householdHabits, open, payFrequency, nextPayday, rewards, goal, cap, capTouched]);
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
  const prices = useMemo(() => pricesForGoal(chores, goalCents, payFrequency), [chores, payFrequency, goalCents]);

  const side = screen === "personal" || screen === "household" ? screen : null;
  const copy = side === "household" ? HOUSEHOLD_COPY : PERSONAL_COPY;
  const habitsOf = (sd: "personal" | "household") => (sd === "household" ? householdHabits : personalHabits);
  const setHabitsOf = (sd: "personal" | "household") => (sd === "household" ? setHouseholdHabits : setPersonalHabits);

  const goScreen = (delta: number) => {
    setError("");
    setDir(delta < 0 ? "back" : "fwd");
    setScreen(flow[Math.min(flow.length - 1, Math.max(0, index + delta))]);
    window.scrollTo(0, 0);
  };

  const openHabit = (sd: "personal" | "household", i: number | null, startName = "") => {
    const list = habitsOf(sd);
    const habit = i === null
      ? { name: startName, colour: habitColour(sd, startName, list.map((h) => h.colour)), steps: [] }
      : list[i];
    setOpen({ side: sd, i, habit });
  };
  // Close the pop-up: keep the habit if asked and it's complete, after a short shrink
  const closeHabit = (keep: boolean) => {
    if (!open || closing) return;
    const o = open;
    const save = keep && validHabit(o.habit);
    setClosing(true);
    window.setTimeout(() => {
      if (save) {
        const list = habitsOf(o.side);
        const h = { ...o.habit, name: tidy(o.habit.name, 40) };
        setHabitsOf(o.side)(o.i === null ? [...list, h] : list.map((x, j) => (j === o.i ? h : x)));
        setPopped(h.name);
        window.setTimeout(() => setPopped(null), 700);
      }
      setOpen(null);
      setClosing(false);
    }, 220);
  };
  const removeHabit = () => {
    if (!open || open.i === null) return closeHabit(false);
    const o = open;
    setHabitsOf(o.side)(habitsOf(o.side).filter((_, j) => j !== o.i));
    setOpen(null);
  };

  // Back closes the pop-up first (keeping a finished habit), then steps back a page
  const back = () => {
    if (open) return closeHabit(true);
    goScreen(-1);
  };

  // The phone's back button (or gesture) steps back through setup instead of leaving the site
  const backRef = useRef<() => boolean>(() => false);
  backRef.current = () => {
    if (index <= 0 && !open) return false;
    back();
    return true;
  };
  useEffect(() => {
    history.pushState({ yokuSetup: true }, "");
    const onPop = () => {
      if (backRef.current()) history.pushState({ yokuSetup: true }, "");
      else history.back();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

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
        money: household && rewards === "money" ? { payFrequency, nextPayday, payCapCents: capCents, earnGoalCents: goalCents, goalBonusCents: DEFAULT_BONUS, pricesCents: prices } : {},
      });
      writeDraft(userId, null);
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  const nextLabel = (s: Screen | undefined) =>
    s === "personal" ? "Next: personal habits" : s === "household" ? "Next: household habits" : s === "rewards" ? "Next: rewards" : "Continue";

  // The main button for each step
  let button: { label: string; disabled: boolean; onClick: () => void } | null = null;
  let note = "";
  if (screen === "purpose") button = { label: nextLabel(flow[1]), disabled: purpose === null, onClick: () => goScreen(1) };
  else if (side) {
    const n = habitsOf(side).length;
    button = last ? { label: saving ? "Saving…" : "Done", disabled: saving || !n, onClick: finish } : { label: nextLabel(flow[index + 1]), disabled: !n, onClick: () => goScreen(1) };
    note = n ? "" : `Add at least one ${side === "personal" ? "habit" : "area"} to carry on`;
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

  const page = PAGE[screen];
  return (
    <div className={`min-h-full transition-colors duration-300 ${screen === "purpose" ? "" : "ob-tinted"}`} style={{ background: page.bg }}>
      <main className="mx-auto flex min-h-full max-w-[440px] flex-col gap-[22px] px-5 pb-40 pt-8">
        <div className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            {index > 0 ? <TextButton quiet onClick={back}>← Back</TextButton> : <span />}
            <span className="text-xs font-extrabold text-quiet">Step {index + 1} of {flow.length}</span>
          </div>
          <div className="flex gap-1.5" aria-hidden="true">
            {flow.map((st, i) => <span key={st} className="h-[5px] flex-1 rounded-[3px] transition-colors duration-300" style={{ background: i <= index ? PAGE[st].strong : "rgba(30,27,46,.1)" }} />)}
          </div>
        </div>

        <div key={screen} className={`flex flex-col gap-[22px] ${dir === "fwd" ? "ob-slide-fwd" : "ob-slide-back"}`}>
          {screen === "purpose" && <Purpose name={name} value={purpose} onChange={setPurpose} />}
          {side && (
            <HabitHome copy={copy} habits={habitsOf(side)} popped={popped} strong={page.strong}
              onOpen={(i) => openHabit(side, i)} onStart={(n) => openHabit(side, null, n)} />
          )}
          {screen === "rewards" && (
            <>
              <Eyebrow colour={page.strong}>Household habits · Rewards</Eyebrow>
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
        </div>

        {button && !open && (
          <div className="fixed inset-x-0 bottom-0 z-20 pt-8" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: `linear-gradient(to top, ${page.bg} 70%, transparent)` }}>
            <div className="mx-auto flex max-w-[440px] flex-col gap-2 px-5">
              {error && <p role="alert" className="m-0 text-center text-sm font-bold text-[#B4235A]">{error}</p>}
              <PrimaryButton disabled={button.disabled} onClick={button.onClick}>{button.label}</PrimaryButton>
              <span className="min-h-4 text-center text-xs font-semibold text-quiet">{note}</span>
            </div>
          </div>
        )}
      </main>

      {open && (
        <HabitSheet key={`${open.side}-${open.i ?? "new"}`} copy={open.side === "household" ? HOUSEHOLD_COPY : PERSONAL_COPY} open={open} closing={closing}
          others={habitsOf(open.side).filter((_, j) => j !== open.i)}
          onChange={(habit) => setOpen({ ...open, habit })}
          onSave={() => closeHabit(true)} onCancel={() => closeHabit(false)} onRemove={removeHabit} />
      )}
    </div>
  );
}

function Eyebrow({ colour, children }: { colour: string; children: ReactNode }) {
  return <span className="-mb-3 text-xs font-extrabold uppercase tracking-[0.08em]" style={{ color: colour }}>{children}</span>;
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
            className="rounded-xl border-[1.5px] border-line bg-white px-2 py-1.5 text-base font-extrabold text-ink">
            <option value="">Any day</option>
            {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

// ---------- 2 and 3. The habit builder, used for personal and household habits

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
    // Areas of the house get household colours, the next one not already used
    const home: ColourKey[] = ["cooking", "garden", "cleaning", "laundry", "pets", "organising"];
    return home.find((c) => !used.includes(c)) ?? home[used.length % home.length];
  }
  return colourFor(name, used);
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
    <form style={{ scrollMarginTop: 12 }} onSubmit={(e) => { e.preventDefault(); submit(); }}
      className={`flex flex-col gap-3 rounded-[20px] border-[1.5px] bg-white transition-[padding,border-color] duration-200 ${open ? "border-ink p-3.5" : "border-line p-0"}`}>
      <input value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setActive(true)} placeholder={`Add a task, ${copy.taskExample}`}
        aria-label={`A small task for ${habit.name}`} maxLength={80} autoComplete="off" autoCorrect="on" spellCheck autoCapitalize="sentences"
        className={`border-0 bg-transparent text-base font-extrabold text-ink outline-none placeholder:font-semibold placeholder:text-[#A19DB0] ${open ? "p-0" : "px-4 py-3.5"}`} />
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

/** The one page for each side: every habit as a card, and a way to add another */
function HabitHome({ copy, habits, popped, strong, onOpen, onStart }: {
  copy: SideCopy; habits: ThemeDraft[]; popped: string | null; strong: string; onOpen: (i: number | null) => void; onStart: (name: string) => void;
}) {
  const taken = (n: string) => habits.some((h) => h.name.toLowerCase() === n.toLowerCase());
  return (
    <>
      <Eyebrow colour={strong}>{copy.side === "personal" ? "Personal habits · Earns points" : "Household habits · Your jobs at home"}</Eyebrow>
      <Heading title={habits.length ? copy.listTitle : copy.pickTitle} sub={habits.length ? copy.listSub : copy.pickSub} />
      <div className="flex flex-col gap-3">
        {habits.map((h, i) => (
          <button key={h.name} type="button" onClick={() => onOpen(i)}
            className={`flex flex-col gap-2.5 rounded-[22px] border-0 bg-white p-4 text-left text-ink ${popped === h.name ? "added-pop" : ""}`}>
            <span className="flex items-center gap-2.5">
              <span className="h-4 w-4 flex-none rounded-full" style={{ background: COLOUR[h.colour][1] }} />
              <span className="flex-1 text-[17px] font-extrabold">{h.name}</span>
              <span className="text-xs font-extrabold text-quiet">Edit</span>
            </span>
            <span className="flex flex-wrap gap-x-3 gap-y-2">
              {h.steps.map((st) => (
                <span key={st.name} className="inline-flex items-center gap-1.5 text-[13px] font-bold">
                  <Pill level={st.level} colour={h.colour} width={30} />{st.name}
                </span>
              ))}
            </span>
          </button>
        ))}
        <button type="button" onClick={() => onOpen(null)}
          className="flex items-center justify-center gap-2 rounded-[22px] border-2 border-dashed bg-white/50 px-4 py-5 text-[15px] font-extrabold text-ink"
          style={{ borderColor: strong }}>
          <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full text-lg text-white" style={{ background: strong }}>+</span>
          {habits.length ? copy.another : copy.side === "personal" ? "Add your first habit" : "Add your first area"}
        </button>
      </div>
      {!habits.length && (
        <div className="flex flex-col gap-2.5">
          <span className="text-[13px] font-extrabold text-quiet">{copy.side === "personal" ? "Or start with one of these, if it rings true" : "Or start with one of these"}</span>
          <div className="flex flex-wrap gap-2">
            {copy.starters.filter((st) => !taken(st)).map((st) => <Chip key={st} onClick={() => onStart(st)}>{st}</Chip>)}
          </div>
        </div>
      )}
    </>
  );
}

/** The part of the screen the on-screen keyboard leaves free. iPhones don't shrink the page for the keyboard, so the pop-up sizes itself to this */
function useVisibleArea() {
  const read = () => {
    const v = window.visualViewport;
    return v ? { top: v.offsetTop, height: v.height } : { top: 0, height: window.innerHeight };
  };
  const [area, setArea] = useState(read);
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const update = () => setArea(read());
    v.addEventListener("resize", update);
    v.addEventListener("scroll", update);
    return () => { v.removeEventListener("resize", update); v.removeEventListener("scroll", update); };
  }, []);
  return area;
}

/** Stop the page behind a pop-up from scrolling while it's open */
function useLockedPage() {
  useEffect(() => {
    const html = document.documentElement, body = document.body;
    const before = [html.style.overflow, body.style.overflow];
    html.style.overflow = "hidden"; body.style.overflow = "hidden";
    return () => { html.style.overflow = before[0]; body.style.overflow = before[1]; };
  }, []);
}

/** The pop-up for one habit: name it, then add and tune its tasks. Saving shrinks it back into the list */
function HabitSheet({ copy, open, closing, others, onChange, onSave, onCancel, onRemove }: {
  copy: SideCopy; open: OpenHabit; closing: boolean; others: ThemeDraft[];
  onChange: (h: ThemeDraft) => void; onSave: () => void; onCancel: () => void; onRemove: () => void;
}) {
  const habit = open.habit;
  const area = useVisibleArea();
  useLockedPage();
  // The keyboard is up when the visible area is well short of the tallest it's been.
  // (iPhones keep the page height and shrink the visible area; Android shrinks both)
  const tallest = useRef(Math.max(window.innerHeight, area.height));
  tallest.current = Math.max(tallest.current, area.height);
  const keyboard = area.height < tallest.current * 0.8;
  const [editingTask, setEditingTask] = useState<number | null>(null);
  const isNew = open.i === null;
  const name = tidy(habit.name, 40);
  const clash = !!name && others.some((h) => h.name.toLowerCase() === name.toLowerCase());
  const named = !!name && !clash;
  const [bg, deep] = COLOUR[habit.colour];
  const setName = (raw: string) => {
    const n = raw.slice(0, 40);
    onChange({ ...habit, name: n.charAt(0).toUpperCase() + n.slice(1), colour: habitColour(copy.side, n, others.map((h) => h.colour)) });
  };
  const ideas = named ? ideasForSide(copy.side, name).slice(0, 6).sort((a, b) => a.level - b.level) : [];
  const has = (n: string) => habit.steps.some((st) => st.name.toLowerCase() === n.toLowerCase());
  const set = (i: number, patch: Partial<StepInput>) => onChange({ ...habit, steps: habit.steps.map((st, j) => (j === i ? { ...st, ...patch } : st)) });
  const n = habit.steps.length;
  const easy = habit.steps.some((st) => st.level === 0), big = habit.steps.some((st) => st.level >= 2);
  const note = !named ? (clash ? "You already have one with that name" : `Give your ${copy.side === "personal" ? "habit" : "area"} a name first`)
    : n === 0 ? "Add at least one task"
    : copy.side === "personal" && !easy ? "Add something easy for your rough days"
    : copy.side === "personal" && !big ? "Add something bigger for your best days"
    : n < ENOUGH ? `${n} task${n === 1 ? "" : "s"}. ${ENOUGH} or more gives you options on different days`
    : `${n} tasks, from rough days to good ones. Nice`;
  return (
    <div className="fixed inset-x-0 z-40" style={{ top: area.top, height: area.height }} role="dialog" aria-modal="true" aria-label={isNew ? `New ${copy.side} habit` : habit.name}>
      <div className={`absolute inset-0 bg-ink/35 ${closing ? "ob-fade-out" : "fade-in"}`} />
      <div className={`absolute inset-x-0 bottom-0 mx-auto flex max-w-[480px] flex-col overflow-hidden rounded-t-[30px] bg-white ${closing ? "ob-sheet-out" : "ob-sheet-in"}`}
        style={{ top: keyboard ? 6 : "max(20px, env(safe-area-inset-top))" }}>
        <div className="flex-1 overflow-y-auto overscroll-contain"
          onFocus={(e) => {
            const el = e.target as HTMLElement;
            const box = el.closest("form") ?? el;
            window.setTimeout(() => box.scrollIntoView({ block: box === el ? "nearest" : "start", behavior: "smooth" }), 320);
          }}>
          <div className="flex flex-col gap-2 px-5 pb-9 pt-4 transition-colors duration-300" style={{ background: bg }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-[0.08em]" style={{ color: "rgba(30,27,46,.6)" }}>
                {isNew ? `New ${copy.side} ${copy.side === "personal" ? "habit" : "area"}` : `Your ${copy.side} ${copy.side === "personal" ? "habit" : "area"}`}
              </span>
              <button type="button" aria-label="Close" onClick={onSave} className="flex h-9 w-9 items-center justify-center rounded-full border-0 bg-white/60 text-lg font-extrabold text-ink">×</button>
            </div>
            <input value={habit.name} onChange={(e) => setName(e.target.value)} placeholder={copy.pickExample.replace(/^e\.g\. /, "")}
              aria-label={copy.side === "personal" ? "Habit" : "Area of the house"} maxLength={40}
              autoComplete="off" autoCorrect="on" spellCheck autoCapitalize="sentences" enterKeyHint="done"
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              className="w-full border-0 border-b-2 bg-transparent pb-1 text-[30px] font-extrabold tracking-[-0.02em] text-ink outline-none placeholder:text-ink/30"
              style={{ borderColor: deep }} />
            {isNew && !name && (
              <div className="flex flex-wrap gap-2 pt-1">
                {copy.starters.filter((st) => !others.some((h) => h.name === st)).map((st) => (
                  <button key={st} type="button" onClick={() => setName(st)} className="rounded-full border-0 bg-white/70 px-3 py-1.5 text-[13px] font-extrabold text-ink">{st}</button>
                ))}
              </div>
            )}
          </div>

          <div className="-mt-5 flex flex-col gap-4 rounded-t-[24px] bg-white px-5 pb-6 pt-5">
            {!named ? (
              <span className="text-sm font-semibold leading-relaxed text-quiet">{copy.pickSub}</span>
            ) : (
              <>
                <Heading title={copy.tasksTitle} sub={copy.tasksSub(name)} />
                {n > 0 && (
                  <section className="flex flex-col gap-2" aria-label={`Tasks for ${name}`}>
                    {habit.steps.map((st, i) => (
                      <div key={st.name} className={`fade-in flex flex-col gap-3 rounded-2xl bg-card p-3 ${editingTask === i ? "ring-[1.5px] ring-ink" : ""}`}>
                        <button type="button" onClick={() => setEditingTask(editingTask === i ? null : i)} aria-expanded={editingTask === i}
                          className="flex items-center gap-2.5 border-0 bg-transparent p-0 text-left text-ink">
                          <Pill level={st.level} colour={habit.colour} width={52} />
                          <span className="flex flex-1 flex-col gap-0.5">
                            <span className="text-[15px] font-extrabold">{st.name}</span>
                            <span className="text-xs font-semibold text-quiet">{LEVELS[st.level]} · {FREQ_LABEL[st.frequency]}{st.preferredDay !== null ? ` · ${DAYS[st.preferredDay]}` : ""}</span>
                          </span>
                          <span className="text-xs font-extrabold text-quiet">{editingTask === i ? "Close" : "Edit"}</span>
                        </button>
                        {editingTask === i && (
                          <div className="flex flex-col gap-2.5">
                            <span className="text-[13px] font-extrabold">How hard is it?{copy.side === "household" ? " Harder jobs earn more." : " Easy for rough days, harder for your best."}</span>
                            <LevelPicker value={st.level} onChange={(l) => set(i, { level: l })} colour={habit.colour} />
                            <span className="text-[13px] font-extrabold">How often?</span>
                            <FrequencyPicker value={st.frequency} day={st.preferredDay}
                              onChange={(f) => set(i, { frequency: f, preferredDay: f === "daily" || f === "adhoc" ? null : st.preferredDay })}
                              onDay={(d) => set(i, { preferredDay: d })} />
                            <div className="flex items-center justify-between">
                              <TextButton quiet onClick={() => { onChange({ ...habit, steps: habit.steps.filter((_, j) => j !== i) }); setEditingTask(null); }}>Remove</TextButton>
                              <button type="button" onClick={() => setEditingTask(null)} className="rounded-full border-0 bg-ink px-4 py-2 text-[13px] font-extrabold text-white">Done</button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </section>
                )}
                <TaskComposer copy={copy} habit={{ ...habit, name }} taken={has} onAdd={(st) => { onChange({ ...habit, steps: [...habit.steps, st] }); setEditingTask(null); }} />
                {ideas.length > 0 && (
                  <aside className="flex flex-col gap-2 rounded-[20px] border-[1.5px] border-dashed border-line px-4 py-3.5">
                    <span className="text-[13px] font-extrabold">Need some inspiration?</span>
                    <span className="text-xs font-semibold leading-relaxed text-quiet">
                      {copy.side === "personal" ? "Things like these, from a rough day to a great one. Think about what would actually fit your life, and make it your own." : "Jobs like these. Add the ones you actually do, in your own words."}
                    </span>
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
            )}
          </div>
        </div>
        {!keyboard && <div className="flex flex-col gap-2 border-t border-line bg-white px-5 pt-3" style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <PrimaryButton disabled={!named || n === 0} onClick={onSave}>{isNew ? `Add ${name || (copy.side === "personal" ? "habit" : "area")}` : `Save ${name || "changes"}`}</PrimaryButton>
          <div className="flex items-center justify-between">
            <TextButton quiet onClick={isNew ? onCancel : onRemove}>{isNew ? "Cancel" : `Remove ${copy.side === "personal" ? "habit" : "area"}`}</TextButton>
            <span className="text-right text-xs font-semibold text-quiet">{note}</span>
          </div>
        </div>}
      </div>
    </div>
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
            className="rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-base font-extrabold text-ink" />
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
              className="w-24 rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-right text-base font-extrabold text-ink" />
          </span>
        </label>
        <label className="flex items-center justify-between gap-3 py-3.5">
          <span className="flex flex-col gap-0.5"><span className="text-[15px] font-extrabold">Payout cap</span>
            <span className="text-xs font-medium text-quiet">The most you'll ever pay yourself each {period}, for big weeks</span></span>
          <span className="flex items-center gap-1 text-[15px] font-extrabold">$
            <input inputMode="decimal" value={p.cap} onChange={(e) => p.setCap(e.target.value)} aria-label="Payout cap in dollars"
              className="w-24 rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-right text-base font-extrabold text-ink" />
          </span>
        </label>
      </div>
      {p.revealed && <PriceReveal prices={p.prices} likelyCents={likelyEarnings(p.chores, p.prices, p.payFrequency)} capCents={toCents(p.cap)} payFrequency={p.payFrequency} />}
      {p.revealed && <span className="-mt-2 text-xs font-semibold text-quiet">You can fine-tune any price, your goal and your cap in Settings.</span>}
    </>
  );
}

