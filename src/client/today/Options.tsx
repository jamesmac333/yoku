import type { Group, Recommendation, Settings, Side, Task } from "../../shared/model.ts";
import { useState } from "react";
import { LEVELS } from "../../shared/model.ts";
import { formatCents, frequencyLabel, POINTS } from "../../shared/rules.ts";
import { Pill } from "../components/Pill.tsx";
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

export function TaskOption({ task, group, settings, onPick, disabled, added }: {
  task: Task; group?: Group; settings: Settings; onPick: () => void; disabled?: boolean; added?: boolean;
}) {
  return (
    <button type="button" onClick={onPick} disabled={disabled || added} aria-pressed={added}
      className={`flex items-center gap-3 rounded-[18px] border-[1.5px] px-3.5 py-2.5 text-left transition-colors ${added ? "border-ink bg-white" : "border-transparent bg-card disabled:opacity-60"}`}>
      <Pill level={task.level} colour={group?.colour ?? "organising"} width={56} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-extrabold">{task.name}</span>
        <span className="text-xs font-semibold text-quiet">{LEVELS[task.level]} · {valueText(task, settings)} · {frequencyLabel(task.frequency)}</span>
      </span>
      {added ? (
        <span className="added-pop flex h-[34px] flex-none items-center gap-1 rounded-full bg-ink pl-2.5 pr-3 text-xs font-extrabold text-white">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.5 5.5 10.5 11.5 3.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Added
        </span>
      ) : (
        <span className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full border-[1.5px] border-line bg-white">
          <PlusIcon />
        </span>
      )}
      <span className="sr-only">{added ? `${task.name} added to today` : `Add ${task.name}`}</span>
    </button>
  );
}

/** The top few suggestions for one side (personal or household), best first */
export function TopOptions({ title, recs, groups, settings, onPick, added }: {
  title: string; recs: Recommendation[]; groups: Group[]; settings: Settings; onPick: (r: Recommendation) => void; added?: Set<string>;
}) {
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">{title}</span>
      {recs.length === 0 && <span className="text-[13px] font-semibold text-quiet">Nothing else here.</span>}
      {recs.map((r) => (
        <TaskOption key={r.task.id} task={r.task} group={groups.find((g) => g.id === r.task.groupId)} settings={settings} onPick={() => onPick(r)} added={added?.has(r.task.id)} />
      ))}
    </section>
  );
}

/**
 * Every task, grouped by habit like the Library: personal and household headings, each habit a row you open
 * to see its tasks. With a search, it shows matching tasks from every habit instead.
 */
export function HabitBrowser({ recs, groups, settings, preferGroup, onPick, added }: {
  recs: Recommendation[]; groups: Group[]; settings: Settings; preferGroup?: string | null; onPick: (r: Recommendation) => void; added?: Set<string>;
}) {
  const [query, setQuery] = useState("");
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(preferGroup ? [preferGroup] : []));
  const toggle = (id: string) => setOpenIds((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const q = query.trim().toLowerCase();
  const sides = (["personal", "household"] as Side[]).filter((k) => (k === "personal" ? settings.personalOn : settings.householdOn));
  const groupOf = (r: Recommendation) => groups.find((g) => g.id === r.task.groupId);
  return (
    <div className="flex flex-col gap-3">
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a task" aria-label="Find a task" autoComplete="off"
        className="rounded-2xl border-[1.5px] border-line bg-white px-4 py-3 text-base font-bold text-ink outline-none focus:border-ink" />
      {q ? (
        (() => {
          const found = recs.filter((r) => r.task.name.toLowerCase().includes(q) || (groupOf(r)?.name.toLowerCase().includes(q) ?? false));
          return found.length ? found.map((r) => (
            <div key={r.task.id} className="flex flex-col gap-1">
              <span className="flex items-center gap-1.5 text-[11px] font-extrabold text-quiet">{groupOf(r) && <Dot colour={groupOf(r)!.colour} />}{groupOf(r)?.name}</span>
              <TaskOption task={r.task} group={groupOf(r)} settings={settings} onPick={() => onPick(r)} added={added?.has(r.task.id)} />
            </div>
          )) : <span className="text-[13px] font-semibold text-quiet">No tasks match “{query.trim()}”.</span>;
        })()
      ) : sides.map((side) => {
        const mine = groups.filter((g) => g.side === side && !g.archived && recs.some((r) => r.task.groupId === g.id));
        if (!mine.length) return null;
        return (
          <section key={side} className="flex flex-col gap-2" aria-label={side === "personal" ? "Personal habits" : "Household habits"}>
            <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">{side === "personal" ? "Personal habits" : "Household habits"}</span>
            {mine.map((g) => {
              const list = recs.filter((r) => r.task.groupId === g.id);
              const due = list.filter((r) => r.due).length;
              const open = openIds.has(g.id);
              const picked = list.filter((r) => added?.has(r.task.id)).length;
              return (
                <div key={g.id} className={`flex flex-col gap-2 rounded-[20px] ${open ? "bg-card p-2" : ""}`}>
                  <button type="button" onClick={() => toggle(g.id)} aria-expanded={open}
                    className={`flex items-center gap-3 rounded-[16px] border-0 px-3.5 py-3 text-left text-ink ${open ? "bg-white" : "bg-card"}`}>
                    <Dot colour={g.colour} />
                    <span className="flex-1 text-[15px] font-extrabold">{g.name}</span>
                    <span className="text-xs font-bold text-quiet">
                      {list.length} task{list.length === 1 ? "" : "s"}{due ? ` · ${due} due` : ""}{picked ? ` · ${picked} added` : ""}
                    </span>
                    <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true" className={`flex-none transition-transform ${open ? "rotate-180" : ""}`}>
                      <path d="M2.5 5 7 9.5 11.5 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  {open && list.map((r) => <TaskOption key={r.task.id} task={r.task} group={g} settings={settings} onPick={() => onPick(r)} added={added?.has(r.task.id)} />)}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
