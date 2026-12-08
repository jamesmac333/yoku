// "Add it to your usuals?": a switch that, once on, shows which days the task is put in your morning pick for you,
// and whether it stays in on tough days.
import type { Weekday } from "../../shared/model.ts";
import { Switch } from "./ui.tsx";

const ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const LETTER: Record<Weekday, string> = { 0: "S", 1: "M", 2: "T", 3: "W", 4: "T", 5: "F", 6: "S" };
const NAME: Record<Weekday, string> = { 0: "Sun", 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat" };
const PRESETS: [string, Weekday[]][] = [["Every day", [0, 1, 2, 3, 4, 5, 6]], ["Weekdays", [1, 2, 3, 4, 5]], ["Weekends", [0, 6]]];
const same = (a: Weekday[], b: Weekday[]) => a.length === b.length && a.every((d) => b.includes(d));

/** "Ticked for you every day", "… on weekdays", "… on Mon, Wed" */
export function usualsText(days: Weekday[]): string {
  const preset = PRESETS.find(([, d]) => same(d, days));
  if (preset) return preset[0] === "Every day" ? "every day" : `on ${preset[0].toLowerCase()}`;
  return `on ${ORDER.filter((d) => days.includes(d)).map((d) => NAME[d]).join(", ")}`;
}

export function UsualsField({ days, tough, onChange, compact = false }: {
  days: Weekday[]; tough: boolean; onChange: (days: Weekday[], tough: boolean) => void; compact?: boolean;
}) {
  const on = days.length > 0;
  const preset = PRESETS.find(([, d]) => same(d, days))?.[0] ?? "Custom";
  const chip = (label: string, active: boolean, onClick: () => void) => (
    <button key={label} type="button" onClick={onClick} aria-pressed={active}
      className={`rounded-full border-0 px-3 py-1.5 text-[13px] font-extrabold ${active ? "bg-ink text-white" : "bg-[#F2F1F6] text-ink"}`}>{label}</button>
  );
  return (
    <div className={`flex flex-col gap-3 ${compact ? "rounded-xl bg-white px-3 py-2.5" : "rounded-2xl bg-card px-4 py-3.5"}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="flex flex-col">
          <span className={`${compact ? "text-[13px]" : "text-[15px]"} font-extrabold`}>Add it to your usuals?</span>
          <span className="text-xs font-medium text-quiet">{on ? `Ticked for you ${usualsText(days)}` : "Usuals come ticked in your morning pick"}</span>
        </span>
        <Switch on={on} onChange={(v) => onChange(v ? [0, 1, 2, 3, 4, 5, 6] : [], v ? tough : false)} label="Add it to your usuals" />
      </div>
      {on && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map(([label, d]) => chip(label, preset === label, () => onChange(d, tough)))}
            {chip("Custom", preset === "Custom", () => {})}
          </div>
          <div className="flex justify-between" role="group" aria-label="Usual days">
            {ORDER.map((d) => {
              const picked = days.includes(d);
              return (
                <button key={d} type="button" aria-pressed={picked} aria-label={NAME[d]}
                  onClick={() => { const next = picked ? days.filter((x) => x !== d) : [...days, d]; if (next.length) onChange(next, tough); }}
                  className={`h-9 w-9 rounded-full border-0 text-[13px] font-extrabold ${picked ? "bg-[#8A6FE0] text-white" : "bg-[#F2F1F6] text-ink"}`}>{LETTER[d]}</button>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
            <span className="flex flex-col"><span className="text-[14px] font-extrabold">Even on tough days</span>
              <span className="text-xs font-medium text-quiet">Stays ticked when you're feeling low</span></span>
            <Switch on={tough} onChange={(v) => onChange(days, v)} label="Even on tough days" />
          </div>
        </>
      )}
    </div>
  );
}
