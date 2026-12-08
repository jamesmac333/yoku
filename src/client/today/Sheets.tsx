import { useEffect, useState } from "react";
import { LEVELS, type Frequency, type Group, type Level, type ColourKey, type Recommendation, type ScheduledOneOff, type Settings, type Side, type Task, type Weekday } from "../../shared/model.ts";
import { api, type AddItem } from "../api.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { HabitBrowser, TopOptions } from "./Options.tsx";
import { EnergyPicker, suggestFor, useEnergy } from "./Energy.tsx";
import { UsualsField } from "../components/UsualsField.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { BottomBar, Chip, CloseIcon, FIELD, PrimaryButton, SheetHeader, Switch, TextButton } from "../components/ui.tsx";
import { FrequencyPicker } from "../components/FrequencyPicker.tsx";
import { addDays, takesDay } from "../../shared/rules.ts";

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
type Staged = { key: string; name: string; item: AddItem; colour: ColourKey };

/**
 * The list of things to pick from: suggestions, a new task, or a one-off. Used by Add and Swap.
 * When adding several, picks collect in a strip at the top (tap × to take one back out) and nothing is
 * added until you confirm at the bottom. Swapping still replaces straight away.
 */
export function PickerSheet({ title, subtitle, recs, groups, settings, today, preferGroup, multiple, onPick, onClose, onTaskCreated, onAddedOne, startTab = "suggestions" }: {
  title: string; subtitle?: string; recs: Recommendation[]; groups: Group[]; settings: Settings; today: string;
  preferGroup?: string | null; multiple: boolean; onPick: (item: AddItem) => Promise<void>; onClose: () => void;
  onTaskCreated: (t: Task) => void; startTab?: "suggestions" | "new" | "oneoff";
  /** A new task or one-off was added (date null) or a one-off scheduled: the sheet closes and the screen shows it */
  onAddedOne?: (r: { name: string; date: string | null }) => void;
}) {
  const [tab, setTab] = useState(startTab);
  const [energy, setEnergy] = useEnergy(today);
  const [staged, setStaged] = useState<Staged[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const stagedKeys = new Set(staged.map((a) => a.key));
  const colourOf = (groupId: string | null | undefined): ColourKey => groups.find((g) => g.id === groupId)?.colour ?? "social";

  // Swapping replaces straight away; adding collects picks until you confirm
  const pick = async (entry: Staged) => {
    setError("");
    if (!multiple) {
      setBusy(true);
      try { await onPick(entry.item); onClose(); } catch (e) { setError((e as Error).message); }
      setBusy(false);
      return;
    }
    setStaged((a) => (a.some((x) => x.key === entry.key) ? a.filter((x) => x.key !== entry.key) : [...a, entry]));
  };
  const unstage = (key: string) => setStaged((a) => a.filter((x) => x.key !== key));
  const confirm = async () => {
    setBusy(true); setError("");
    try {
      for (const x of staged) await onPick(x.item);
      onClose();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  const open = recs.filter((r) => !r.inPack);
  const pickRec = (r: Recommendation) => { if (!busy) pick({ key: r.task.id, name: r.task.name, item: { taskId: r.task.id }, colour: colourOf(r.task.groupId) }); };

  return (
    <Sheet title={title} onClose={onClose} tall>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1"><h2 className="m-0 text-xl font-extrabold">{title}</h2>{subtitle && <span className="text-[13px] font-semibold text-quiet">{subtitle}</span>}</div>
        <button type="button" aria-label="Close" onClick={onClose} className="flex h-9 w-9 flex-none items-center justify-center rounded-full border-0 bg-card text-ink"><CloseIcon /></button>
      </div>
      {multiple && staged.length > 0 && (
        <div className="sticky -top-3 z-20 -mx-5 -mt-1 border-b border-line bg-white px-5 py-2.5">
          <div className="flex items-center gap-2 overflow-x-auto overscroll-x-contain">
            <span className="flex-none text-xs font-extrabold text-quiet">Picked</span>
            {staged.map((a) => (
              <span key={a.key} className="added-pop flex flex-none items-center gap-1.5 rounded-full py-1 pl-2.5 pr-1 text-xs font-extrabold text-ink" style={{ background: COLOUR[a.colour][0] }}>
                {a.name}
                <button type="button" onClick={() => unstage(a.key)} aria-label={`Take ${a.name} out`}
                  className="flex h-5 w-5 items-center justify-center rounded-full border-0 bg-white/70 text-ink"><CloseIcon size={9} /></button>
              </span>
            ))}
          </div>
        </div>
      )}
      <Segmented label="Add from" value={tab} onChange={setTab} options={[["suggestions", "Suggestions"], ["new", "New task"], ["oneoff", "One-off"]]} />
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}

      {tab === "suggestions" && (
        <>
          {recs.length === 0 && <span className="text-sm font-semibold text-quiet">No tasks yet. Add one under New task.</span>}
          {open.length > 0 && !preferGroup && <EnergyPicker value={energy} onChange={setEnergy} />}
          {open.length > 0 && !preferGroup && (
            <TopOptions title={`Suggested for a ${energy} day`} recs={suggestFor(open, energy)}
              groups={groups} settings={settings} onPick={pickRec} added={stagedKeys} selectable={multiple} />
          )}
          {open.length > 0 && <span className="-mb-1 mt-1 text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">All your tasks</span>}
          <HabitBrowser recs={open} groups={groups} settings={settings} preferGroup={preferGroup} onPick={pickRec} added={stagedKeys} selectable={multiple} pinSearch={false} startFolded />
        </>
      )}
      {tab === "new" && <NewTaskForm groups={groups} settings={settings} busy={busy} submitLabel={multiple ? "Add to today" : "Swap it in"} onCreate={async (t) => {
        onTaskCreated(t);
        if (!multiple) { await pick({ key: t.id, name: t.name, item: { taskId: t.id }, colour: colourOf(t.groupId) }); return; }
        // A last-minute task goes straight in (with anything already picked) and closes: no second confirm
        setBusy(true); setError("");
        try {
          for (const x of staged) await onPick(x.item);
          await onPick({ taskId: t.id });
          onAddedOne?.({ name: t.name, date: null });
          onClose();
        } catch (e) { setError((e as Error).message); setBusy(false); }
      }} />}
      {tab === "oneoff" && (
        <OneOffForm today={today} busy={busy} onAdd={async (name, level, date) => {
          // A one-off goes straight in (with anything already picked) and closes: no second confirm
          setBusy(true); setError("");
          try {
            for (const x of staged) await onPick(x.item);
            if (date) await api.scheduleOneOff(name, level, date);
            else await onPick({ oneOff: { name, level } });
            onAddedOne?.({ name, date });
            onClose();
          } catch (e) { setError((e as Error).message); setBusy(false); }
        }} />
      )}

      {multiple && tab === "suggestions" && (
        <div className="sticky -bottom-8 z-20 -mx-5 mt-auto border-t border-line bg-white px-5 pb-8 pt-3">
          <PrimaryButton disabled={!staged.length || busy} onClick={confirm}>
            {busy ? "Adding…" : staged.length ? `Add ${staged.length} to today` : "Pick something to add"}
          </PrimaryButton>
        </div>
      )}
    </Sheet>
  );
}

export const dayLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short" });

/** A one-off: just for today, or scheduled for a later day so it's in that morning's pack */
function OneOffForm({ today, onAdd, busy }: { today: string; onAdd: (name: string, level: Level, date: string | null) => Promise<void>; busy: boolean }) {
  const [name, setName] = useState("");
  const [level, setLevel] = useState<Level>(0);
  const tomorrow = addDays(today, 1);
  const [when, setWhen] = useState<"today" | "tomorrow" | "pick">("today");
  const [picked, setPicked] = useState(addDays(today, 2));
  const [coming, setComing] = useState<ScheduledOneOff[] | null>(null);
  useEffect(() => { api.scheduled().then(setComing).catch(() => setComing([])); }, []);
  const date = when === "today" ? null : when === "tomorrow" ? tomorrow : picked;
  const submit = async () => {
    const n = name.trim();
    if (!n || (date !== null && !(date > today))) return;
    await onAdd(n, level, date);
  };
  return (
    <div className="flex flex-1 flex-col gap-4">
      <form className="flex flex-1 flex-col gap-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="flex flex-col gap-2">
          <span className="text-lg font-extrabold">A one-off</span>
          <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. buy cat treats" maxLength={80} />
          <span className="text-xs font-semibold text-quiet">One-offs don't repeat and always earn points, even for jobs around the house.</span>
        </label>
        <span className="text-lg font-extrabold">When?</span>
        <div className="flex flex-wrap items-center gap-2">
          <Chip on={when === "today"} onClick={() => setWhen("today")}>Today</Chip>
          <Chip on={when === "tomorrow"} onClick={() => setWhen("tomorrow")}>Tomorrow</Chip>
          <Chip on={when === "pick"} onClick={() => setWhen("pick")}>Pick a day</Chip>
          {when === "pick" && (
            <input type="date" min={addDays(today, 1)} value={picked} onChange={(e) => setPicked(e.target.value)} aria-label="Day for this one-off"
              className="rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-base font-extrabold text-ink" />
          )}
        </div>
        <span className="text-lg font-extrabold">How hard is it?</span>
        <LevelGrid value={level} onChange={setLevel} colour="social" />
        {coming && coming.length > 0 && (
          <section className="flex flex-col gap-2" aria-label="Coming up">
            <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Coming up</span>
            {coming.map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-2xl bg-card px-3 py-2">
                <Pill level={c.level} colour="social" width={40} />
                <span className="flex flex-1 flex-col"><span className="text-sm font-extrabold">{c.name}</span><span className="text-xs font-semibold text-quiet">{c.date === tomorrow ? "Tomorrow" : dayLabel(c.date)}</span></span>
                <TextButton quiet onClick={() => api.cancelScheduled(c.id).then(setComing).catch(() => {})}>Cancel</TextButton>
              </div>
            ))}
          </section>
        )}
        {/* One button, always at the bottom of the pop-up */}
        <div className="sticky -bottom-8 z-20 -mx-5 mt-auto border-t border-line bg-white px-5 pb-8 pt-3">
          <PrimaryButton type="submit" disabled={!name.trim() || busy || (date !== null && !(date > today))}>
            {busy ? "Adding…" : date ? `Schedule for ${dayLabel(date)}` : "Add to today"}
          </PrimaryButton>
        </div>
      </form>
    </div>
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
      const t = await api.createTask({ side: group.side, groupId, name: name.trim(), level, frequency, preferredDay: !takesDay(frequency) ? null : day });
      await onCreate(t);
      setName("");
    } catch (e) { setError((e as Error).message); }
  };
  return (
    <form className="flex flex-1 flex-col gap-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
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
      <FrequencyPicker small={false} value={frequency} onChange={setFrequency} day={day} onDay={setDay} />
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      {/* One button, always at the bottom of the pop-up */}
      <div className="sticky -bottom-8 z-20 -mx-5 mt-auto border-t border-line bg-white px-5 pb-8 pt-3">
        <PrimaryButton type="submit" disabled={!name.trim() || busy}>{busy ? "Adding…" : submitLabel}</PrimaryButton>
      </div>
    </form>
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
  const [usualDays, setUsualDays] = useState<Weekday[]>(task.usualDays ?? []);
  const [usualTough, setUsualTough] = useState(!!task.usualTough);
  const [error, setError] = useState("");
  const sameSide = groups.filter((g) => g.side === task.side && !g.archived);
  const habit = groups.find((g) => g.id === groupId);
  const colour = habit?.colour ?? "organising";
  const save = async (patch: Partial<Task>) => {
    try { onSaved(await api.updateTask(task.id, patch)); onClose(); } catch (e) { setError((e as Error).message); }
  };
  return (
    <Sheet title="Edit task" onClose={onClose} tall>
      <SheetHeader title="Edit task" onClose={onClose}
        eyebrow={habit && <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.06em] text-quiet"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOUR[habit.colour][1] }} />{habit.name}</span>} />
      <label className="flex flex-col gap-2"><span className="text-lg font-extrabold">Task</span>
        <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label>
      <span className="text-lg font-extrabold">Difficulty</span>
      <LevelGrid value={level} onChange={setLevel} colour={colour} />
      <span className="text-lg font-extrabold">How often</span>
      <FrequencyPicker small={false} value={frequency} onChange={setFrequency} day={day} onDay={setDay} />
      {sameSide.length > 1 && (
        <>
          <span className="text-lg font-extrabold">Habit</span>
          <div className="flex flex-wrap gap-2">{sameSide.map((g) => <Chip key={g.id} on={g.id === groupId} colour={g.colour} onClick={() => setGroupId(g.id)}>{g.name}</Chip>)}</div>
        </>
      )}
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3.5">
        <span className="flex flex-col"><span className="text-[15px] font-extrabold">Repeatable</span><span className="text-xs font-medium text-quiet">Pops straight back up, to do more than once a day</span></span>
        <Switch on={repeatable} onChange={setRepeatable} label="Repeatable" />
      </div>
      <UsualsField days={usualDays} tough={usualTough} onChange={(d, t) => { setUsualDays(d); setUsualTough(t); }} />
      <span className="text-xs font-semibold leading-relaxed text-quiet">Changes count from your next pop. Past pops keep what they earned.</span>
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      <BottomBar>
        <PrimaryButton disabled={!name.trim()} onClick={() => save({ name: name.trim(), level, frequency, preferredDay: !takesDay(frequency) ? null : day, groupId, repeatable, usualDays, usualTough })}>Save changes</PrimaryButton>
        <button type="button" onClick={() => save({ archived: true })} className="border-0 bg-transparent p-2 text-[13px] font-extrabold text-[#C4363B]">Remove this task</button>
      </BottomBar>
    </Sheet>
  );
}
