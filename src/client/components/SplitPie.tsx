// Where your points come from: a pie with a handle you drag round, snapping to 10%, between 10% and 90% personal.
// The handle moves freely while dragging; onChange fires once, when it's let go (or a key is pressed).
import { useEffect, useRef, useState } from "react";
import { pointsFor, tidySplit, weightsForSplit } from "../../shared/rules.ts";

const SIZE = 240, C = SIZE / 2, R = 84, BAND = 40;
const PERSONAL = "#8A6FE0", HOUSEHOLD = "#F2A27A";

export function SplitPie({ value, mix, onChange }: { value: number; mix: { personal: number; household: number } | null; onChange: (split: number) => void }) {
  const [share, setShare] = useState(value);
  const [dragging, setDragging] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => { if (!dragging) setShare(value); }, [value, dragging]);

  const at = (e: React.PointerEvent) => {
    const b = svg.current!.getBoundingClientRect();
    let a = Math.atan2(e.clientX - b.left - b.width / 2, -(e.clientY - b.top - b.height / 2));
    if (a < 0) a += 2 * Math.PI;
    return tidySplit((a / (2 * Math.PI)) * 100);
  };
  const finish = (n: number) => { setDragging(false); if (n !== value) onChange(n); };

  const angle = (share / 100) * 2 * Math.PI;
  const end = [C + R * Math.sin(angle), C - R * Math.cos(angle)];
  const w = mix ? weightsForSplit(share, mix) : null;
  const tile = (side: "personal" | "household", pct: number, bg: string, deep: string) => (
    <span className="flex flex-1 flex-col gap-0.5 rounded-[16px] px-3 py-2.5" style={{ background: bg }}>
      <span className="text-[12px] font-bold" style={{ color: deep }}>{side === "personal" ? "Personal" : "Household"}</span>
      <span className="text-[22px] font-extrabold leading-none">{pct}%</span>
      {w && <span className="text-[11px] font-bold text-quiet">Medium earns {pointsFor({ side, level: 1 }, w)} pts</span>}
    </span>
  );
  return (
    <div className="flex flex-col items-center gap-3">
      <svg ref={svg} viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} className="touch-none select-none rounded-full outline-none focus-visible:ring-4 focus-visible:ring-[#8A6FE0]/40" style={{ cursor: dragging ? "grabbing" : "grab" }}
        role="slider" tabIndex={0} aria-label="Share of points from personal habits" aria-valuemin={10} aria-valuemax={90} aria-valuenow={share}
        aria-valuetext={`${share}% personal, ${100 - share}% household`}
        onPointerDown={(e) => { svg.current!.setPointerCapture(e.pointerId); setDragging(true); setShare(at(e)); }}
        onPointerMove={(e) => { if (dragging) setShare(at(e)); }}
        onPointerUp={(e) => finish(at(e))}
        onPointerCancel={() => { setDragging(false); setShare(value); }}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 10 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -10 : 0;
          if (d) { e.preventDefault(); const n = tidySplit(share + d); setShare(n); finish(n); }
        }}>
        <circle cx={C} cy={C} r={R} fill="none" stroke={HOUSEHOLD} strokeWidth={BAND} />
        <path d={`M ${C} ${C - R} A ${R} ${R} 0 ${share > 50 ? 1 : 0} 1 ${end[0]} ${end[1]}`} fill="none" stroke={PERSONAL} strokeWidth={BAND} />
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * 2 * Math.PI;
          return <line key={i} x1={C + (R - BAND / 2) * Math.sin(a)} y1={C - (R - BAND / 2) * Math.cos(a)} x2={C + (R + BAND / 2) * Math.sin(a)} y2={C - (R + BAND / 2) * Math.cos(a)} stroke="#fff" strokeWidth={2} />;
        })}
        <text x={C} y={C - 4} textAnchor="middle" fontSize={28} fontWeight={800} fill="#1E1B2E">{share}%</text>
        <text x={C} y={C + 18} textAnchor="middle" fontSize={12} fontWeight={700} fill="#8B8499">personal</text>
        <circle cx={end[0]} cy={end[1]} r={dragging ? 16 : 14} fill="#fff" stroke="#1E1B2E" strokeWidth={3} />
      </svg>
      <div className="flex w-full gap-2">
        {tile("personal", share, "#EEEAFF", "#7B68D9")}
        {tile("household", 100 - share, "#FFEADC", "#C96A3A")}
      </div>
    </div>
  );
}
