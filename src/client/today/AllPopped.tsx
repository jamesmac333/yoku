import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ColourKey, PackItem } from "../../shared/model.ts";
import { PillShape } from "../components/Pill.tsx";
import { Pack, type PackLayout, type PackProps } from "./Pack.tsx";

// The all-popped moment: the empty pack lifts, turns over and lands, and a paper label
// is pressed onto its foil back with the day's pills and totals.

/** How long the whole lift-turn-land takes; the turn starts DELAY after the lift */
export const FLIP_MS = 1300;
const DELAY = 90;
/** How far away the viewer is from the pack, for its turn */
const PERSPECTIVE = 1100;

export interface DaySummary {
  name: string;
  date: string; // YYYY-MM-DD
  items: PackItem[];
  points: number;
  goalReached: boolean;
}

function Barcode({ width = 54 }: { width?: number }) {
  let x = 0;
  const bars: ReactNode[] = [];
  [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2].forEach((w, i) => {
    if (i % 2 === 0) bars.push(<rect key={i} x={x} y="0" width={w} height="26" fill="#22202E" />);
    x += w + 1;
  });
  return <svg width={width} height={Math.round(width * 0.45)} viewBox="0 0 58 26" aria-hidden="true" style={{ opacity: 0.88, flex: "none" }}>{bars}</svg>;
}

type LabelSize = "full" | "medium" | "small";

/**
 * What you took today, listed on the label like a prescription's contents: each pill and its name.
 * Two columns when there are more than five. Fills the room it's given; anything that won't fit
 * becomes "+N more" in the last spot.
 */
function Contents({ items, colourOf, wide = false }: { items: PackItem[]; colourOf: (i: PackItem) => ColourKey; wide?: boolean }) {
  const ref = useRef<HTMLUListElement>(null);
  const [fit, setFit] = useState(items.length);
  const key = items.map((i) => i.id).join();
  useLayoutEffect(() => setFit(items.length), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // The label can settle at a new size after the pack is laid out: start again and re-measure
  useLayoutEffect(() => {
    const ul = ref.current;
    if (!ul) return;
    let h = ul.clientHeight;
    const ro = new ResizeObserver(() => { if (ul.clientHeight !== h) { h = ul.clientHeight; setFit(items.length); } });
    ro.observe(ul);
    return () => ro.disconnect();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const ul = ref.current;
    if (!ul || fit !== items.length) return;
    const over = [...ul.children].findIndex((li) => (li as HTMLElement).offsetTop + (li as HTMLElement).offsetHeight > ul.clientHeight + 1);
    if (over >= 0) setFit(Math.max(1, over - 1));
  });
  const two = items.length > 5;
  const shown = items.slice(0, fit);
  return (
    <ul ref={ref} aria-label="Taken today" className={`label-pills relative m-0 min-h-0 flex-1 list-none content-start gap-x-3 gap-y-[3px] overflow-hidden p-0 ${wide ? "flex flex-wrap" : two ? "grid grid-cols-2" : "grid grid-cols-1"}`}>
      {shown.map((i) => (
        <li key={i.id} className="flex min-w-0 items-center gap-1.5">
          <svg width={22} height={13} viewBox="0 0 120 72" overflow="visible" aria-hidden="true" className="flex-none"><PillShape level={i.level} colour={colourOf(i)} /></svg>
          <span className="truncate text-[12.5px] font-bold leading-[17px]">{i.name}</span>
        </li>
      ))}
      {fit < items.length && <li className="text-[12px] font-extrabold leading-[17px] text-[#4A4757]">+{items.length - fit} more</li>}
    </ul>
  );
}

function Label({ s, colourOf, size }: { s: DaySummary; colourOf: (i: PackItem) => ColourKey; size: LabelSize }) {
  const d = new Date(s.date + "T12:00:00Z");
  const date = d.toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const stats: [string, string][] = [["Points", String(s.points)]];
  if (s.goalReached) stats.push(["Daily goal", "Reached"]);
  const taken = `${s.items.length} of ${s.items.length} taken`;
  return (
    <div className="label-wrap absolute inset-0" style={{ transform: "rotate(-1.5deg)", filter: "drop-shadow(0 1px 1.5px rgba(30,27,46,.2))" }}>
      <div className={`paper-label absolute inset-0 flex flex-col text-[#22202E] ${size === "small" ? "gap-1 px-3 py-2" : "gap-[7px] px-3.5 pb-2.5 pt-3"}`}>
        {size === "small" ? (
          <>
            <div className="flex items-baseline justify-between gap-2 opacity-95">
              <span className="text-[15px] font-extrabold tracking-[-0.02em]">{taken}</span>
              <span className="text-sm font-extrabold tracking-[-0.045em]">yoku</span>
            </div>
            <Contents items={s.items} colourOf={colourOf} wide />
            <div className="mt-auto flex items-end justify-between gap-2 pr-6 opacity-95">
              <span className="text-xs font-extrabold">{stats.map(([k, v]) => (k === "Daily goal" ? "Goal reached" : k === "Points" ? `${v} pts` : v)).join(" · ")}</span>
              <Barcode width={40} />
            </div>
          </>
        ) : size === "medium" ? (
          <>
            <div className="flex items-baseline justify-between gap-2 opacity-95">
              <span className="text-lg font-extrabold leading-tight tracking-[-0.02em]">{taken}</span>
              <span className="text-base font-extrabold tracking-[-0.045em]">yoku</span>
            </div>
            <Contents items={s.items} colourOf={colourOf} />
            <div className="border-t border-dashed border-[#B9B2A2]" />
            <div className="flex items-end justify-between gap-2 pr-6 opacity-95">
              <span className="text-xs font-extrabold">{stats.map(([k, v]) => (k === "Daily goal" ? "Goal reached" : `${v} pts`)).join(" · ")}<span className="font-bold text-[#4A4757]"> · {date}</span></span>
              <Barcode width={44} />
            </div>
          </>
        ) : (
          <>
            <div className="flex items-baseline justify-between opacity-95">
              <span className="text-lg font-extrabold tracking-[-0.045em]">yoku</span>
              <span className="label-kicker">Repeats daily</span>
            </div>
            <div className="border-t border-[rgba(34,32,46,.85)]" />
            <div className="flex items-baseline justify-between gap-2 opacity-95">
              <span className="text-[15px] font-extrabold">{s.name}</span>
              <span className="text-[11px] font-bold text-[#4A4757]">{date}</span>
            </div>
            <div className="text-xl font-extrabold leading-tight tracking-[-0.02em] opacity-95">{taken}</div>
            <Contents items={s.items} colourOf={colourOf} />
            <div className="border-t border-dashed border-[#B9B2A2]" />
            <div className="flex items-end gap-2 opacity-95">
              <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0,1fr))` }}>
                {stats.map(([k, v]) => <div key={k}><div className="label-kicker">{k}</div><div className="text-sm font-extrabold">{v}</div></div>)}
              </div>
            </div>
            <div className="border-t border-dashed border-[#B9B2A2]" />
            <div className="flex items-end justify-between gap-2.5 pr-[22px] opacity-95">
              <div><div className="label-kicker">Directions</div><div className="text-[11.5px] font-bold leading-snug">Take one day at a time.<br />Refill tomorrow from 3am.</div></div>
              <Barcode />
            </div>
          </>
        )}
      </div>
      <div className="paper-flap" />
    </div>
  );
}

/**
 * The pack, which can turn over. When `flipped`, shows the back: the same torn shape mirrored
 * (turning a pack over swaps left and right) with a paper label sized to the room it has.
 * `animate` plays the lift-and-turn once; otherwise it shows the end state straight away.
 */
export function FlipPack({ pack, flipped, animate, summary, colourOf, onAnimated }: {
  pack: PackProps; flipped: boolean; animate: boolean; summary: DaySummary; colourOf: (i: PackItem) => ColourKey; onAnimated: () => void;
}) {
  const lift = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<PackLayout | null>(null);
  const onLayout = useCallback((l: PackLayout) => setLayout((p) => (p && JSON.stringify(p) === JSON.stringify(l) ? p : l)), []);

  useLayoutEffect(() => {
    if (!flipped || !animate || !lift.current || !card.current || !shadow.current || !back.current) return;
    const anims: Animation[] = [];
    const A = (el: Element, k: Keyframe[], o: KeyframeAnimationOptions) => anims.push(el.animate(k, { fill: "both", ...o }));
    // Safari draws any part of a turning card that swings behind the page's flat plane underneath the page,
    // so half the pack vanishes mid-turn. Bring the pack forward by half its width for the turn (so no part
    // goes behind), and shrink it by the same amount the perspective enlarges it, so it looks the same size.
    const d = Math.ceil(card.current.offsetWidth / 2) + 8;
    const fwd = `translateZ(${d}px) scale(${((PERSPECTIVE - d) / PERSPECTIVE).toFixed(4)})`;
    // One continuous motion: the pack rises and comes back down on its own curve while it turns over on another,
    // so nothing stops and starts. The label is already on the back, so it turns into view with the foil.
    A(lift.current, [
      { transform: `${fwd} translateY(0) rotateX(0) scale(1)`, easing: "cubic-bezier(.33,0,.2,1)" },
      { transform: `${fwd} translateY(-22px) rotateX(6deg) scale(1.05)`, offset: 0.42, easing: "cubic-bezier(.45,0,.35,1)" },
      { transform: `${fwd} translateY(0) rotateX(0) scale(1)`, offset: 0.9, easing: "cubic-bezier(.3,0,.3,1)" },
      { transform: `${fwd} translateY(1px) rotateX(0) scale(.995)`, offset: 0.95 },
      { transform: `${fwd} translateY(0) rotateX(0) scale(1)` },
    ], { duration: FLIP_MS });
    // A single ease-in-out turn, fastest when edge-on, with a small overshoot as it lands
    A(card.current, [
      { transform: "rotateY(0)", easing: "cubic-bezier(.6,0,.3,1)" },
      { transform: "rotateY(184deg)", offset: 0.86, easing: "cubic-bezier(.4,0,.4,1)" },
      { transform: "rotateY(180deg)" },
    ], { duration: FLIP_MS - DELAY, delay: DELAY });
    A(shadow.current, [
      { transform: "scale(1)", opacity: 1, easing: "cubic-bezier(.33,0,.2,1)" },
      { transform: "scale(.8)", opacity: 0.5, offset: 0.42, easing: "cubic-bezier(.45,0,.35,1)" },
      { transform: "scale(1)", opacity: 1, offset: 0.9 },
      { transform: "scale(1)", opacity: 1 },
    ], { duration: FLIP_MS });
    // The reward chip from the last pop fades as the pack lifts
    const chip = card.current.querySelector(".reward-chip");
    if (chip) A(chip, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "ease-out" });
    // On landing the label is pressed flat, the pills taken today appear on it, and light runs across the foil
    const label = back.current.querySelector(".label-wrap");
    if (label) A(label, [{ transform: "rotate(-1.5deg) scale(1)" }, { transform: "rotate(-1.5deg) scale(.985)", offset: 0.4 }, { transform: "rotate(-1.5deg) scale(1)" }],
      { duration: 360, delay: FLIP_MS - 140, easing: "ease-out" });
    back.current.querySelectorAll(".label-pills svg").forEach((p, i) =>
      A(p, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1)" }], { duration: 300, delay: FLIP_MS + 60 + i * 70, easing: "cubic-bezier(.3,1.6,.5,1)" }));
    const sheen = back.current.querySelector(".flip-sheen");
    if (sheen) A(sheen, [{ opacity: 0, transform: "translateX(-60%)" }, { opacity: 0.55, transform: "translateX(10%)", offset: 0.5 }, { opacity: 0, transform: "translateX(60%)" }], { duration: 700, delay: FLIP_MS - 80 });
    const done = window.setTimeout(onAnimated, FLIP_MS + 700);
    return () => { window.clearTimeout(done); anims.forEach((a) => a.cancel()); };
  }, [flipped, animate, onAnimated]);

  // Where the label goes on the back: across the full rows, or on the single short row
  let area = { left: 0, top: 0, width: 0, height: 0 };
  if (layout) {
    area = layout.full > 0
      ? { left: 0, top: 0, width: layout.width, height: layout.fullRowsHeight }
      : { left: layout.width - layout.partialWidth, top: 0, width: layout.partialWidth, height: layout.height };
  }
  const inset = area.height < 170 ? 10 : 14;
  const room = area.height - 2 * inset;
  const size: LabelSize = room >= 250 ? "full" : room >= 150 ? "medium" : "small";

  return (
    <div className="relative" style={{ perspective: PERSPECTIVE }}>
      <div ref={shadow} aria-hidden="true" className="absolute inset-x-[8%] -bottom-2.5 h-[22px] rounded-[50%] bg-[rgba(30,27,46,.14)] blur-[8px]" style={{ opacity: flipped ? 1 : 0 }} />
      <div ref={lift} className="relative" style={{ transformStyle: "preserve-3d" }}>
      <div ref={card} className="relative" style={{ transformStyle: "preserve-3d", transform: flipped && !animate ? "rotateY(180deg)" : undefined }}>
        <div style={{ transform: "translateZ(0.5px)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }} aria-hidden={flipped}>
          <Pack {...pack} onLayout={onLayout} />
        </div>
        {flipped && layout && (
          <div ref={back} className="absolute inset-0" role="img" aria-label={`All popped. ${summary.items.length} of ${summary.items.length} taken today.`}
            style={{ transform: "rotateY(180deg) translateZ(0.5px)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>
            <div style={{ transform: "scaleX(-1)" }}><Pack {...pack} blank /></div>
            <div className="absolute" style={{ left: area.left + inset, top: area.top + inset, width: area.width - 2 * inset, height: room }}>
              <Label s={summary} colourOf={colourOf} size={size} />
            </div>
            <div className="flip-sheen pointer-events-none absolute inset-0 opacity-0" style={{ background: "linear-gradient(105deg,transparent 25%,rgba(255,255,255,.75) 45%,transparent 60%)" }} />
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
