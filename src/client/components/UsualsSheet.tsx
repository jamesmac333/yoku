// Your usuals: every task that's put in your morning pick for you, with a row of day buttons under each.
// "Every day" sets all seven. A day button switches that day on or off; when it's every day, a day button
// makes it just that day. Changes save straight away.
import { useState } from "react";
import type { ColourKey, Group, Task, Weekday } from "../../shared/model.ts";
import { api } from "../api.ts";
import { Pill } from "./Pill.tsx";
import { Sheet } from "./Sheet.tsx";
import { CloseIcon, PlusIcon, SheetHeader } from "./ui.tsx";
import { usualsText } from "./UsualsField.tsx";

const ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const LETTER: Record<Weekday, string> = { 0: "S", 1: "M", 2: "T", 3: "W", 4: "T", 5: "F", 6: "S" };
const NAME: Record<Weekday, string> = { 0: "Sunday", 1: "Monday", 2: "Tuesday", 3: "Wednesday", 4: "Thursday", 5: "Friday", 6: "Saturday" };
const ALL: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

export function UsualsSheet({ tasks, groups, onChanged, onClose }: {
  tasks: Task[]; groups: Group[]; onChanged: (t: Task) => void; onClose: () => void;
}) {
  const [error, setError] = useState("");
  const colourOf = (t: Task): ColourKey => groups.find((g) => g.id === t.groupId)?.colour ?? "fitness";
  const live = tasks.filter((t) => !t.archived);
  const usuals = live.filter((t) => t.usualDays?.length);
  const others = live.filter((t) => !t.usualDays?.length).sort((a, b) => a.name.localeCompare(b.name));

  const save = async (t: Task, patch: Partial<Task>) => {
    setError("");
    onChanged({ ...t, ...patch }); // show it straight away
    try { onChanged(await api.updateTask(t.id, patch)); }
    catch (e) { onChanged(t); setError((e as Error).message); }
  };
  const tapDay = (t: Task, d: Weekday) => {
    const days = t.usualDays ?? [];
    if (days.length === 7) return save(t, { usualDays: [d] });
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d];
    if (next.length) save(t, { usualDays: next.sort() as Weekday[] });
  };

  return (
    <Sheet title="Your usuals" onClose={onClose} tall>
      <SheetHeader title="Your usuals" sub="Already in your morning pick on these days" onClose={onClose} />
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      {usuals.length === 0 && (
        <p className="m-0 rounded-2xl bg-card px-4 py-3.5 text-sm font-semibold text-quiet">No usuals yet. Add one below and it'll be in your morning pick each day you choose.</p>
      )}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {usuals.map((t) => {
          const days = t.usualDays ?? [];
          const every = days.length === 7;
          return (
            <li key={t.id} className="flex flex-col gap-2 rounded-[18px] bg-card p-3">
              <span className="flex items-center gap-2.5">
                <Pill level={t.level} colour={colourOf(t)} width={34} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-extrabold">{t.name}</span>
                  <span className="text-xs font-semibold text-quiet">{usualsText(days).replace(/^on /, "").replace(/^\w/, (c) => c.toUpperCase())}{t.usualTough ? " · even on tough days" : ""}</span>
                </span>
                <button type="button" aria-pressed={!!t.usualTough} aria-label={`${t.name}: even on tough days`} onClick={() => save(t, { usualTough: !t.usualTough })}
                  className="flex h-9 w-9 flex-none items-center justify-center rounded-full border-0 bg-white text-[17px]" style={{ color: t.usualTough ? "#E0577A" : "#C9C4D6" }}>{t.usualTough ? "♥" : "♡"}</button>
                <button type="button" aria-label={`Stop ${t.name} being a usual`} onClick={() => save(t, { usualDays: [], usualTough: false })}
                  className="flex h-9 w-9 flex-none items-center justify-center rounded-full border-0 bg-white text-quiet"><CloseIcon /></button>
              </span>
              <span className="grid gap-1" style={{ gridTemplateColumns: "1.9fr repeat(7, minmax(0, 1fr))" }} role="group" aria-label={`${t.name} days`}>
                <button type="button" aria-pressed={every} onClick={() => save(t, { usualDays: ALL })}
                  className={`h-9 rounded-[11px] border-0 text-[12px] font-extrabold ${every ? "bg-ink text-white" : "bg-white text-ink"}`}>Every day</button>
                {ORDER.map((d) => {
                  const on = days.includes(d);
                  return (
                    <button key={d} type="button" aria-pressed={on} aria-label={NAME[d]} onClick={() => tapDay(t, d)}
                      className={`h-9 rounded-[11px] border-0 text-[13px] font-extrabold ${on && !every ? "bg-ink text-white" : every ? "bg-[#E9E6F2] text-ink" : "bg-white text-ink"}`}>{LETTER[d]}</button>
                  );
                })}
              </span>
            </li>
          );
        })}
      </ul>
      <span className="text-xs font-semibold text-quiet">♥ Even on tough days: stays in when you're feeling low.</span>
      {others.length > 0 && (
        <>
          <span className="mt-1 text-[15px] font-extrabold">Add a usual</span>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {others.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => save(t, { usualDays: ALL })} aria-label={`Add ${t.name} to your usuals`}
                  className="flex w-full items-center gap-2.5 rounded-[14px] border-0 bg-card px-3 py-2.5 text-left">
                  <Pill level={t.level} colour={colourOf(t)} width={30} />
                  <span className="flex-1 text-[14px] font-extrabold">{t.name}</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white"><PlusIcon size={11} /></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
