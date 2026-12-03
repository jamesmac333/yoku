import { useMemo, useState } from "react";
import { LEVELS, type Frequency, type Group, type Level, type Recommendation, type Settings, type Side, type Task, type Weekday } from "../../shared/model.ts";
import { api, type AddItem } from "../api.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Chip, FIELD, PrimaryButton, TextButton } from "../components/ui.tsx";

const FREQ: Record<Frequency, string> = { daily: "Daily", weekly: "Weekly", fortnightly: "Fortnightly", monthly: "Monthly", adhoc: "Ad hoc" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function ago(lastDone: string | null, today: string): string {
  if (!lastDone) return "not done yet";
  const days = Math.round((Date.parse(today) - Date.parse(lastDone)) / 86_400_000);
  return days <= 0 ? "done today" : days === 1 ? "yesterday" : `${days} days ago`;
}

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

function RecRow({ rec, group, today, added, onPick }: { rec: Recommendation; group?: Group; today: string; added: boolean; onPick: () => void }) {
  const colour = group?.colour ?? "organising";
  return (
    <button type="button" onClick={onPick} disabled={added || rec.inPack}
      className="flex items-center gap-3 rounded-[18px] border-[1.5px] bg-card px-3.5 py-2.5 text-left disabled:opacity-60"
      style={{ borderColor: rec.due ? "#B9B4C7" : "transparent" }}>
      <Pill level={rec.task.level} colour={colour} width={56} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-extrabold">{rec.task.name}</span>
        <span className="text-xs font-semibold text-quiet">
          {FREQ[rec.task.frequency]}{rec.task.preferredDay !== null ? ` · ${DAYS[rec.task.preferredDay]}` : ""} · {ago(rec.task.lastDone, today)}{rec.due ? " · due" : ""}
        </span>
      </span>
      <span aria-hidden="true" className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full border-[1.5px] border-line bg-white text-lg font-bold">
        {added || rec.inPack ? "✓" : "+"}
      </span>
      <span className="sr-only">{added || rec.inPack ? "In today's pack" : "Add"}</span>
    </button>
  );
}

/** The list of things to pick from: suggestions, a new task, or a one-off. Used by Add and Swap. */
export function PickerSheet({ title, subtitle, recs, groups, settings, today, preferGroup, multiple, onPick, onClose, onTaskCreated, startTab = "suggestions" }: {
  title: string; subtitle?: string; recs: Recommendation[]; groups: Group[]; settings: Settings; today: string;
  preferGroup?: string | null; multiple: boolean; onPick: (item: AddItem) => Promise<void>; onClose: () => void;
  onTaskCreated: (t: Task) => void; startTab?: "suggestions" | "new" | "oneoff";
}) {
  const [tab, setTab] = useState(startTab);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = async (item: AddItem, key?: string) => {
    setBusy(true); setError("");
    try {
      await onPick(item);
      if (key) setAdded(new Set(added).add(key));
      if (!multiple) onClose();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const groupOf = (id: string) => groups.find((g) => g.id === id);
  const sections = useMemo(() => {
    const sorted = preferGroup ? [...recs].sort((a, b) => Number(b.task.groupId === preferGroup) - Number(a.task.groupId === preferGroup)) : recs;
    if (preferGroup) {
      const g = groupOf(preferGroup);
      return [{ label: g?.name ?? "Same theme", list: sorted.filter((r) => r.task.groupId === preferGroup) }, { label: "Everything else", list: sorted.filter((r) => r.task.groupId !== preferGroup) }];
    }
    const sides: [Side, string][] = [["personal", "Personal"], ["household", "Household"]];
    return sides.filter(([s]) => (s === "personal" ? settings.personalOn : settings.householdOn))
      .map(([s, label]) => ({ label: `${label} · due first`, list: sorted.filter((r) => r.task.side === s) }));
  }, [recs, preferGroup, settings.personalOn, settings.householdOn]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sheet title={title} onClose={onClose} tall>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1"><h2 className="m-0 text-xl font-extrabold">{title}</h2>{subtitle && <span className="text-[13px] font-semibold text-quiet">{subtitle}</span>}</div>
        <TextButton quiet onClick={onClose}>Done</TextButton>
      </div>
      <Segmented label="Add from" value={tab} onChange={setTab} options={[["suggestions", "Suggestions"], ["new", "New task"], ["oneoff", "One-off"]]} />
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}

      {tab === "suggestions" && (
        <>
          {recs.length === 0 && <span className="text-sm font-semibold text-quiet">No tasks yet. Add one under New task.</span>}
          {sections.map((s) => {
            const list = showAll || preferGroup ? s.list : s.list.slice(0, 6);
            return list.length ? (
              <div key={s.label} className="flex flex-col gap-2">
                <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">{s.label}</span>
                {list.map((r) => <RecRow key={r.task.id} rec={r} group={groupOf(r.task.groupId)} today={today} added={added.has(r.task.id)} onPick={() => pick({ taskId: r.task.id }, r.task.id)} />)}
              </div>
            ) : null;
          })}
          {!preferGroup && !showAll && sections.some((s) => s.list.length > 6) && <TextButton onClick={() => setShowAll(true)}>See all tasks</TextButton>}
        </>
      )}
      {tab === "new" && <NewTaskForm groups={groups} settings={settings} busy={busy} onCreate={async (t) => { onTaskCreated(t); await pick({ taskId: t.id }); }} />}
      {tab === "oneoff" && <OneOffForm busy={busy} onAdd={(name, level) => pick({ oneOff: { name, level } })} />}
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

function NewTaskForm({ groups, settings, onCreate, busy }: { groups: Group[]; settings: Settings; onCreate: (t: Task) => Promise<void>; busy: boolean }) {
  const usable = groups.filter((g) => !g.archived && (g.side === "personal" ? settings.personalOn : settings.householdOn));
  const [groupId, setGroupId] = useState(usable[0]?.id ?? "");
  const [name, setName] = useState("");
  const [level, setLevel] = useState<Level>(0);
  const [frequency, setFrequency] = useState<Frequency>("daily");
  const [day, setDay] = useState<Weekday | null>(null);
  const [error, setError] = useState("");
  const group = usable.find((g) => g.id === groupId);
  if (!usable.length) return <span className="text-sm font-semibold text-quiet">Add a theme in the Library first.</span>;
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
        <span className="text-lg font-extrabold">What's one small step?</span>
        <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. 5-minute hang" maxLength={80} />
      </label>
      <span className="text-lg font-extrabold">Theme</span>
      <div className="flex flex-wrap gap-2">{usable.map((g) => <Chip key={g.id} on={g.id === groupId} colour={g.colour} onClick={() => setGroupId(g.id)}>{g.name}</Chip>)}</div>
      <span className="text-lg font-extrabold">Difficulty</span>
      <LevelGrid value={level} onChange={setLevel} colour={group?.colour ?? "organising"} />
      <span className="text-lg font-extrabold">How often</span>
      <FrequencyRow value={frequency} onChange={setFrequency} day={day} onDay={setDay} />
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      <PrimaryButton type="submit" disabled={!name.trim() || busy}>Add to my pack</PrimaryButton>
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
            className="rounded-xl border-[1.5px] border-line bg-white px-2 py-1.5 text-sm font-extrabold text-ink">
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
      <span className="text-lg font-extrabold">{task.side === "household" ? "Category" : "Theme"}</span>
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
