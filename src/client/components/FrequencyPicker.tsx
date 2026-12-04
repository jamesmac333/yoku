import type { Frequency, Weekday } from "../../shared/model.ts";
import { frequencyLabel, takesDay } from "../../shared/rules.ts";
import { Chip } from "./ui.tsx";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MAIN: (Frequency | "times")[] = ["daily", "times", "weekly", "fortnightly", "monthly", "adhoc"];
const TIMES: Frequency[] = ["x2", "x3", "x4", "x5", "x6"];
const isTimes = (f: Frequency) => f.startsWith("x");

/** How often a task happens: daily, multi-day (2–6 days a week), weekly, fortnightly, monthly, or random */
export function FrequencyPicker({ value, onChange, day, onDay, small = true }: {
  value: Frequency; onChange: (f: Frequency) => void; day: Weekday | null; onDay: (d: Weekday | null) => void; small?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {MAIN.map((f) => f === "times"
          ? <Chip key={f} small={small} on={isTimes(value)} onClick={() => !isTimes(value) && onChange("x3")}>Multi-day</Chip>
          : <Chip key={f} small={small} on={value === f} onClick={() => onChange(f)}>{frequencyLabel(f)}</Chip>)}
      </div>
      {isTimes(value) && (
        <div className="flex items-center gap-2" role="radiogroup" aria-label="Days a week">
          <span className="text-xs font-bold text-quiet">How many days a week?</span>
          {TIMES.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={value === t} onClick={() => onChange(t)}
              className={`h-9 w-9 rounded-full border-[1.5px] text-sm font-extrabold ${value === t ? "border-ink bg-ink text-white" : "border-line bg-white text-ink"}`}>{t.slice(1)}</button>
          ))}
        </div>
      )}
      {takesDay(value) && (
        <label className="flex items-center gap-2 text-xs font-bold text-quiet">
          Preferred day
          <select value={day ?? ""} onChange={(e) => onDay(e.target.value === "" ? null : (Number(e.target.value) as Weekday))}
            className="rounded-xl border-[1.5px] border-line bg-white px-2 py-1.5 text-base font-extrabold text-ink">
            <option value="">Any day</option>
            {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
