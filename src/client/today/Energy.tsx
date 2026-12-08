import { useState } from "react";
import type { Recommendation, TodayView } from "../../shared/model.ts";
import { api } from "../api.ts";
import { ENERGY_COUNT } from "../../shared/rules.ts";

export type Energy = keyof typeof ENERGY_COUNT;

const KEY = "yoku.energy";

/** Today's mood, remembered on this device so the morning choice carries into Add and back again. */
export function useEnergy(date: string, saved?: Energy | null, onDay?: (t: TodayView) => void): [Energy, (e: Energy) => void] {
  const [energy, setEnergy] = useState<Energy>(() => {
    if (saved) return saved;
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || "null") as { date: string; energy: Energy } | null;
      if (v?.date === date && v.energy in ENERGY_COUNT) return v.energy;
    } catch { /* storage unavailable */ }
    return "steady";
  });
  const set = (e: Energy) => {
    setEnergy(e);
    try { localStorage.setItem(KEY, JSON.stringify({ date, energy: e })); } catch { /* storage unavailable */ }
    // Kept with the day too, for Sunday's look back at the week
    api.setEnergy(e).then((t) => onDay?.(t)).catch(() => {});
  };
  return [energy, set];
}

/**
 * Best suggestions for how you feel: more of them on a bright day, fewer on a low one.
 * On a low day easy tasks come first, so the short list is gentle.
 */
export function suggestFor(recs: Recommendation[], energy: Energy): Recommendation[] {
  const sorted = [...recs].sort((a, b) => energy === "low" ? a.task.level - b.task.level || b.rank - a.rank : b.rank - a.rank);
  return sorted.slice(0, ENERGY_COUNT[energy]);
}

export function EnergyPicker({ value, onChange }: { value: Energy; onChange: (e: Energy) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-extrabold">How are you feeling?</span>
      <div role="radiogroup" aria-label="Energy" className="flex rounded-[14px] bg-chip p-1">
        {([["low", "Low"], ["steady", "Steady"], ["bright", "Bright"]] as const).map(([k, t]) => (
          <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}
            className={`flex-1 rounded-[11px] border-0 p-2.5 text-sm ${value === k ? "bg-white font-extrabold shadow-[0_1px_3px_rgba(30,27,46,0.12)]" : "bg-transparent font-bold text-quiet"}`}>{t}</button>
        ))}
      </div>
    </div>
  );
}
