// What matters most right now: a five-stop slider from personal first to household first.
// Moving it changes what each pop earns from then on; points already earned stay as they are.
import { FOCUS, pointsFor, type Focus } from "../../shared/rules.ts";

export function FocusSlider({ value, onChange }: { value: number; onChange: (f: Focus) => void }) {
  const f = (FOCUS[value] ? value : 2) as Focus;
  const stop = FOCUS[f];
  const tile = (side: "personal" | "household", label: string, bg: string, deep: string) => (
    <span className="flex flex-1 flex-col gap-0.5 rounded-[16px] px-3 py-2.5" style={{ background: bg }}>
      <span className="text-[12px] font-bold" style={{ color: deep }}>{label}</span>
      <span className="text-[22px] font-extrabold leading-none">{stop[side]}×</span>
      <span className="text-[11px] font-bold text-quiet">Medium earns {pointsFor({ side, level: 1 }, f)} pts</span>
    </span>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="flex justify-between text-[13px] font-extrabold"><span>Personal</span><span>Household</span></span>
        <input type="range" min={0} max={4} step={1} value={f} aria-label="What matters most" aria-valuetext={stop.label}
          onChange={(e) => onChange(Number(e.target.value) as Focus)} className="w-full accent-[#8A6FE0]" />
        <span className="text-center text-[15px] font-extrabold">{stop.label}</span>
      </div>
      <div className="flex gap-2">
        {tile("personal", "Personal habits", "#EEEAFF", "#7B68D9")}
        {tile("household", "Household habits", "#FFEADC", "#C96A3A")}
      </div>
    </div>
  );
}
