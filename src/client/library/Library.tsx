import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LEVELS, type Group, type GroupStats, type Level, type Me, type Settings, type Side, type Task } from "../../shared/model.ts";
import { earnsText, takesDay } from "../../shared/rules.ts";
import { UsualsField } from "../components/UsualsField.tsx";
import { UsualsSheet } from "../components/UsualsSheet.tsx";
import { api, peek, remember } from "../api.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { Chip, PrimaryButton, TextButton, CloseIcon, PlusIcon } from "../components/ui.tsx";
import { revealOnFocus, useLockedPage, useSlideDownOnClose, useVisibleArea } from "../components/viewport.ts";
import {
  DAY_KIND, DAYS, FREQ_LABEL, FrequencyPicker, habitColour, HOUSEHOLD_COPY, ideasForSide, LevelPicker, PERSONAL_COPY, TaskComposer, tidy,
  type SideCopy,
} from "../screens/Onboarding.tsx";
import { valueText } from "../today/Options.tsx";

// The Library works like setup: one page with your personal and household habits as cards,
// and tapping one opens the same pop-up to rename it and add, tune or archive its tasks.

const SECTION: Record<Side, { bg: string; strong: string; title: string; sub: string }> = {
  personal: { bg: "#EEEAFF", strong: "#7B68D9", title: "Personal habits", sub: "Earns points" },
  household: { bg: "#FFEADC", strong: "#E98A57", title: "Household habits", sub: "Your jobs at home" },
};
const copyFor = (side: Side): SideCopy => (side === "household" ? HOUSEHOLD_COPY : PERSONAL_COPY);
const word = (side: Side) => (side === "personal" ? "habit" : "area");

type Open = { kind: "group"; id: string } | { kind: "new"; side: Side; name: string };

/** Your habits, personal and household, and every task in them */
export function Library({ me, nav }: { me: Me; nav: ReactNode }) {
  const s = me.settings;
  const sides = (["personal", "household"] as Side[]).filter((k) => (k === "personal" ? s.personalOn : s.householdOn));
  // Open with what was on screen last time; fresh copies load straight after
  const [groups, setGroups] = useState<Group[]>(() => peek<Group[]>("/groups") ?? []);
  const [tasks, setTasks] = useState<Task[]>(() => peek<Task[]>("/tasks") ?? []);
  const [stats, setStats] = useState<Record<string, GroupStats>>(() => peek<Record<string, GroupStats>>("/stats/groups") ?? {});
  useEffect(() => { remember("/groups", groups); }, [groups]);
  useEffect(() => { remember("/tasks", tasks); }, [tasks]);
  const [open, setOpen] = useState<Open | null>(null);
  const [usualsOpen, setUsualsOpen] = useState(false);
  const [showArchived, setShowArchived] = useState<Side | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [g, t, st] = await Promise.all([api.groups(), api.tasks(), api.groupStats()]);
      setGroups(g); setTasks(t); setStats(st);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const group = open?.kind === "group" ? groups.find((g) => g.id === open.id) : undefined;

  return (
    <main className="mx-auto flex min-h-full max-w-[560px] flex-col gap-5 px-5 pb-32 pt-8 lg:max-w-[960px] lg:px-10 lg:pb-12 lg:pt-10">
      <h1 className="m-0 text-[36px] font-extrabold leading-none tracking-[-0.02em]">Library</h1>
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      {tasks.some((t) => !t.archived) && (() => {
        const usuals = tasks.filter((t) => !t.archived && t.usualDays?.length);
        return (
          <button type="button" onClick={() => setUsualsOpen(true)} className="flex items-center gap-3 rounded-[22px] border-0 bg-[#EEEAFF] p-4 text-left text-ink">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[17px] font-extrabold">Your usuals</span>
              <span className="truncate text-[13px] font-semibold text-[#5B4BA8]">{usuals.length ? `${usuals.length} in your morning pick: ${usuals.map((t) => t.name).join(", ")}` : "Tasks already in your morning pick, on the days you choose"}</span>
            </span>
            <span className="flex-none rounded-full bg-ink px-3.5 py-2 text-[13px] font-extrabold text-white">{usuals.length ? "Edit" : "Set up"}</span>
          </button>
        );
      })()}
      {usualsOpen && <UsualsSheet tasks={tasks} groups={groups} onClose={() => setUsualsOpen(false)} onChanged={(t) => setTasks((all) => all.map((x) => (x.id === t.id ? t : x)))} />}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start">
        {sides.map((side) => {
          const sec = SECTION[side];
          const mine = groups.filter((g) => g.side === side).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          const active = mine.filter((g) => !g.archived);
          const archived = mine.filter((g) => g.archived);
          return (
            <section key={side} aria-label={sec.title} className="flex flex-col gap-3 rounded-[26px] p-4" style={{ background: sec.bg }}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-1">
                <h2 className="m-0 text-xl font-extrabold">{sec.title}</h2>
                <span className="text-xs font-extrabold uppercase tracking-[0.06em]" style={{ color: sec.strong }}>{side === "household" ? `${sec.sub} · ${earnsText("household", s)}` : s.split ? `Earns ${earnsText("personal", s)}` : sec.sub}</span>
              </div>
              {active.map((g) => {
                const list = tasks.filter((t) => t.groupId === g.id && !t.archived);
                const st = stats[g.id];
                return (
                  <button key={g.id} type="button" onClick={() => setOpen({ kind: "group", id: g.id })}
                    className="flex flex-col gap-2.5 rounded-[20px] border-0 bg-white p-4 text-left text-ink">
                    <span className="flex w-full items-center gap-2.5">
                      <span className="h-4 w-4 flex-none rounded-full" style={{ background: COLOUR[g.colour][1] }} />
                      <span className="flex-1 text-[17px] font-extrabold">{g.name}</span>
                      <span className="text-xs font-extrabold text-quiet">{list.length} task{list.length === 1 ? "" : "s"} ›</span>
                    </span>
                    {list.length > 0 && <span className="flex flex-wrap gap-1">{list.slice(0, 10).map((t) => <Pill key={t.id} level={t.level} colour={g.colour} width={38} />)}</span>}
                    <span className="text-xs font-semibold text-quiet">
                      {st?.pops ? `Popped ${st.pops} time${st.pops === 1 ? "" : "s"} in the last 30 days` : "Nothing popped in the last 30 days"}
                    </span>
                  </button>
                );
              })}
              <button type="button" onClick={() => setOpen({ kind: "new", side, name: "" })}
                className="flex items-center justify-center gap-2 rounded-[20px] border-2 border-dashed bg-white/50 px-4 py-4 text-[15px] font-extrabold text-ink"
                style={{ borderColor: sec.strong }}>
                <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ background: sec.strong }}><PlusIcon size={13} /></span>
                New {side === "personal" ? "habit" : "household area"}
              </button>
              {archived.length > 0 && (
                <div className="flex flex-col gap-2 px-1">
                  <TextButton quiet onClick={() => setShowArchived(showArchived === side ? null : side)}>Archived ({archived.length}) {showArchived === side ? "▴" : "▾"}</TextButton>
                  {showArchived === side && archived.map((g) => (
                    <div key={g.id} className="flex items-center justify-between rounded-[16px] bg-white/70 px-4 py-3">
                      <span className="flex items-center gap-2.5 text-[15px] font-extrabold text-quiet">
                        <span className="h-3 w-3 rounded-full" style={{ background: COLOUR[g.colour][1] }} />{g.name}
                      </span>
                      <TextButton onClick={async () => { await api.updateGroup(g.id, { archived: false }); load(); }}>Restore</TextButton>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {open && (group || open.kind === "new") && (
        <HabitPopup key={open.kind === "group" ? open.id : `new-${open.side}`} settings={s} group={group} newSide={open.kind === "new" ? open.side : undefined}
          groups={groups} tasks={tasks} stats={group ? stats[group.id] : undefined}
          onCreated={(g) => { setGroups([...groups, g]); setOpen({ kind: "group", id: g.id }); }}
          onChanged={load} onClose={() => { setOpen(null); load(); }} />
      )}
      {nav}
    </main>
  );
}

/** One habit in a pop-up, saved as you go: name, tasks to add or tune, ideas, and archiving */
function HabitPopup({ settings, group, newSide, groups, tasks, stats, onCreated, onChanged, onClose }: {
  settings: Settings; group?: Group; newSide?: Side; groups: Group[]; tasks: Task[]; stats?: GroupStats;
  onCreated: (g: Group) => void; onChanged: () => void; onClose: () => void;
}) {
  const side = group?.side ?? newSide ?? "personal";
  const copy = copyFor(side);
  const area = useVisibleArea();
  const popup = useRef<HTMLDivElement>(null);
  useSlideDownOnClose(popup);
  useLockedPage();
  const [name, setName] = useState(group?.name ?? "");
  const [editing, setEditing] = useState<string | null>(null);
  // The last task removed, for a few seconds, so it can be undone
  const [removed, setRemoved] = useState<Task | null>(null);
  useEffect(() => { if (!removed) return; const t = window.setTimeout(() => setRemoved(null), 6000); return () => window.clearTimeout(t); }, [removed]);
  const [busy, setBusy] = useState(false);
  // Starting a habit fresh: ask first, then archive every task and invite new ones
  const [freshAsk, setFreshAsk] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState("");
  const others = groups.filter((g) => g.side === side && g.id !== group?.id);
  const colour = group?.colour ?? habitColour(side, name, others.filter((g) => !g.archived).map((g) => g.colour));
  const [bg, deep] = COLOUR[colour];
  const list = group ? tasks.filter((t) => t.groupId === group.id) : [];
  const active = list.filter((t) => !t.archived);
  const archived = list.filter((t) => t.archived);
  const clean = tidy(name, 40);
  const clash = !!clean && others.some((g) => !g.archived && g.name.toLowerCase() === clean.toLowerCase());
  const ideas = clean ? ideasForSide(side, clean).filter((i) => !active.some((t) => t.name.toLowerCase() === i.name.toLowerCase())).slice(0, 6).sort((a, b) => a.level - b.level) : [];

  const run = async (fn: () => Promise<unknown>) => {
    setError(""); setBusy(true);
    try { await fn(); onChanged(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const startFresh = () => run(async () => {
    if (!group) return;
    await Promise.all(active.map((t) => api.updateTask(t.id, { archived: true })));
    setFreshAsk(false); setFresh(true); setEditing(null); setRemoved(null);
    window.setTimeout(() => (document.querySelector(`[aria-label="A small task for ${group.name}"]`) as HTMLInputElement | null)?.focus(), 350);
  });
  const remove = (t: Task) => { setEditing(null); setRemoved(t); run(() => api.updateTask(t.id, { archived: true })); };
  const create = () => run(async () => {
    if (!clean || clash) return;
    onCreated(await api.createGroup({ side, name: clean.charAt(0).toUpperCase() + clean.slice(1), colour }));
  });
  const rename = () => {
    if (!group || !clean || clash || clean === group.name) { if (group && (!clean || clash)) setName(group.name); return; }
    run(() => api.updateGroup(group.id, { name: clean }));
  };

  return (
    <div ref={popup} className="fixed inset-x-0 z-40" style={{ top: area.top, height: area.height }} role="dialog" aria-modal="true" aria-label={group?.name ?? `New ${side} ${word(side)}`}>
      <div className="sheet-scrim fade-in absolute inset-0 bg-ink/35" onClick={onClose} />
      <div className="sheet-panel ob-sheet-in absolute inset-x-0 bottom-0 mx-auto flex max-w-[480px] flex-col overflow-hidden rounded-t-[30px] bg-white"
        style={{ top: area.keyboard ? 6 : "max(20px, env(safe-area-inset-top))" }}>
        <div className="flex-1 overflow-y-auto overscroll-contain" onFocus={revealOnFocus}>
          <div className="flex flex-col gap-2 px-5 pb-9 pt-4 transition-colors duration-300" style={{ background: bg }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-[0.08em] text-ink/60">{group ? `Your ${side} ${word(side)}` : `New ${side} ${word(side)}`}</span>
              <button type="button" aria-label="Close" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full border-0 bg-white/60 text-lg font-extrabold text-ink"><CloseIcon /></button>
            </div>
            <input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} onBlur={group ? rename : undefined}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (group) (e.target as HTMLInputElement).blur(); else create(); } }}
              placeholder={copy.pickExample.replace(/^e\.g\. /, "")} aria-label={side === "personal" ? "Habit" : "Area of the house"} maxLength={40}
              autoComplete="off" autoCorrect="on" spellCheck autoCapitalize="sentences" enterKeyHint="done"
              className="w-full border-0 border-b-2 bg-transparent pb-1 text-[30px] font-extrabold tracking-[-0.02em] text-ink outline-none placeholder:text-ink/30"
              style={{ borderColor: deep }} />
            {clash && <span className="text-xs font-bold text-ink/70">You already have one with that name</span>}
            {!group && !clean && (
              <div className="flex flex-wrap gap-2 pt-1">
                {copy.starters.filter((st) => !others.some((g) => g.name === st)).map((st) => (
                  <button key={st} type="button" onClick={() => setName(st)} className="rounded-full border-0 bg-white/70 px-3 py-1.5 text-[13px] font-extrabold text-ink">{st}</button>
                ))}
              </div>
            )}
            {group && (
              <div className="grid grid-cols-3 gap-2 pt-2">
                {[
                  [String(stats?.pops ?? 0), "pops, 30 days"],
                  [String(stats?.points ?? 0), "points, 30 days"],
                  [String(active.length), active.length === 1 ? "task" : "tasks"],
                ].map(([a, b]) => (
                  <div key={b} className="flex flex-col rounded-2xl bg-white/60 px-3 py-2"><span className="text-lg font-extrabold">{a}</span><span className="text-[11px] font-bold text-ink/60">{b}</span></div>
                ))}
              </div>
            )}
          </div>

          <div className="-mt-5 flex flex-col gap-4 rounded-t-[24px] bg-white px-5 pb-6 pt-5">
            {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
            {!group ? (
              <span className="text-sm font-semibold leading-relaxed text-quiet">{copy.pickSub}</span>
            ) : (
              <>
                <span className="flex gap-2 rounded-xl bg-card px-3 py-2.5 text-xs font-semibold leading-relaxed text-quiet">
                  <span aria-hidden="true" className="font-extrabold text-ink">↻</span>
                  <span>Tasks stay here, ready to add to any day. For something you'll only do once, use <b className="text-ink">+ One-off</b> on Today instead.</span>
                </span>
                {fresh && active.length === 0 ? (
                  <div className="flex flex-col gap-1 rounded-2xl px-4 py-3" style={{ background: bg }}>
                    <span className="text-[15px] font-extrabold">A fresh start for {group.name}</span>
                    <span className="text-[13px] font-semibold leading-snug text-ink/70">
                      {side === "personal" ? "Add the tasks you want now: something easy for rough days, and something bigger for good ones." : "Add the jobs you do now."} Your old tasks are kept under Archived tasks, so nothing's lost.
                    </span>
                  </div>
                ) : active.length === 0 && <span className="text-sm font-semibold text-quiet">No tasks yet. Add one below.</span>}
                {removed && (
                  <div className="fade-in flex items-center justify-between rounded-xl bg-ink px-3 py-2 text-white">
                    <span className="text-[13px] font-bold">Removed “{removed.name}”</span>
                    <button type="button" onClick={() => { const t = removed; setRemoved(null); run(() => api.updateTask(t.id, { archived: false })); }}
                      className="border-0 bg-transparent text-[13px] font-extrabold text-white underline">Undo</button>
                  </div>
                )}
                {active.length > 0 && <span className="-mb-2 text-[11px] font-bold text-quiet">Tap a task to change it, or swipe it left to remove it.</span>}
                {active.map((t) => (
                  <Swipeable key={t.id} disabled={editing === t.id} onRemove={() => remove(t)}>
                    <TaskRow task={t} colour={colour} side={side} settings={settings} open={editing === t.id}
                      groups={groups.filter((g) => g.side === side && !g.archived)}
                      onToggle={() => setEditing(editing === t.id ? null : t.id)}
                      onSave={(patch) => run(() => api.updateTask(t.id, patch))} onRemove={() => remove(t)} />
                  </Swipeable>
                ))}
                <TaskComposer button={COLOUR[colour][1]} copy={copy} habit={{ name: group.name, colour, steps: [] }} taken={(n) => active.some((t) => t.name.toLowerCase() === n.toLowerCase())}
                  onAdd={(st) => run(() => api.createTask({ side, groupId: group.id, name: st.name, level: st.level, frequency: st.frequency, preferredDay: st.preferredDay }))} />
                {ideas.length > 0 && (
                  <aside className="flex flex-col gap-2 rounded-[20px] border-[1.5px] border-dashed border-line px-4 py-3.5">
                    <span className="text-[13px] font-extrabold">Need some inspiration?</span>
                    <ul className="m-0 flex list-none flex-col gap-1 p-0">
                      {ideas.map((b) => (
                        <li key={b.name} className="flex items-center gap-2 text-[13px] font-semibold text-quiet">
                          <Pill level={b.level} colour={colour} width={26} />
                          <span className="italic">“{b.name}”</span>
                          {side === "personal" && <span className="ml-auto whitespace-nowrap text-[11px] font-bold not-italic text-quiet/80">{DAY_KIND[b.level]}</span>}
                        </li>
                      ))}
                    </ul>
                  </aside>
                )}
                {archived.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Archived tasks · {archived.length}</span>
                    {archived.map((t) => (
                      <div key={t.id} className="flex items-center gap-3 rounded-2xl bg-card px-3 py-2">
                        <Pill level={t.level} colour={colour} width={40} />
                        <span className="flex-1 text-sm font-extrabold text-quiet">{t.name}</span>
                        <TextButton onClick={() => run(() => api.updateTask(t.id, { archived: false }))}>Restore</TextButton>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {/* Hidden while typing or while a task is open, so the only Done on screen is the task's own */}
        {!area.keyboard && editing === null && (
          <div className="flex flex-col gap-2 border-t border-line bg-white px-5 pt-3" style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
            {group ? (
              <>
                {freshAsk ? (
                  <div className="flex flex-col gap-2 rounded-2xl bg-card p-3">
                    <span className="text-[13px] font-extrabold">Start {group.name} fresh?</span>
                    <span className="text-xs font-semibold leading-snug text-quiet">All {active.length} of its tasks move to Archived tasks, and you add new ones. Its history and earnings stay.</span>
                    <div className="flex items-center justify-between">
                      <TextButton quiet onClick={() => setFreshAsk(false)}>Cancel</TextButton>
                      <button type="button" disabled={busy} onClick={startFresh} className="rounded-full border-0 bg-ink px-4 py-2 text-[13px] font-extrabold text-white disabled:opacity-40">Start fresh</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <PrimaryButton onClick={onClose}>Back to Library</PrimaryButton>
                    <div className="flex items-center justify-between">
                      {active.length > 0 ? <TextButton quiet onClick={() => setFreshAsk(true)}>Start fresh</TextButton> : <span />}
                      <TextButton quiet onClick={() => run(() => api.updateGroup(group.id, { archived: true })).then(onClose)}>Archive this {word(side)}</TextButton>
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <PrimaryButton disabled={!clean || clash || busy} onClick={create}>{clean ? `Create ${clean}` : `Name your ${word(side)} first`}</PrimaryButton>
                <TextButton quiet onClick={onClose}>Cancel</TextButton>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Swipe a task left to reveal Remove. Sends it to the habit's archived tasks, where it can be restored */
function Swipeable({ disabled, onRemove, children }: { disabled: boolean; onRemove: () => void; children: ReactNode }) {
  const OPEN = -96;
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; horizontal: boolean | null } | null>(null);
  // A swipe ends with a tap event; this swallows it so the row doesn't open or snap shut
  const swiped = useRef(false);
  useEffect(() => { if (disabled) setX(0); }, [disabled]);
  return (
    <div className="relative overflow-hidden rounded-2xl">
      {x < 0 && (
        <button type="button" tabIndex={x === OPEN ? 0 : -1} aria-hidden={x !== OPEN} onClick={() => { setX(0); onRemove(); }}
          className="absolute inset-0 flex items-center justify-end rounded-2xl border-0 bg-[#E5484D] p-0 text-sm font-extrabold text-white"><span className="flex w-24 justify-center">Remove</span></button>
      )}
      <div className="relative touch-pan-y" style={{ transform: `translateX(${x}px)`, transition: dragging ? "none" : "transform .22s ease-out" }}
        onPointerDown={(e) => { if (disabled) return; swiped.current = false; start.current = { x: e.clientX, y: e.clientY, base: x, horizontal: null }; }}
        onPointerMove={(e) => {
          const st = start.current; if (!st) return;
          const dx = e.clientX - st.x, dy = e.clientY - st.y;
          if (st.horizontal === null && Math.abs(dx) + Math.abs(dy) > 8) st.horizontal = Math.abs(dx) > Math.abs(dy);
          if (!st.horizontal) return;
          swiped.current = true;
          setDragging(true);
          setX(Math.max(OPEN - 24, Math.min(0, st.base + dx)));
        }}
        onPointerUp={() => { const st = start.current; start.current = null; setDragging(false); if (st?.horizontal) setX((v) => (v < OPEN / 2 ? OPEN : 0)); }}
        onPointerCancel={() => { start.current = null; setDragging(false); setX((v) => (v < OPEN / 2 ? OPEN : 0)); }}
        onClickCapture={(e) => {
          if (swiped.current) { swiped.current = false; e.stopPropagation(); e.preventDefault(); return; }
          if (x !== 0) { e.stopPropagation(); e.preventDefault(); setX(0); }
        }}>
        {children}
      </div>
    </div>
  );
}

/** A task in the pop-up. Tap to open its settings; each change saves straight away */
function TaskRow({ task, colour, side, settings, open, groups, onToggle, onSave, onRemove }: {
  task: Task; colour: Group["colour"]; side: Side; settings: Settings; open: boolean; groups: Group[];
  onToggle: () => void; onSave: (patch: Partial<Task>) => Promise<void>; onRemove: () => void;
}) {
  const [name, setName] = useState(task.name);
  useEffect(() => { setName(task.name); }, [task.name]);
  return (
    <div className={`flex flex-col gap-3 rounded-2xl bg-card p-3 ${open ? "ring-[1.5px] ring-ink" : ""}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex items-center gap-2.5 border-0 bg-transparent p-0 text-left text-ink">
        <Pill level={task.level} colour={colour} width={52} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-[15px] font-extrabold">{task.name}{task.repeatable ? " ↻" : ""}
            {task.usualDays?.length ? <span className="rounded-full bg-[#EEEAFF] px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.04em] text-[#5B4BA8]">Usual</span> : null}</span>
          <span className="text-xs font-semibold text-quiet">
            {LEVELS[task.level]} · {valueText(task, settings)} · {FREQ_LABEL[task.frequency]}{task.preferredDay !== null ? ` · ${DAYS[task.preferredDay]}` : ""}
          </span>
        </span>
        <span className="text-xs font-extrabold text-quiet">{open ? "Close" : "Edit"}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-3">
          <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { const n = tidy(name, 80); if (n && n !== task.name) onSave({ name: n }); else setName(task.name); }}
            aria-label="Task" maxLength={80} autoComplete="off" autoCorrect="on"
            className="rounded-xl border-[1.5px] border-line bg-white px-3 py-2 text-base font-extrabold text-ink outline-none focus:border-ink" />
          <span className="text-[13px] font-extrabold">How hard is it?{side === "household" ? " Harder jobs earn more." : " Easy for rough days, harder for your best."}</span>
          <LevelPicker value={task.level} onChange={(l: Level) => onSave({ level: l })} colour={colour} />
          <span className="text-[13px] font-extrabold">How often?</span>
          <FrequencyPicker value={task.frequency} day={task.preferredDay}
            onChange={(f) => onSave({ frequency: f, preferredDay: !takesDay(f) ? null : task.preferredDay })}
            onDay={(d) => onSave({ preferredDay: d })} />
          {groups.length > 1 && (
            <>
              <span className="text-[13px] font-extrabold">Move to</span>
              <div className="flex flex-wrap gap-1.5">{groups.map((g) => <Chip key={g.id} small on={g.id === task.groupId} colour={g.colour} onClick={() => g.id !== task.groupId && onSave({ groupId: g.id })}>{g.name}</Chip>)}</div>
            </>
          )}
          <label className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5">
            <span className="flex flex-col"><span className="text-[13px] font-extrabold">More than once a day</span>
              <span className="text-xs font-medium text-quiet">Pops straight back up after you pop it</span></span>
            <input type="checkbox" checked={task.repeatable} onChange={(e) => onSave({ repeatable: e.target.checked })} className="h-6 w-6 accent-[#1E1B2E]" />
          </label>
          <UsualsField compact days={task.usualDays ?? []} tough={!!task.usualTough} onChange={(usualDays, usualTough) => onSave({ usualDays, usualTough })} />
          <div className="flex items-center justify-between">
            <TextButton quiet onClick={onRemove}>Remove task</TextButton>
            <button type="button" onClick={onToggle} className="rounded-full border-0 bg-ink px-4 py-2 text-[13px] font-extrabold text-white">Done</button>
          </div>
          <span className="text-xs font-semibold text-quiet">Changes count from your next pop. Past pops keep what they earned.</span>
        </div>
      )}
    </div>
  );
}
