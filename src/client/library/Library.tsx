import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { CHORE_BANK, ideasFor } from "../../shared/bank.ts";
import { COLOURS, LEVELS, type ColourKey, type Frequency, type Group, type GroupStats, type Level, type Me, type Side, type Task } from "../../shared/model.ts";
import { formatCents } from "../../shared/rules.ts";
import { api } from "../api.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Chip, Dot, FIELD, PrimaryButton, TextButton } from "../components/ui.tsx";
import { valueText } from "../today/Options.tsx";
import { EditTaskSheet, NewTaskForm } from "../today/Sheets.tsx";

const FREQ: Record<Frequency, string> = { daily: "Daily", weekly: "Weekly", fortnightly: "Fortnightly", monthly: "Monthly", adhoc: "Ad hoc" };

function Segmented({ value, onChange, options }: { value: Side; onChange: (s: Side) => void; options: [Side, string][] }) {
  return (
    <div role="tablist" aria-label="Show" className="flex rounded-[14px] bg-chip p-1">
      {options.map(([k, t]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
          className={`flex-1 rounded-[11px] border-0 p-2.5 text-sm ${value === k ? "bg-white font-extrabold shadow-[0_1px_3px_rgba(30,27,46,0.12)]" : "bg-transparent font-bold text-quiet"}`}>{t}</button>
      ))}
    </div>
  );
}

/** Your themes (personal) and categories (household), and every task in them */
export function Library({ me, nav }: { me: Me; nav: ReactNode }) {
  const s = me.settings;
  const sides: [Side, string][] = ([["personal", "Personal"], ["household", "Household"]] as [Side, string][]).filter(([k]) => (k === "personal" ? s.personalOn : s.householdOn));
  const [side, setSide] = useState<Side>(sides[0]?.[0] ?? "personal");
  const [groups, setGroups] = useState<Group[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<Record<string, GroupStats>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [newGroup, setNewGroup] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [g, t, st] = await Promise.all([api.groups(), api.tasks(), api.groupStats()]);
      setGroups(g); setTasks(t); setStats(st);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const group = groups.find((g) => g.id === open);
  if (group) return <GroupDetail me={me} group={group} groups={groups} tasks={tasks} stats={stats[group.id]} onBack={() => { setOpen(null); load(); }} onChanged={load} nav={nav} />;

  const mine = groups.filter((g) => g.side === side).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const active = mine.filter((g) => !g.archived);
  const archived = mine.filter((g) => g.archived);

  return (
    <main className="mx-auto flex min-h-full max-w-[560px] flex-col gap-3.5 px-5 pb-32 pt-8 lg:max-w-[960px] lg:px-10 lg:pb-12 lg:pt-10">
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="m-0 text-[36px] font-extrabold leading-none tracking-[-0.02em]">Library</h1>
        {sides.length > 1 && <div className="lg:w-[320px]"><Segmented value={side} onChange={setSide} options={sides} /></div>}
      </div>
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2">
      {active.map((g) => {
        const list = tasks.filter((t) => t.groupId === g.id && !t.archived);
        const st = stats[g.id];
        return (
          <button key={g.id} type="button" onClick={() => setOpen(g.id)} className="flex flex-col gap-2.5 rounded-[22px] border-0 bg-card p-4 text-left">
            <span className="flex w-full items-center justify-between">
              <span className="flex items-center gap-2.5"><Dot colour={g.colour} /><span className="text-[17px] font-extrabold">{g.name}</span></span>
              <span className="text-[13px] font-bold text-quiet">{list.length} task{list.length === 1 ? "" : "s"} ›</span>
            </span>
            {list.length > 0 && <span className="flex flex-wrap gap-1">{list.slice(0, 8).map((t) => <Pill key={t.id} level={t.level} colour={g.colour} width={44} />)}</span>}
            <span className="text-xs font-semibold text-quiet">
              {st?.pops ? `Popped ${st.pops} time${st.pops === 1 ? "" : "s"} in the last 30 days${side === "household" && st.cents ? ` · ${formatCents(st.cents)}` : ""}` : "Nothing popped in the last 30 days"}
            </span>
          </button>
        );
      })}
      <button type="button" onClick={() => setNewGroup(true)} className="rounded-[18px] border-[1.5px] border-dashed border-[#D9D6E2] bg-transparent p-3.5 text-sm font-extrabold lg:min-h-[120px] lg:rounded-[22px]">
        + New {side === "personal" ? "theme" : "category"}
      </button>
      </div>
      {active.length === 0 && <span className="text-sm font-semibold text-quiet">Nothing here yet.</span>}
      {archived.length > 0 && (
        <div className="flex flex-col gap-2 pt-2">
          <TextButton quiet onClick={() => setShowArchived(!showArchived)}>Archived ({archived.length}) {showArchived ? "▴" : "▾"}</TextButton>
          {showArchived && archived.map((g) => (
            <div key={g.id} className="flex items-center justify-between rounded-[18px] bg-card px-4 py-3">
              <span className="flex items-center gap-2.5 text-[15px] font-extrabold text-quiet"><Dot colour={g.colour} />{g.name}</span>
              <TextButton onClick={async () => { await api.updateGroup(g.id, { archived: false }); load(); }}>Restore</TextButton>
            </div>
          ))}
        </div>
      )}
      {newGroup && <NewGroupSheet side={side} used={active.map((g) => g.colour)} onClose={() => setNewGroup(false)} onCreated={(g) => { setNewGroup(false); load().then(() => setOpen(g.id)); }} />}
      {nav}
    </main>
  );
}

function NewGroupSheet({ side, used, onClose, onCreated }: { side: Side; used: ColourKey[]; onClose: () => void; onCreated: (g: Group) => void }) {
  const [name, setName] = useState("");
  const palette = side === "personal" ? COLOURS.slice(0, 6) : COLOURS.slice(6);
  const [colour, setColour] = useState<ColourKey>(palette.find((c) => !used.includes(c)) ?? palette[0]);
  const [error, setError] = useState("");
  const create = async () => {
    try { onCreated(await api.createGroup({ side, name: name.trim(), colour })); } catch (e) { setError((e as Error).message); }
  };
  const word = side === "personal" ? "theme" : "category";
  return (
    <Sheet title={`New ${word}`} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) create(); }}>
        <label className="flex flex-col gap-2"><span className="text-lg font-extrabold">{side === "personal" ? "What are you working on?" : "Name the category"}</span>
          <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} placeholder={side === "personal" ? "e.g. sleeping better" : "e.g. pool"} maxLength={40} /></label>
        <span className="text-lg font-extrabold">Colour</span>
        <div className="flex flex-wrap gap-2">{palette.map((c) => <Chip key={c} on={colour === c} colour={c} onClick={() => setColour(c)}>{c[0].toUpperCase() + c.slice(1)}</Chip>)}</div>
        {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
        <PrimaryButton type="submit" disabled={!name.trim()}>Create {word}</PrimaryButton>
      </form>
    </Sheet>
  );
}

function GroupDetail({ me, group, groups, tasks, stats, onBack, onChanged, nav }: {
  me: Me; group: Group; groups: Group[]; tasks: Task[]; stats?: GroupStats; onBack: () => void; onChanged: () => void; nav: ReactNode;
}) {
  const s = me.settings;
  const [editing, setEditing] = useState<Task | null>(null);
  const [adding, setAdding] = useState<{ name: string; level: Level; frequency: Frequency } | null | "blank">(null);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(group.name);
  const [error, setError] = useState("");
  const list = tasks.filter((t) => t.groupId === group.id);
  const active = list.filter((t) => !t.archived);
  const archived = list.filter((t) => t.archived);
  const household = group.side === "household";

  const ideas = useMemo(() => {
    const have = new Set(list.map((t) => t.name.toLowerCase()));
    const pool = household ? CHORE_BANK.filter((c) => c.category.toLowerCase() === group.name.toLowerCase()) : ideasFor(group.name);
    return pool.filter((i) => !have.has(i.name.toLowerCase())).slice(0, 10);
  }, [list, household, group.name, group.colour]);

  const run = async (fn: () => Promise<unknown>) => { setError(""); try { await fn(); onChanged(); } catch (e) { setError((e as Error).message); } };

  return (
    <main className="mx-auto flex min-h-full max-w-[560px] flex-col gap-3.5 px-5 pb-32 pt-8 lg:max-w-[720px] lg:px-10 lg:pb-12 lg:pt-10">
      <div className="flex items-center justify-between">
        <TextButton quiet onClick={onBack}>← Library</TextButton>
        {!renaming && <TextButton onClick={() => setRenaming(true)}>Rename</TextButton>}
      </div>
      {renaming ? (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => api.updateGroup(group.id, { name: name.trim() })).then(() => setRenaming(false)); }}>
          <input autoFocus className={`${FIELD} min-w-0 flex-1`} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Name" />
          <button type="submit" className="rounded-2xl border-0 bg-ink px-4 text-sm font-extrabold text-white">Save</button>
        </form>
      ) : (
        <h1 className="m-0 flex items-center gap-3 text-[32px] font-extrabold leading-tight tracking-[-0.02em]"><Dot colour={group.colour} size={16} />{group.name}</h1>
      )}
      <div className="grid grid-cols-3 gap-2">
        {[
          [String(stats?.pops ?? 0), "pops, 30 days"],
          [household ? formatCents(stats?.cents ?? 0) : String(stats?.points ?? 0), household ? "earned, 30 days" : "points, 30 days"],
          [String(active.length), active.length === 1 ? "task" : "tasks"],
        ].map(([a, b]) => (
          <div key={b} className="flex flex-col rounded-2xl bg-card p-3"><span className="text-xl font-extrabold">{a}</span><span className="text-[11px] font-bold text-quiet">{b}</span></div>
        ))}
      </div>
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}

      <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">{household ? "Chores" : "Steps"}</span>
      {active.length === 0 && <span className="text-sm font-semibold text-quiet">Nothing here yet. Add one below.</span>}
      {active.map((t) => (
        <button key={t.id} type="button" onClick={() => setEditing(t)} className="flex items-center gap-3 rounded-[18px] border-0 bg-card px-3.5 py-2.5 text-left">
          <Pill level={t.level} colour={group.colour} width={56} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-extrabold">{t.name}{t.repeatable ? " ↻" : ""}</span>
            <span className="text-xs font-semibold text-quiet">{LEVELS[t.level]} · {valueText(t, s)} · {FREQ[t.frequency]}</span>
          </span>
          <span className="text-[13px] font-bold text-quiet">Edit</span>
        </button>
      ))}
      <TextButton onClick={() => setAdding("blank")}>+ Add a {household ? "chore" : "step"}</TextButton>

      {ideas.length > 0 && (
        <>
          <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Ideas</span>
          <div className="flex flex-wrap gap-2">
            {ideas.map((i) => <Chip key={i.name} onClick={() => setAdding({ name: i.name, level: i.level, frequency: i.frequency })}>{i.name}</Chip>)}
          </div>
        </>
      )}

      {archived.length > 0 && (
        <>
          <span className="pt-2 text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Archived · {archived.length}</span>
          {archived.map((t) => (
            <div key={t.id} className="flex items-center gap-3 rounded-[18px] bg-card px-3.5 py-2.5">
              <Pill level={t.level} colour={group.colour} width={48} />
              <span className="flex-1 text-sm font-extrabold text-quiet">{t.name}</span>
              <TextButton onClick={() => run(() => api.updateTask(t.id, { archived: false }))}>Restore</TextButton>
            </div>
          ))}
        </>
      )}

      <div className="pt-4">
        <TextButton quiet onClick={() => run(() => api.updateGroup(group.id, { archived: true })).then(onBack)}>Archive this {household ? "category" : "theme"}</TextButton>
      </div>

      {editing && <EditTaskSheet task={editing} groups={groups} onClose={() => setEditing(null)} onSaved={() => onChanged()} />}
      {adding && (
        <Sheet title={`Add a ${household ? "chore" : "step"}`} onClose={() => setAdding(null)} tall>
          <NewTaskForm key={adding === "blank" ? "blank" : adding.name} groups={groups} settings={s} busy={false} groupId={group.id} submitLabel={`Add to ${group.name}`}
            initial={adding === "blank" ? undefined : adding}
            onCreate={async () => { setAdding(null); onChanged(); }} />
        </Sheet>
      )}
      {nav}
    </main>
  );
}
