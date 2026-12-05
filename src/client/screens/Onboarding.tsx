import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CATEGORY_COLOUR, CHORE_BANK, CHORE_CATEGORIES, colourFor, ideasFor, STARTER_HABITS, type BankTask } from "../../shared/bank.ts";
import { COLOURS, FREQUENCIES, LEVELS, TREAT_ICONS, type TreatIcon as Icon, type ColourKey, type Frequency, type Level, type Weekday } from "../../shared/model.ts";
import { appDate, frequencyLabel, takesDay } from "../../shared/rules.ts";
import { FrequencyPicker } from "../components/FrequencyPicker.tsx";
import { Gumball, Jar, TreatIcon } from "../shop/Jar.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { SplitPie } from "../components/SplitPie.tsx";
import { earnsText, mixOfTasks, shareOf, tidySplit } from "../../shared/rules.ts";
import { WelcomeStory } from "../components/WelcomeStory.tsx";
import { revealOnFocus, useLockedPage, useVisibleArea } from "../components/viewport.ts";
import { api, type StepInput } from "../api.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { Card, Chip, Dot, FIELD, Heading, PrimaryButton, TextButton, CloseIcon, PlusIcon, CheckIcon, MinusIcon, SheetHeader, BottomBar } from "../components/ui.tsx";

type Screen = "purpose" | "personal" | "household" | "rewards";
/** A treat picked in setup, stocked once the account is made */
interface TreatDraft { name: string; icon: Icon; colour: ColourKey }
type Tier = "little" | "treat" | "big";
export interface ThemeDraft { name: string; colour: ColourKey; steps: StepInput[] }

export const FREQ_LABEL = Object.fromEntries(FREQUENCIES.map((f) => [f, frequencyLabel(f)])) as Record<Frequency, string>;
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The habit open in the pop-up: a new one (i is null) or one already saved */
interface OpenHabit { side: "personal" | "household"; i: number | null; habit: ThemeDraft }

/** Setup so far, kept on this device so leaving the site part-way through loses nothing */
interface Draft {
  purpose: "personal" | "household" | "both" | null; screen: Screen; personalHabits: ThemeDraft[]; householdHabits: ThemeDraft[];
  open: OpenHabit | null; treats?: Partial<Record<Tier, TreatDraft>>; split?: number | null;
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
  const [treats, setTreats] = useState<Partial<Record<Tier, TreatDraft>>>(draft.treats ?? {});
  // Their points split: null until they move the pie, which keeps the standard (household 1.5×)
  const [split, setSplit] = useState<number | null>(draft.split ?? null);
  const [picking, setPicking] = useState<Tier | null>(null);
  const [personalHabits, setPersonalHabits] = useState<ThemeDraft[]>(draft.personalHabits ?? []);
  const [householdHabits, setHouseholdHabits] = useState<ThemeDraft[]>(draft.householdHabits ?? []);
  const [open, setOpen] = useState<OpenHabit | null>(draft.open ?? null);
  // The sheet plays a short shrink before it goes, and the habit it saved pops into the list
  const [closing, setClosing] = useState(false);
  const [popped, setPopped] = useState<string | null>(null);
  // Which way the last move went, for the slide between steps
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  useEffect(() => {
    writeDraft(userId, { purpose, screen, personalHabits, householdHabits, open, treats, split });
  }, [userId, purpose, screen, personalHabits, householdHabits, open, treats, split]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Before a choice, count the steps as if both were picked
  const personal = purpose !== "household";
  const household = purpose !== "personal";
  const flow: Screen[] = ["purpose", ...(personal ? (["personal"] as Screen[]) : []), ...(household ? (["household"] as Screen[]) : []), "rewards"];
  const index = flow.indexOf(screen);
  const last = index === flow.length - 1;

  const chores = useMemo(
    () => householdHabits.flatMap((h) => h.steps.map((s) => ({ ...s, category: h.name, colour: h.colour }))),
    [householdHabits],
  );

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
        choreRewards: "points",
        split: personal && household ? split : null,
        themes: personal ? personalHabits : [],
        chores: household ? chores : [],
        money: {},
      });
      // Put their picks on the shelves; one that doesn't save can still be stocked from the Shop
      for (const tier of ["little", "treat", "big"] as Tier[]) {
        const t = treats[tier];
        if (t) await api.stockTreat({ ...t, tier, nudge: 0 }).catch(() => {});
      }
      writeDraft(userId, null);
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  const nextLabel = (s: Screen | undefined) =>
    s === "personal" ? "Next: personal habits" : s === "household" ? "Next: household habits" : s === "rewards" ? "Next: your treat shop" : "Continue";

  // The main button for each step
  let button: { label: string; disabled: boolean; onClick: () => void } | null = null;
  let note = "";
  if (screen === "purpose") button = { label: nextLabel(flow[1]), disabled: purpose === null, onClick: () => goScreen(1) };
  else if (side) {
    const n = habitsOf(side).length;
    button = last ? { label: saving ? "Saving…" : "Done", disabled: saving || !n, onClick: finish } : { label: nextLabel(flow[index + 1]), disabled: !n, onClick: () => goScreen(1) };
    note = n ? "" : `Add at least one ${side === "personal" ? "habit" : "area"} to carry on`;
  } else if (screen === "rewards") {
    // All three shelf spots filled before they can start
    const left = (["little", "treat", "big"] as Tier[]).filter((k) => !treats[k]).length;
    button = { label: saving ? "Saving…" : "Start my first day", disabled: saving || left > 0, onClick: finish };
    note = left === 0 ? "" : left === 3 ? "Add a little, a medium and a big treat to carry on" : `Add ${left} more treat${left === 1 ? "" : "s"} to carry on`;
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
              split={personal && household ? split : null} onSplit={personal && household && side === "household" ? setSplit : undefined}
              mix={mixOfTasks([...personalHabits.flatMap((h) => h.steps.map((t) => ({ ...t, side: "personal" as const }))), ...householdHabits.flatMap((h) => h.steps.map((t) => ({ ...t, side: "household" as const })))])}
              onOpen={(i) => openHabit(side, i)} onStart={(n) => openHabit(side, null, n)} />
          )}
          {screen === "rewards" && (
            <>
              <Eyebrow colour={page.strong}>Rewards · Your treat shop</Eyebrow>
              <ShopIntro household={household} split={personal && household ? split : null} treats={treats} onAdd={setPicking}
                onIdea={(tier, t) => setTreats((x) => ({ ...x, [tier]: t }))} />
            </>
          )}
        </div>

        {picking && (
          <TreatSheet tier={picking} current={treats[picking]} onClose={() => setPicking(null)}
            onSave={(t) => { setTreats((x) => { const y = { ...x }; if (t) y[picking] = t; else delete y[picking]; return y; }); setPicking(null); }} />
        )}

        {button && !open && !picking && (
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
    { key: "household", title: "Household habits", sub: "Your jobs around the house, like dishes or the lawns. Earns 1.5× points.", pills: [[2, "cleaning"]] },
    { key: "both", title: "Both", sub: "One pack with both mixed together.", pills: [[0, "creative"], [1, "garden"]] },
  ];
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="m-0 text-[32px] font-extrabold leading-[1.05] tracking-[-0.02em]">Kia ora {name}</h1>
        <p className="m-0 text-[17px] font-extrabold leading-snug">Building habits is hard. Yoku breaks them into small tasks.</p>
        <p className="m-0 text-sm font-medium leading-relaxed text-quiet">Here's how it works.</p>
      </div>
      <WelcomeStory />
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
              <span aria-hidden="true" className={`flex h-6 w-6 flex-none items-center justify-center rounded-full border-2 text-[13px] font-extrabold text-white ${on ? "border-ink bg-ink" : "border-[#C9C6D3] bg-white"}`}>{on ? <CheckIcon size={12} /> : null}</span>
            </button>
          );
        })}
      </div>
      <span className="-mt-2 text-xs font-semibold text-quiet">You can turn the other on any time in Settings.</span>
    </>
  );
}

// ---------- Shared pickers

export function LevelPicker({ value, onChange, colour }: { value: Level; onChange: (l: Level) => void; colour: ColourKey }) {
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

export { FrequencyPicker };

// ---------- 2 and 3. The habit builder, used for personal and household habits

export interface SideCopy {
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

export const PERSONAL_COPY: SideCopy = {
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

export const HOUSEHOLD_COPY: SideCopy = {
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
export const DAY_KIND = ["Rough day", "Normal day", "Good day", "Best day"];
export const tidy = (raw: string, max: number) => raw.trim().replace(/\s+/g, " ").slice(0, max);

export function ideasForSide(side: "personal" | "household", habit: string): BankTask[] {
  if (side === "personal") return ideasFor(habit);
  return CHORE_BANK.filter((b) => b.category.toLowerCase() === habit.toLowerCase());
}

export function habitColour(side: "personal" | "household", name: string, used: ColourKey[]): ColourKey {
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
/**
 * Add a task to a habit. With `button` (the habit's strong colour), it starts as a dashed "New task" button
 * matching "New habit", and opens into the form when tapped.
 */
export function TaskComposer({ copy, habit, taken, onAdd, button }: { copy: SideCopy; habit: ThemeDraft; taken: (n: string) => boolean; onAdd: (s: StepInput) => void; button?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [active, setActive] = useState(false);
  const [level, setLevel] = useState<Level>(0);
  const [frequency, setFrequency] = useState<Frequency>(copy.defaultFrequency);
  const [day, setDay] = useState<Weekday | null>(null);
  const name = tidy(text, 80);
  const reset = () => { setText(""); setActive(false); setLevel(0); setFrequency(copy.defaultFrequency); setDay(null); };
  const submit = () => {
    if (!name || taken(name)) return;
    onAdd({ name: name.charAt(0).toUpperCase() + name.slice(1), level, frequency, preferredDay: !takesDay(frequency) ? null : day });
    reset();
  };
  const open = active || !!text;
  if (button && !open) {
    return (
      <button type="button" onClick={() => { setActive(true); requestAnimationFrame(() => inputRef.current?.focus()); }}
        className="flex items-center justify-center gap-2 rounded-[20px] border-2 border-dashed bg-white/50 px-4 py-4 text-[15px] font-extrabold text-ink"
        style={{ borderColor: button }}>
        <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ background: button }}><PlusIcon size={13} /></span>
        New task
      </button>
    );
  }
  return (
    <form style={{ scrollMarginTop: 12 }} onSubmit={(e) => { e.preventDefault(); submit(); }}
      className={`flex flex-col gap-3 rounded-[20px] border-[1.5px] bg-white transition-[padding,border-color] duration-200 ${open ? "border-ink p-3.5" : "border-line p-0"}`}>
      <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setActive(true)} placeholder={button ? `Name it, ${copy.taskExample}` : `Add a task, ${copy.taskExample}`}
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
function HabitHome({ copy, habits, popped, strong, split, onSplit, mix, onOpen, onStart }: {
  copy: SideCopy; habits: ThemeDraft[]; popped: string | null; strong: string; split: number | null; onSplit?: (n: number) => void;
  mix: { personal: number; household: number };
  onOpen: (i: number | null) => void; onStart: (name: string) => void;
}) {
  const taken = (n: string) => habits.some((h) => h.name.toLowerCase() === n.toLowerCase());
  return (
    <>
      <Eyebrow colour={strong}>{copy.side === "personal" ? "Personal habits · Earns points" : `Household habits · Earns ${earnsText("household", { split })}`}</Eyebrow>
      <Heading title={habits.length ? copy.listTitle : copy.pickTitle} sub={habits.length ? copy.listSub : copy.pickSub} />
      {copy.side === "household" && (
        <span className="-mt-3 self-start rounded-full bg-[#FFDB94] px-2.5 py-1 text-[12px] font-extrabold text-[#7A5207]">Household habits earn {earnsText("household", { split })}</span>
      )}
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
          <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ background: strong }}><PlusIcon size={13} /></span>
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
      {onSplit && mix.personal > 0 && mix.household > 0 && (
        <div className="flex flex-col gap-3 rounded-[22px] bg-white p-4">
          <span className="flex flex-col gap-0.5">
            <span className="text-[17px] font-extrabold">Where should your points come from?</span>
            <span className="text-[13px] font-semibold leading-snug text-quiet">Drag the handle. Task values change to match, and we'll check it fits after your first week.</span>
          </span>
          <SplitPie value={split ?? tidySplit(shareOf(mix, null))} mix={mix} onChange={onSplit} />
        </div>
      )}
    </>
  );
}

/** The pop-up for one habit: name it, then add and tune its tasks. Saving shrinks it back into the list */
function HabitSheet({ copy, open, closing, others, onChange, onSave, onCancel, onRemove }: {
  copy: SideCopy; open: OpenHabit; closing: boolean; others: ThemeDraft[];
  onChange: (h: ThemeDraft) => void; onSave: () => void; onCancel: () => void; onRemove: () => void;
}) {
  const habit = open.habit;
  const area = useVisibleArea();
  const keyboard = area.keyboard;
  useLockedPage();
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
          onFocus={revealOnFocus}>
          <div className="flex flex-col gap-2 px-5 pb-9 pt-4 transition-colors duration-300" style={{ background: bg }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-[0.08em]" style={{ color: "rgba(30,27,46,.6)" }}>
                {isNew ? `New ${copy.side} ${copy.side === "personal" ? "habit" : "area"}` : `Your ${copy.side} ${copy.side === "personal" ? "habit" : "area"}`}
              </span>
              <button type="button" aria-label="Close" onClick={onSave} className="flex h-9 w-9 items-center justify-center rounded-full border-0 bg-white/60 text-lg font-extrabold text-ink"><CloseIcon /></button>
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
                <span className="-mt-1 flex gap-2 rounded-xl bg-card px-3 py-2.5 text-xs font-semibold leading-relaxed text-quiet">
                  <span aria-hidden="true" className="font-extrabold text-ink">↻</span>
                  <span>Add things you'll do again and again. Each day you pick which ones go in your pack. One-off jobs, like calling the plumber, can be added on the day instead.</span>
                </span>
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
                              onChange={(f) => set(i, { frequency: f, preferredDay: !takesDay(f) ? null : st.preferredDay })}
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

// ---------- 4. The treat shop: what points are for
const TIERS: { key: Tier; title: string; size: string; about: string; ideas: TreatDraft[] }[] = [
  { key: "little", title: "Little treat", size: "Little", about: "about 2 days", ideas: [
    { name: "Fancy coffee", icon: "coffee", colour: "creative" }, { name: "Bubble bath", icon: "bath", colour: "cleaning" },
    { name: "Sleep in", icon: "moon", colour: "learning" }, { name: "Sweet treat", icon: "sweet", colour: "hobby" },
    { name: "New plant", icon: "plant", colour: "garden" }] },
  { key: "treat", title: "Medium treat", size: "Medium", about: "about a week", ideas: [
    { name: "Takeaway night", icon: "takeaway", colour: "cooking" }, { name: "Cinema trip", icon: "film", colour: "social" },
    { name: "New book", icon: "book", colour: "garden" }, { name: "Gaming night", icon: "game", colour: "fitness" },
    { name: "Art supplies", icon: "palette", colour: "creative" }] },
  { key: "big", title: "Big treat", size: "Big", about: "about 3 weeks", ideas: [
    { name: "Weekend away", icon: "bag", colour: "fitness" }, { name: "New outfit", icon: "shirt", colour: "creative" },
    { name: "Concert tickets", icon: "music", colour: "learning" }, { name: "Day trip", icon: "tree", colour: "garden" },
    { name: "New gadget", icon: "gift", colour: "hobby" }] },
];

/** A jar drawn smaller, taking up only the room it shows */
function SmallJar({ scale, ...j }: { scale: number; icon: Icon; colour: ColourKey }) {
  return <span className="relative block flex-none" style={{ width: 84 * scale, height: 94 * scale }}><span className="absolute left-0 top-0 block origin-top-left" style={{ transform: `scale(${scale})` }}><Jar {...j} /></span></span>;
}

function ShopIntro({ household, split, treats, onAdd, onIdea }: { household: boolean; split: number | null; treats: Partial<Record<Tier, TreatDraft>>; onAdd: (t: Tier) => void; onIdea: (tier: Tier, t: TreatDraft) => void }) {
  const steps: [string, string | null][] = [
    ["Every habit you pop earns points.", household ? `Household habits earn ${earnsText("household", { split })}.` : null],
    ["Spend your points in your own treat shop, stocked with treats personal to you.", null],
  ];
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-[30px] font-extrabold leading-[1.1] tracking-[-0.02em]">Pop pills, earn points, treat yourself</h1>
      <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
        {steps.map(([l, sub], i) => (
          <li key={l} className="flex items-start gap-3 text-[15px] font-semibold leading-snug">
            <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#E0A126] text-[13px] font-extrabold text-white">{i + 1}</span>
            <span className="flex flex-col gap-0.5">{l}{sub && <span className="text-[13px] font-bold text-quiet">{sub}</span>}</span>
          </li>
        ))}
      </ol>
      <div className="relative overflow-hidden rounded-[24px] bg-white/80 px-4 pb-4 pt-0">
        <div className="-mx-4 flex h-6" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <span key={i} className={`flex-1 rounded-b-full ${i % 2 ? "bg-white" : "bg-[#F2B53C]"}`} />)}</div>
        {/* Ideas as small coloured buttons, a row for each size: tap one to put it on the shelf */}
        <p className="m-0 mt-3 text-center text-[13px] font-extrabold text-quiet">Tap an idea to put it on your shelf</p>
        <div className="mt-3 flex flex-col gap-3.5">
          {TIERS.map((t) => (
            <div key={t.key} className="flex flex-col gap-1.5">
              <span className="flex items-baseline justify-between px-0.5"><span className="text-[13px] font-extrabold">{t.size}</span><span className="text-[11px] font-bold text-quiet">{t.about}</span></span>
              <div className="flex flex-wrap gap-1.5">
                {t.ideas.map((idea) => { const on = treats[t.key]?.name === idea.name; return (
                  <button key={idea.name} type="button" onClick={() => onIdea(t.key, idea)} aria-pressed={on}
                    className="flex items-center gap-1.5 rounded-full border-0 py-1.5 pl-1.5 pr-3 text-[13px] font-extrabold"
                    style={on ? { background: "#1E1B2E", color: "#fff" } : { background: COLOUR[idea.colour][0], color: "#1E1B2E" }}>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: on ? "#E0A126" : "rgba(255,255,255,.75)" }}>
                      {on ? <CheckIcon size={10} /> : <TreatIcon name={idea.icon} size={15} />}
                    </span>
                    {idea.name}
                  </button>
                ); })}
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* Your shelf: a little, a medium and a big treat to start with */}
      <div className="flex flex-col">
        <div className="flex items-end justify-around px-1">
          {TIERS.map((t) => { const p = treats[t.key]; return (
            <button key={t.key} type="button" onClick={() => onAdd(t.key)} aria-label={p ? `${t.title}: ${p.name}` : `Add a ${t.title.toLowerCase()}`}
              className="flex w-[30%] justify-center border-0 bg-transparent p-0">
              {p ? <SmallJar scale={0.85} icon={p.icon} colour={p.colour} /> : (
                <span className="flex h-[80px] w-[71px] items-center justify-center rounded-t-[14px] rounded-b-[18px] border-[2.5px] border-dashed border-[#E0A126] bg-white/50">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E0A126] text-white"><PlusIcon size={13} /></span>
                </span>
              )}
            </button>
          ); })}
        </div>
        <span aria-hidden="true" className="relative z-10 block h-3.5 rounded-[4px] bg-[#D9B48A] shadow-[0_6px_0_#B98F62,0_10px_14px_rgba(30,27,46,.14)]" />
        <div className="mt-3.5 flex justify-around px-1">
          {TIERS.map((t) => (
            <span key={t.key} className="flex w-[30%] flex-col items-center text-center">
              <span className="text-[13px] font-extrabold leading-tight">{treats[t.key]?.name ?? t.title}</span>
              <span className="text-[11px] font-bold text-quiet">{t.about}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The shop's stock-a-treat pop-up, cut down: the size comes from the shelf spot and the price is set later */
function TreatSheet({ tier, current, onClose, onSave }: { tier: Tier; current?: TreatDraft; onClose: () => void; onSave: (t: TreatDraft | null) => void }) {
  const t = TIERS.find((x) => x.key === tier)!;
  const [name, setName] = useState(current?.name ?? "");
  const [icon, setIcon] = useState<Icon>(current?.icon ?? "gift");
  const [colour, setColour] = useState<ColourKey>(current?.colour ?? t.ideas[0].colour);
  return (
    <Sheet title={t.title} onClose={onClose} tall>
      <SheetHeader title={`Add a ${t.title.toLowerCase()}`} sub={`Costs ${t.about} of habits`} onClose={onClose} />
      <div className="flex items-center gap-4">
        <Jar icon={icon} colour={colour} />
        <label className="flex flex-1 flex-col gap-1.5">
          <span className="text-sm font-extrabold">What's the treat?</span>
          <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={`e.g. ${t.ideas[1].name}`} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {t.ideas.map((i) => (
          <button key={i.name} type="button" onClick={() => { setName(i.name); setIcon(i.icon); setColour(i.colour); }}
            className={`flex items-center gap-1.5 rounded-full border-0 px-3 py-2 text-[13px] font-extrabold ${name === i.name ? "bg-ink text-white" : "bg-card text-ink"}`}>
            <TreatIcon name={i.icon} size={16} colour={name === i.name ? "#fff" : "#1E1B2E"} />{i.name}
          </button>
        ))}
      </div>
      <span className="text-lg font-extrabold">Label</span>
      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Label">
        {TREAT_ICONS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={k === icon} aria-label={k} onClick={() => setIcon(k)}
            className={`flex aspect-square items-center justify-center rounded-2xl border-0 ${k === icon ? "bg-ink" : "bg-card"}`}>
            <TreatIcon name={k} size={26} colour={k === icon ? "#fff" : "#1E1B2E"} />
          </button>
        ))}
      </div>
      <span className="text-lg font-extrabold">Colour</span>
      <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Colour">
        {COLOURS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === colour} aria-label={c} onClick={() => setColour(c)}
            className={`rounded-full border-0 bg-transparent p-0.5 ${c === colour ? "ring-[3px] ring-ink" : ""}`}><Gumball colour={c} size={36} /></button>
        ))}
      </div>
      {current && <TextButton quiet onClick={() => onSave(null)}>Take it off the shelf</TextButton>}
      <BottomBar><PrimaryButton disabled={!name.trim()} onClick={() => onSave({ name: name.trim().slice(0, 40), icon, colour })}>{current ? "Save" : "Put it on the shelf"}</PrimaryButton></BottomBar>
    </Sheet>
  );
}

