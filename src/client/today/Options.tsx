import type { Group, Recommendation, Settings, Task } from "../../shared/model.ts";
import { LEVELS } from "../../shared/model.ts";
import { formatCents, POINTS } from "../../shared/rules.ts";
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
        <span className="text-xs font-semibold text-quiet">{LEVELS[task.level]} · {valueText(task, settings)}</span>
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

/** Options grouped under their theme or category, with the preferred group first */
export function GroupedOptions({ recs, groups, settings, preferGroup, onPick, added }: {
  recs: Recommendation[]; groups: Group[]; settings: Settings; preferGroup?: string | null; onPick: (r: Recommendation) => void; added?: Set<string>;
}) {
  const byGroup = new Map<string, Recommendation[]>();
  for (const r of recs) byGroup.set(r.task.groupId, [...(byGroup.get(r.task.groupId) || []), r]);
  const order = [...byGroup.entries()].sort(([a, ra], [b, rb]) =>
    Number(b === preferGroup) - Number(a === preferGroup) || Math.max(...rb.map((r) => r.rank)) - Math.max(...ra.map((r) => r.rank)));
  if (!order.length) return <span className="text-[13px] font-semibold text-quiet">Nothing else to add right now.</span>;
  return (
    <>
      {order.map(([gid, list]) => {
        const g = groups.find((x) => x.id === gid);
        return (
          <section key={gid} className="flex flex-col gap-2" aria-label={g?.name}>
            <h3 className="m-0 flex items-center gap-2 text-[15px] font-extrabold">
              {g && <Dot colour={g.colour} />}{g?.name ?? "Other"}
              {gid === preferGroup && <span className="text-xs font-bold text-quiet">Same theme</span>}
            </h3>
            {list.map((r) => <TaskOption key={r.task.id} task={r.task} group={g} settings={settings} onPick={() => onPick(r)} added={added?.has(r.task.id)} />)}
          </section>
        );
      })}
    </>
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
