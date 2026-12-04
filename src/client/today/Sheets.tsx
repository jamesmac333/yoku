import { useState } from "react";
import { LEVELS, type Frequency, type Group, type Level, type Recommendation, type Settings, type Side, type Task, type Weekday } from "../../shared/model.ts";
import { api, type AddItem } from "../api.ts";
import { Pill } from "../components/Pill.tsx";
import { GroupedOptions, TopOptions } from "./Options.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Chip, FIELD, PrimaryButton, TextButton } from "../components/ui.tsx";

const FREQ: Record<Frequency, string> = { daily: "Daily", weekly: "Weekly", fortnightly: "Fortnightly", monthly: "Monthly", adhoc: "Ad hoc" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function Segmented<T extends string>({ options, value, onChange, label }: { options: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex rounded-[14px] bg-chip p-1">
      {options.map(([k, text]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
          className={`flex-1 rounded-[11px] border-0 p-2.5 text-sm ${value === k ? "bg-white font-extrabold text-ink shadow-[0_1px_3px_rgba(30,27,46,0.12)]" : "bg-transparent font-bold text-quiet"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function LevelGrid({ value, onChange, colour }: { value: Level; onChange: (l: Level) => void; colour: Parameters<typeof Pill>[0]["colour"] }) {
  return (
    <div role="radiogroup" aria-label="Difficulty" className="grid grid-cols-4 gap-2">
      {LEVELS.map((n, i) => (
        <button key={n} type="button" role="radio" aria-checked={value === i} onClick={() => onChange(i as Level)}
          className={`flex flex-col items-center gap-1 rounded-2xl border-[1.5px] px-1 py-2.5 ${value === i ? "border-ink bg-card" : "border-line bg-white"}`}>
          <Pill level={i as Level} colour={colour} width={56} />
          <span className="text-xs font-extrabold">{n}</span>
        </button>
      ))}
    </div>
  );
}

/** The list of things to pick from: suggestions, a new task, or a one-off. Used by Add and Swap. */
export function PickerSheet({ title, subtitle, recs, groups, settings, today, preferGroup, multiple, onPick, onClose, onTaskCreated, startTab = "suggestions" }: {
  title: string; subtitle?: string; recs: Recommendation[]; groups: Group[]; settings: Settings; today: string;
  preferGroup?: string | null; multiple: boolean; onPick: (item: AddItem) => Promise<void>; onClose: () => void;
  onTaskCreated: (t: Task) => void; startTab?: "suggestions" | "new" | "oneoff";
}) {
  const [tab, setTab] = useState(startTab);
  // Everything added while this sheet is open, in order, so each pick visibly lands
  const [added, setAdded] = useState<{ key: string; name: string }[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const addedKeys = new Set(added.map((a) => a.key));

  const pick = async (item: AddItem, name: string, key: string) => {
    setBusy(true); setError("");
    try {
      await onPick(item);
      setAdded((a) => [...a, { key, name }]);
      if (!multiple) onClose();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  // Tasks already in today's pack don't show; ones added from this sheet stay, ticked
  const open = recs.filter((r) => !r.inPack || addedKeys.has(r.task.id));
  const sides = ([["personal", "Recommended · personal"], ["household", "Recommended · household"]] as [Side, string][])
    .filter(([side]) => (side === "personal" ? settings.personalOn : settings.householdOn));
  const pickRec = (r: Recommendation) => { if (!addedKeys.has(r.task.id) && !busy) pick({ taskId: r.task.id }, r.task.name, r.task.id); };
  const lastAdded = added[added.length - 1];

  return (
    <Sheet title={title} onClose={onClose} tall>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1"><h2 className="m-0 text-xl font-extrabold">{title}</h2>{subtitle && <span className="text-[13px] font-semibold text-quiet">{subtitle}</span>}</div>
        {added.length > 0 ? (
          <button type="button" onClick={onClose} className="flex-none rounded-full border-0 bg-ink px-4 py-2 text-[13px] font-extrabold text-white">Done · {added.length} added</button>
        ) : <TextButton quiet onClick={onClose}>Done</TextButton>}
      </div>
      <span className="sr-only" aria-live="polite">{lastAdded ? `${lastAdded.name} added to today` : ""}</span>
      <Segmented label="Add from" value={tab} onChange={setTab} options={[["suggestions", "Suggestions"], ["new", "New task"], ["oneoff", "One-off"]]} />
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}

      {tab === "suggestions" && (
        <>
          {recs.length === 0 && <span className="text-sm font-semibold text-quiet">No tasks yet. Add one under New task.</span>}
          {preferGroup || showAll ? (
            <GroupedOptions recs={open} groups={groups} settings={settings} preferGroup={preferGroup} onPick={pickRec} added={addedKeys} />
          ) : (
            <>
              {sides.map(([side, label]) => (
                <TopOptions key={side} title={label} recs={open.filter((r) => r.task.side === side).slice(0, 5 + added.length)} groups={groups} settings={settings} onPick={pickRec} added={addedKeys} />
              ))}
              {open.length > 0 && <TextButton onClick={() => setShowAll(true)}>See all, by habit</TextButton>}
            </>
          )}
        </>
      )}
      {tab !== "suggestions" && lastAdded && (
        <div key={added.length} className="added-pop flex items-center gap-2.5 rounded-2xl border-[1.5px] border-ink bg-white px-3.5 py-3">
          <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-ink">
            <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.5 5.5 10.5 11.5 3.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <span className="text-sm font-extrabold">Added "{lastAdded.name}" to today</span>
        </div>
      )}
      {tab === "new" && <NewTaskForm groups={groups} settings={settings} busy={busy} onCreate={async (t) => { onTaskCreated(t); await pick({ taskId: t.id }, t.name, t.id); }} />}
      {tab === "oneoff" && <OneOffForm busy={busy} onAdd={(name, level) => pick({ oneOff: { name, level } }, name, `one-off:${added.length}:${name}`)} />}
    </Sheet>
  );
}

function OneOffForm({ onAdd, busy }: { onAdd: (name: string, level: Level) => void; busy: boolean }) {
  const [name, setName] = useState("");
  const [level, setLevel] = useState<Level>(0);
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onAdd(name.trim(), level); setName(""); } }}>
      <label className="flex flex-col gap-2">
        <span className="text-lg font-extrabold">Just for today</span>
        <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. call Nana" maxLength={80} />
        <span className="text-xs font-semibold text-quiet">One-offs don't repeat and always earn points, even for jobs around the house.</span>
      </label>
      <span className="text-lg font-extrabold">Difficulty</span>
      <LevelGrid value={level} onChange={setLevel} colour="social" />
      <PrimaryButton type="submit" disabled={!name.trim() || busy}>Add to my pack</PrimaryButton>
    </form>
  );
}

export function NewTaskForm({ groups, settings, onCreate, busy, groupId: presetGroup, initial, submitLabel = "Add to my pack" }: {
  groups: Group[]; settings: Settings; onCreate: (t: Task) => Promise<void>; busy: boolean;
  groupId?: string; initial?: { name: string; level: Level; frequency: Frequency }; submitLabel?: string;
}) {
  const usable = groups.filter((g) => !g.archived && (g.side === "personal" ? settings.personalOn : settings.householdOn));
  const [groupId, setGroupId] = useState(presetGroup ?? usable[0]?.id ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [level, setLevel] = useState<Level>(initial?.level ?? 0);
  const [frequency, setFrequency] = useState<Frequency>(initial?.frequency ?? "daily");
  const [day, setDay] = useState<Weekday | null>(null);
  const [error, setError] = useState("");
  const group = usable.find((g) => g.id === groupId);
  if (!usable.length) return <span className="text-sm font-semibold text-quiet">Add a habit in the Library first.</span>;
  const submit = async () => {
    if (!group || !name.trim()) return;
    setError("");
    try {
      const t = await api.createTask({ side: group.side, groupId, name: name.trim(), level, frequency, preferredDay: frequency === "daily" || frequency === "adhoc" ? null : day });
      await onCreate(t);
      setName("");
    } catch (e) { setError((e as Error).message); }
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label className="flex flex-col gap-2">
        <span className="text-lg font-extrabold">What's one small task?</span>
        <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. 5-minute hang" maxLength={80} />
      </label>
        <span className="flex gap-2 rounded-xl bg-card px-3 py-2.5 text-xs font-semibold leading-relaxed text-quiet">
          <span aria-hidden="true" className="font-extrabold text-ink">↻</span>
          <span>Tasks stay in your habit, ready to add again any day. For something you'll only do once, use <b className="text-ink">+ One-off</b> on Today instead.</span>
        </span>
      {!presetGroup && (
        <>
          <span className="text-lg font-extrabold">Habit</span>
          <div className="flex flex-wrap gap-2">{usable.map((g) => <Chip key={g.id} on={g.id === groupId} colour={g.colour} onClick={() => setGroupId(g.id)}>{g.name}</Chip>)}</div>
        </>
      )}
      <span className="text-lg font-extrabold">Difficulty</span>
      <LevelGrid value={level} onChange={setLevel} colour={group?.colour ?? "organising"} />
      <span className="text-lg font-extrabold">How often</span>
      <FrequencyRow value={frequency} onChange={setFrequency} day={day} onDay={setDay} />
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      <PrimaryButton type="submit" disabled={!name.trim() || busy}>{submitLabel}</PrimaryButton>
    </form>
  );
}

function FrequencyRow({ value, onChange, day, onDay }: { value: Frequency; onChange: (f: Frequency) => void; day: Weekday | null; onDay: (d: Weekday | null) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">{(Object.keys(FREQ) as Frequency[]).map((f) => <Chip key={f} on={value === f} onClick={() => onChange(f)}>{FREQ[f]}</Chip>)}</div>
      {value !== "daily" && value !== "adhoc" && (
        <label className="flex items-center gap-2 text-[13px] font-bold text-quiet">Preferred day
          <select value={day ?? ""} onChange={(e) => onDay(e.target.value === "" ? null : (Number(e.target.value) as Weekday))}
            className="rounded-xl border-[1.5px] border-line bg-white px-2 py-1.5 text-base font-extrabold text-ink">
            <option value="">Any day</option>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

/** Edit any task: everything is editable, and changes count from the next pop */
export function EditTaskSheet({ task, groups, onSaved, onClose }: { task: Task; groups: Group[]; onSaved: (t: Task) => void; onClose: () => void }) {
  const [name, setName] = useState(task.name);
  const [level, setLevel] = useState<Level>(task.level);
  const [frequency, setFrequency] = useState<Frequency>(task.frequency);
  const [day, setDay] = useState<Weekday | null>(task.preferredDay);
  const [groupId, setGroupId] = useState(task.groupId);
  const [repeatable, setRepeatable] = useState(task.repeatable);
  const [error, setError] = useState("");
  const sameSide = groups.filter((g) => g.side === task.side && !g.archived);
  const colour = groups.find((g) => g.id === groupId)?.colour ?? "organising";
  const save = async (patch: Partial<Task>) => {
    try { onSaved(await api.updateTask(task.id, patch)); onClose(); } catch (e) { setError((e as Error).message); }
  };
  return (
    <Sheet title="Edit task" onClose={onClose} tall>
      <div className="flex items-center justify-between"><TextButton quiet onClick={onClose}>Cancel</TextButton><h2 className="m-0 text-[15px] font-extrabold">Edit task</h2>
        <TextButton onClick={() => save({ name: name.trim(), level, frequency, preferredDay: frequency === "daily" || frequency === "adhoc" ? null : day, groupId, repeatable })}>Save</TextButton></div>
      <label className="flex flex-col gap-2"><span className="text-[13px] font-extrabold text-quiet">Task</span>
        <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label>
      <span className="text-lg font-extrabold">Difficulty</span>
      <LevelGrid value={level} onChange={setLevel} colour={colour} />
      <span className="text-lg font-extrabold">How often</span>
      <FrequencyRow value={frequency} onChange={setFrequency} day={day} onDay={setDay} />
      <span className="text-lg font-extrabold">Habit</span>
      <div className="flex flex-wrap gap-2">{sameSide.map((g) => <Chip key={g.id} on={g.id === groupId} colour={g.colour} onClick={() => setGroupId(g.id)}>{g.name}</Chip>)}</div>
      <label className="flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3.5">
        <span className="flex flex-col"><span className="text-[15px] font-extrabold">Repeatable</span><span className="text-xs font-medium text-quiet">Pops straight back up, to do more than once a day</span></span>
        <input type="checkbox" checked={repeatable} onChange={(e) => setRepeatable(e.target.checked)} className="h-6 w-6 accent-[#1E1B2E]" />
      </label>
      <span className="text-xs font-semibold leading-relaxed text-quiet">Changes count from your next pop. Past pops keep what they earned.</span>
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      <TextButton quiet onClick={() => save({ archived: true })}>Archive task</TextButton>
    </Sheet>
  );
}
