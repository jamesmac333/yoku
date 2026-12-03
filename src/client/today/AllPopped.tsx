import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { ColourKey, PackItem } from "../../shared/model.ts";
import { formatCents } from "../../shared/rules.ts";
import { PillShape } from "../components/Pill.tsx";

// The all-popped moment: the empty pack lifts, turns over and lands, and a paper label
// is pressed onto its foil back with the day's pills and totals.

const FLIP_MS = 1250;
const MIN_HEIGHT = 300;

export interface DaySummary {
  name: string;
  date: string; // YYYY-MM-DD
  items: PackItem[];
  points: number;
  cents: number | null; // null when chores are off
  goalReached: boolean;
}

function Barcode() {
  let x = 0;
  const bars: ReactNode[] = [];
  [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2].forEach((w, i) => {
    if (i % 2 === 0) bars.push(<rect key={i} x={x} y="0" width={w} height="26" fill="#22202E" />);
    x += w + 1;
  });
  return <svg width="54" height="24" viewBox="0 0 58 26" aria-hidden="true" style={{ opacity: 0.88, flex: "none" }}>{bars}</svg>;
}

function Label({ s, colourOf }: { s: DaySummary; colourOf: (i: PackItem) => ColourKey }) {
  const d = new Date(s.date + "T12:00:00Z");
  const date = d.toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const stats: [string, string][] = [["Points", String(s.points)]];
  if (s.cents !== null) stats.push(["Pocket money", formatCents(s.cents)]);
  if (s.goalReached) stats.push(["Daily goal", "Reached"]);
  return (
    <div className="label-wrap absolute inset-x-3.5 top-4 bottom-4" style={{ transform: "rotate(-1.5deg)", filter: "drop-shadow(0 1px 1.5px rgba(30,27,46,.2))" }}>
      <div className="paper-label absolute inset-0 flex flex-col gap-[7px] px-3.5 pb-2.5 pt-3 text-[#22202E]">
        <div className="flex items-baseline justify-between opacity-95">
          <span className="text-lg font-extrabold tracking-[-0.045em]">yoku</span>
          <span className="label-kicker">Repeats daily</span>
        </div>
        <div className="border-t border-[rgba(34,32,46,.85)]" />
        <div className="flex items-baseline justify-between opacity-95">
          <span className="text-[15px] font-extrabold">{s.name}</span>
          <span className="text-[11px] font-bold text-[#4A4757]">{date}</span>
        </div>
        <div className="text-xl font-extrabold leading-tight tracking-[-0.02em] opacity-95">{s.items.length} of {s.items.length} taken</div>
        <div className="label-pills flex flex-wrap items-center gap-x-1 gap-y-0.5 py-0.5" aria-label="Today's pills">
          {s.items.map((i) => (
            <svg key={i.id} width="40" height="24" viewBox="0 0 120 72" overflow="visible" role="img" aria-label={i.name}>
              <PillShape level={i.level} colour={colourOf(i)} />
            </svg>
          ))}
        </div>
        <div className="border-t border-dashed border-[#B9B2A2]" />
        <div className="grid gap-1 opacity-95" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0,1fr))` }}>
          {stats.map(([k, v]) => <div key={k}><div className="label-kicker">{k}</div><div className="text-sm font-extrabold">{v}</div></div>)}
        </div>
        <div className="border-t border-dashed border-[#B9B2A2]" />
        <div className="mt-auto flex items-end justify-between gap-2.5 pr-[22px] opacity-95">
          <div><div className="label-kicker">Directions</div><div className="text-[11.5px] font-bold leading-snug">Take one day at a time.<br />Refill tomorrow from 3am.</div></div>
          <Barcode />
        </div>
      </div>
      <div className="paper-flap" />
    </div>
  );
}

/**
 * Wraps the pack. When `flipped`, shows the labelled foil back.
 * `animate` plays the lift-and-turn once; otherwise it shows the end state straight away.
 */
export function FlipPack({ front, flipped, animate, summary, colourOf, onAnimated }: {
  front: ReactNode; flipped: boolean; animate: boolean; summary: DaySummary; colourOf: (i: PackItem) => ColourKey; onAnimated: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!flipped || !animate || !card.current || !shadow.current || !back.current) return;
    const anims: Animation[] = [];
    const A = (el: Element, k: Keyframe[], o: KeyframeAnimationOptions) => anims.push(el.animate(k, { fill: "both", ...o }));
    A(card.current, [
      { transform: "translateY(0) rotateX(0) rotateY(0) scale(1)", offset: 0, easing: "cubic-bezier(.3,0,.4,1)" },
      { transform: "translateY(-14px) rotateX(8deg) rotateY(18deg) scale(1.05)", offset: 0.2, easing: "cubic-bezier(.4,0,.2,1)" },
      { transform: "translateY(-20px) rotateX(-5deg) rotateY(150deg) scale(1.06)", offset: 0.62, easing: "cubic-bezier(.2,0,.3,1)" },
      { transform: "translateY(-4px) rotateX(-2deg) rotateY(188deg) scale(1.01)", offset: 0.84, easing: "cubic-bezier(.3,0,.3,1)" },
      { transform: "translateY(0) rotateX(0) rotateY(180deg) scale(1)", offset: 1 },
    ], { duration: FLIP_MS });
    A(shadow.current, [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(.78)", opacity: 0.45, offset: 0.55 }, { transform: "scale(1.04)", opacity: 1, offset: 0.9 }, { transform: "scale(1)", opacity: 1 }], { duration: FLIP_MS });
    const label = back.current.querySelector(".label-wrap");
    if (label) A(label, [{ opacity: 0, transform: "rotate(-6deg) scale(1.1) translateY(-8px)" }, { opacity: 1, transform: "rotate(-1deg) scale(.985)", offset: 0.7 }, { opacity: 1, transform: "rotate(-1.5deg) scale(1)" }], { duration: 480, delay: FLIP_MS - 120, easing: "cubic-bezier(.3,1.3,.5,1)" });
    back.current.querySelectorAll(".label-pills svg").forEach((p, i) =>
      A(p, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1)" }], { duration: 320, delay: FLIP_MS + 300 + i * 80, easing: "cubic-bezier(.3,1.6,.5,1)" }));
    const sheen = back.current.querySelector(".flip-sheen");
    if (sheen) A(sheen, [{ opacity: 0, transform: "translateX(-60%)" }, { opacity: 0.6, transform: "translateX(10%)", offset: 0.5 }, { opacity: 0, transform: "translateX(60%)" }], { duration: 700, delay: FLIP_MS + 520 });
    const done = window.setTimeout(onAnimated, FLIP_MS + 900);
    return () => { window.clearTimeout(done); anims.forEach((a) => a.cancel()); };
  }, [flipped, animate, onAnimated]);

  return (
    <div className="relative" style={{ perspective: 900, minHeight: flipped ? MIN_HEIGHT : undefined }}>
      <div ref={shadow} aria-hidden="true" className="absolute inset-x-[8%] -bottom-2.5 h-[22px] rounded-[50%] bg-[rgba(30,27,46,.14)] blur-[8px]" style={{ opacity: flipped ? 1 : 0 }} />
      <div ref={card} className="relative" style={{ transformStyle: "preserve-3d", minHeight: flipped ? MIN_HEIGHT : undefined, transform: flipped && !animate ? "rotateY(180deg)" : undefined }}>
        <div style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }} aria-hidden={flipped}>{front}</div>
        {flipped && (
          <div ref={back} className="bp-foil absolute inset-0 overflow-hidden rounded-[26px]" role="img" aria-label={`All popped. ${summary.items.length} of ${summary.items.length} taken today.`}
            style={{ transform: "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", borderTop: "1px solid #A9ACB7", borderRight: "1px solid #A9ACB7", borderBottom: "1px solid #A9ACB7", borderLeft: "1px solid #A9ACB7" }}>
            <Label s={summary} colourOf={colourOf} />
            <div className="flip-sheen pointer-events-none absolute inset-0 opacity-0" style={{ background: "linear-gradient(105deg,transparent 25%,rgba(255,255,255,.75) 45%,transparent 60%)" }} />
          </div>
        )}
      </div>
    </div>
  );
}
