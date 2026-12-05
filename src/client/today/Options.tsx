import type { Group, Recommendation, Settings, Task } from "../../shared/model.ts";
import { useState } from "react";
import { LEVELS } from "../../shared/model.ts";
import { formatCents, frequencyLabel, POINTS } from "../../shared/rules.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { Dot } from "../components/ui.tsx";

/** What a task earns, as shown on suggestions: "20 pts" or "$4.50" */
export function valueText(task: Pick<Task, "side" | "level" | "priceCents">, settings: Pick<Settings, "pricesCents" | "choreRewards">): string {
  return task.side === "personal" || settings.choreRewards === "points" ? `${POINTS[task.level]} pts` : formatCents(task.priceCents ?? settings.pricesCents[task.level]);
}

/** A plus drawn as two lines, so it sits exactly in the middle of its circle */
export function PlusIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
      <path d="M7 1.5 V12.5 M1.5 7 H12.5" stroke="#1E1B2E" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function TaskOption({ task, group, settings, onPick, disabled, added, compact, selectable }: {
  task: Task; group?: Group; settings: Settings; onPick: () => void; disabled?: boolean; added?: boolean; compact?: boolean;
  /** Picks can be tapped again to take them back out */
  selectable?: boolean;
}) {
  return (
    <button type="button" onClick={onPick} disabled={disabled || (added && !selectable)} aria-pressed={added}
      className={`flex items-center gap-3 rounded-[18px] border-[1.5px] text-left transition-colors ${compact ? "px-3 py-1.5" : "px-3.5 py-2.5"} ${added ? "border-ink bg-white" : "border-transparent bg-card disabled:opacity-60"}`}>
      <Pill level={task.level} colour={group?.colour ?? "organising"} width={compact ? 42 : 56} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-extrabold">{task.name}</span>
        <span className="text-xs font-semibold text-quiet">{LEVELS[task.level]} · {valueText(task, settings)} · {frequencyLabel(task.frequency)}</span>
      </span>
      {added ? (
        <span className="added-pop flex h-[34px] flex-none items-center gap-1 rounded-full bg-ink pl-2.5 pr-3 text-xs font-extrabold text-white">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.5 5.5 10.5 11.5 3.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {selectable ? "Picked" : "Added"}
        </span>
      ) : (
        <span className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full border-[1.5px] border-line bg-white">
          <PlusIcon />
        </span>
      )}
      <span className="sr-only">{added ? (selectable ? `${task.name} picked. Tap to take it out` : `${task.name} added to today`) : `Add ${task.name}`}</span>
    </button>
  );
}

/** The top few suggestions for one side (personal or household), best first */
export function TopOptions({ title, recs, groups, settings, onPick, added, selectable }: {
  title: string; recs: Recommendation[]; groups: Group[]; settings: Settings; onPick: (r: Recommendation) => void; added?: Set<string>; selectable?: boolean;
}) {
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">{title}</span>
      {recs.length === 0 && <span className="text-[13px] font-semibold text-quiet">Nothing else here.</span>}
      {recs.map((r) => (
        <TaskOption key={r.task.id} task={r.task} group={groups.find((g) => g.id === r.task.groupId)} settings={settings} onPick={() => onPick(r)} added={added?.has(r.task.id)} selectable={selectable} />
      ))}
    </section>
  );
}

/**
 * Every task in one scroll, under habit headings (open to start; tap one to fold it), with a search that
 * stays at the top. Personal and household habits sit together; each task shows what it earns.
 */
export function HabitBrowser({ recs, groups, settings, preferGroup, onPick, added, pinSearch = true, selectable, startFolded = true }: {
  recs: Recommendation[]; groups: Group[]; settings: Settings; preferGroup?: string | null; onPick: (r: Recommendation) => void; added?: Set<string>;
  /** Keep the search at the top while scrolling (off inside the Add sheet, where the picked strip is pinned instead) */
  pinSearch?: boolean;
  selectable?: boolean;
  /** Habits start folded (the one being swapped from starts open) */
  startFolded?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(startFolded ? (preferGroup ? [preferGroup] : []) : groups.map((g) => g.id)));
  const toggle = (id: string) => setOpenIds((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const q = query.trim().toLowerCase();
  const groupOf = (r: Recommendation) => groups.find((g) => g.id === r.task.groupId);
  const habits = groups
    .filter((g) => !g.archived && recs.some((r) => r.task.groupId === g.id))
    .sort((a, b) => Number(b.id === preferGroup) - Number(a.id === preferGroup) || Number(a.side === "household") - Number(b.side === "household") || a.createdAt.localeCompare(b.createdAt));
  const allOpen = habits.length > 0 && habits.every((g) => openIds.has(g.id));
  return (
    <div className="flex flex-col gap-3">
      <div className={`${pinSearch ? "sticky top-0 z-10" : ""} -mx-1 flex gap-2 bg-white px-1 pb-1 pt-1`}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a task" aria-label="Find a task" autoComplete="off"
          className="min-w-0 flex-1 rounded-2xl border-[1.5px] border-line bg-white px-4 py-3 text-base font-bold text-ink outline-none focus:border-ink" />
        {!q && habits.length > 1 && (
          <button type="button" onClick={() => setOpenIds(allOpen ? new Set() : new Set(habits.map((g) => g.id)))}
            className="flex-none rounded-2xl border-0 bg-chip px-3.5 text-[13px] font-extrabold whitespace-nowrap text-ink">
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        )}
      </div>
      {q ? (
        (() => {
          const found = recs.filter((r) => r.task.name.toLowerCase().includes(q) || (groupOf(r)?.name.toLowerCase().includes(q) ?? false));
          return found.length ? found.map((r) => (
            <div key={r.task.id} className="flex flex-col gap-1">
              <span className="flex items-center gap-1.5 text-[11px] font-extrabold text-quiet">{groupOf(r) && <Dot colour={groupOf(r)!.colour} />}{groupOf(r)?.name}</span>
              <TaskOption compact task={r.task} group={groupOf(r)} settings={settings} onPick={() => onPick(r)} added={added?.has(r.task.id)} selectable={selectable} />
            </div>
          )) : <span className="text-[13px] font-semibold text-quiet">No tasks match “{query.trim()}”.</span>;
        })()
      ) : habits.map((g) => {
        const list = recs.filter((r) => r.task.groupId === g.id);
        const open = openIds.has(g.id);
        const picked = list.filter((r) => added?.has(r.task.id)).length;
        const [tint, deep] = COLOUR[g.colour];
        return (
          <section key={g.id} className="flex flex-col gap-1.5 rounded-[20px] transition-colors" aria-label={g.name}
            style={open ? { background: tint, padding: 8 } : undefined}>
            <button type="button" onClick={() => toggle(g.id)} aria-expanded={open}
              className="flex items-center gap-2.5 rounded-[16px] border-0 px-3.5 py-3 text-left text-ink"
              style={{ background: open ? "rgba(255,255,255,.55)" : tint }}>
              <span className="h-3.5 w-3.5 flex-none rounded-full" style={{ background: deep }} />
              <span className="flex-1 text-[15px] font-extrabold">{g.name}</span>
              <span className="text-xs font-bold text-ink/60">{list.length} task{list.length === 1 ? "" : "s"}{picked ? ` · ${picked} picked` : ""}</span>
              <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true" className={`flex-none transition-transform ${open ? "rotate-180" : ""}`}>
                <path d="M2.5 5 7 9.5 11.5 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {open && list.map((r) => (
              <div key={r.task.id} className="flex flex-col [&>button]:bg-white/80">
                <TaskOption compact task={r.task} group={g} settings={settings} onPick={() => onPick(r)} added={added?.has(r.task.id)} selectable={selectable} />
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
