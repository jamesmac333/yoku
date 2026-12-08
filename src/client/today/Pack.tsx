import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ColourKey, Level, PackItem } from "../../shared/model.ts";
import { LEVELS } from "../../shared/model.ts";
import { COLOUR, PillShape } from "../components/Pill.tsx";
import POPPED from "../components/popped.json";

// The blister pack: one pocket per pill plus a final dashed Add pocket, on silver foil.
// When the last row isn't full, the leftover pockets are torn off along the perforation.

const CELL_H = 124;
const PAD = 6;
/** Perforation lines between pockets: white dashes drawn as gradients, since Safari drops dashed borders on some sides */
const PERF_W = 1.5;
const PERF_COL = "#FFFFFF";
const perfV = { position: "absolute", top: 0, bottom: 0, right: -PERF_W / 2, width: PERF_W, backgroundImage: `repeating-linear-gradient(to bottom, ${PERF_COL} 0 5px, transparent 5px 9px)`, pointerEvents: "none", zIndex: 1 } as const;
const perfH = { position: "absolute", left: 0, right: 0, bottom: -PERF_W / 2, height: PERF_W, backgroundImage: `repeating-linear-gradient(to right, ${PERF_COL} 0 5px, transparent 5px 9px)`, pointerEvents: "none", zIndex: 1 } as const;
const LONG_PRESS_MS = 450;
const EDGE = "1px solid #A9ACB7";
/** Foil edges as separate sides, so React never mixes a border shorthand with one side */
const edges = (top: boolean, right: boolean, bottom: boolean, left: boolean): React.CSSProperties => ({
  borderTop: top ? EDGE : "none", borderRight: right ? EDGE : "none", borderBottom: bottom ? EDGE : "none", borderLeft: left ? EDGE : "none",
});

/** A clear plastic dome over the pill: smooth silver inside, with the foil's shine but not its texture, with a sheen on the top left, a glint on the plastic between pill and rim, and a small solid shadow under the pill */
const DOME: Record<Level, { outline: ReactNode; glint: string }> = {
  0: { outline: <circle cx="60" cy="36" r="30" />, glint: "M36.8 29.8 A24 24 0 0 1 51.8 13.4" },
  1: { outline: <rect x="16" y="10" width="88" height="52" rx="26" />, glint: "M20 34 A22 22 0 0 1 42 14 L58 14" },
  2: { outline: <rect x="8" y="10" width="104" height="52" rx="26" />, glint: "M11.5 34 A22.5 22.5 0 0 1 34 13.5 L54 13.5" },
  3: { outline: <circle cx="60" cy="36" r="38" />, glint: "M27.5 30.3 A33 33 0 0 1 48.7 5" },
};
/** The pill's outline, for a small solid drop shadow under it */
const PILL_SHADOW: Record<Level, ReactNode> = {
  0: <circle cx="60" cy="36" r="19" />,
  1: <rect x="23" y="17" width="74" height="38" rx="19" />,
  2: <rect x="15" y="16" width="90" height="40" rx="20" />,
  3: <circle cx="60" cy="36" r="28.5" />,
};
export function Pocket({ level, colour }: { level: Level; colour: ColourKey | "goal" }) {
  const d = DOME[level];
  return (
    <svg width="96" height="58" viewBox="0 0 120 72" overflow="visible" aria-hidden="true" className="pocket">
      <defs>
        {/* The foil's diagonal shine, smooth (no crosshatch), seen through the dome */}
        <linearGradient id="dome-foil" x1="0" y1="0" x2="1" y2="1" gradientTransform="rotate(-15 0.5 0.5)">
          <stop offset="0" stopColor="#ECEEF2" /><stop offset="0.2" stopColor="#C8CCD4" /><stop offset="0.36" stopColor="#B7BBC5" />
          <stop offset="0.52" stopColor="#EEF0F4" /><stop offset="0.66" stopColor="#CACED6" /><stop offset="0.84" stopColor="#B9BDC7" />
          <stop offset="1" stopColor="#E4E6EB" />
        </linearGradient>
        <radialGradient id="dome-sheen" cx="0.32" cy="0.25" r="0.85">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.5" /><stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.12" />
          <stop offset="0.8" stopColor="#FFFFFF" stopOpacity="0.04" /><stop offset="1" stopColor="#4E5264" stopOpacity="0.22" />
        </radialGradient>
      </defs>
      <g fill="url(#dome-foil)" stroke="#9A9DAA" strokeWidth="1.5">{d.outline}</g>
      <g transform="translate(1.5 2.5)" fill="#4E5264" opacity="0.3">{PILL_SHADOW[level]}</g>
      <PillShape level={level} colour={colour} />
      <g fill="url(#dome-sheen)" stroke="none">{d.outline}</g>
      <path d={d.glint} fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.95" />
    </svg>
  );
}

/** A crushed, empty blister. Each shape has three arrangements; the pocket's id picks one, so it always looks the same */
export function Popped({ level, seed }: { level: Level; seed: string }) {
  const options = (POPPED as Record<string, string[]>)[LEVELS[level]];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return (
    <svg width="96" height="58" viewBox="0 0 120 72" overflow="visible" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: options[h % options.length] }} />
  );
}

/** The Add pocket: an empty silver dome with a plus, matching the pill pockets */
function AddPocket() {
  return (
    <svg width="96" height="58" viewBox="0 0 120 72" overflow="visible" aria-hidden="true">
      <defs>
        <linearGradient id="add-foil" x1="0" y1="0" x2="1" y2="1" gradientTransform="rotate(-15 0.5 0.5)">
          <stop offset="0" stopColor="#ECEEF2" /><stop offset="0.2" stopColor="#C8CCD4" /><stop offset="0.36" stopColor="#B7BBC5" />
          <stop offset="0.52" stopColor="#EEF0F4" /><stop offset="0.66" stopColor="#CACED6" /><stop offset="0.84" stopColor="#B9BDC7" />
          <stop offset="1" stopColor="#E4E6EB" />
        </linearGradient>
        <radialGradient id="add-sheen" cx="0.32" cy="0.25" r="0.85">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.5" /><stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.12" />
          <stop offset="0.8" stopColor="#FFFFFF" stopOpacity="0.04" /><stop offset="1" stopColor="#4E5264" stopOpacity="0.22" />
        </radialGradient>
      </defs>
      <rect x="16" y="10" width="88" height="52" rx="26" fill="url(#add-foil)" stroke="#9A9DAA" strokeWidth="1.5" />
      <g transform="translate(1.5 2.5)" opacity="0.3"><path d="M60 24 V48 M48 36 H72" stroke="#4E5264" strokeWidth="4" strokeLinecap="round" /></g>
      <path d="M60 24 V48 M48 36 H72" stroke="#1E1B2E" strokeWidth="4" strokeLinecap="round" />
      <rect x="16" y="10" width="88" height="52" rx="26" fill="url(#add-sheen)" />
      <path d="M20 34 A22 22 0 0 1 42 14 L58 14" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.95" />
    </svg>
  );
}

// Small seeded random numbers, so each pack's tear looks the same every time it's drawn
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Points along a torn edge: [position along the edge, depth into the foil] */
function teeth(length: number, seed: number): [number, number][] {
  const r = rng(seed);
  const pts: [number, number][] = [];
  let x = 0;
  while (x < length) {
    pts.push([x, 0.3 + r() * 1.3]);
    x += 2.5 + r() * 2;
    pts.push([Math.min(x, length), 2.8 + r() * 2.4]);
    x += 2.5 + r() * 2;
  }
  pts.push([length, 0]);
  return pts;
}

function TearLine({ d, w, h, style }: { d: string; w: number; h: number; style: React.CSSProperties }) {
  return (
    <svg aria-hidden="true" width={w} height={h} style={{ position: "absolute", pointerEvents: "none", overflow: "visible", ...style }}>
      <path d={d} fill="none" stroke="#8A8D99" strokeWidth="1" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="#FFFFFF" strokeOpacity=".7" strokeWidth="1" transform="translate(-0.6,-0.6)" />
    </svg>
  );
}

export interface PackProps {
  items: PackItem[];
  colourOf: (item: PackItem) => ColourKey | "goal";
  /** The pill just popped, to show its reward for a moment */
  justPopped: { id: string; text: string } | null;
  highlight?: string | null;
  /** A pill that was just added (a one-off): glows with a "New" tag for a moment */
  fresh?: string | null;
  onPop: (item: PackItem) => void;
  onHold: (item: PackItem) => void;
  onAdd?: () => void;
  /** In the morning fill, tapping a pill lets it go instead of popping it */
  tapLabel?: (item: PackItem) => string;
  /** Draw only the foil, perforations and torn edge, with no pockets: the back of the pack */
  blank?: boolean;
  /** Reports the pack's shape, so the back can place its label */
  onLayout?: (l: PackLayout) => void;
}

export interface PackLayout { width: number; cols: number; full: number; rem: number; partialWidth: number; fullRowsHeight: number; height: number }

export function Pack({ items, colourOf, justPopped, highlight, fresh, onPop, onHold, onAdd, tapLabel, blank, onLayout }: PackProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(350);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Never measure below a sensible minimum (an element can briefly report 0 while it mounts)
    const measure = () => setWidth(Math.max(240, el.clientWidth));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  const cols = width >= 500 ? 4 : 3;
  const cells: ReactNode[] = blank ? items.map((item) => <div key={item.id} />) : items.map((item) => (
    <Cell key={item.id} item={item} colour={colourOf(item)} reward={justPopped?.id === item.id ? justPopped.text : null}
      highlighted={highlight === item.id} fresh={fresh === item.id} onPop={onPop} onHold={onHold} label={tapLabel?.(item)} />
  ));
  if (onAdd && blank) cells.push(<div key="add" />);
  else if (onAdd) {
    cells.push(
      <button key="add" type="button" onClick={onAdd} aria-label="Add to today" className="flex h-full w-full flex-col items-center gap-1.5 border-0 bg-transparent pt-3 font-[inherit]">
        <AddPocket /><span className="text-[13px] font-extrabold leading-tight">Add</span>
      </button>,
    );
  }

  const n = cells.length;
  const full = Math.floor(n / cols);
  const rem = n % cols;
  const cw = (width - 2 * PAD - 2) / cols;
  const topH = PAD + full * CELL_H;
  const totH = topH + (rem ? CELL_H + PAD : PAD);
  const bg = { backgroundSize: `${width}px ${totH}px` };
  const seed = n * 13 + cols;

  const grid = (from: number, to: number, gridCols: number, rows: number, bottomUnder: boolean) =>
    cells.slice(from, to).map((c, j) => {
      const col = j % gridCols, row = Math.floor(j / gridCols);
      const right = col < gridCols - 1;
      const bottom = row < rows - 1 || (bottomUnder && row === rows - 1 && col < rem);
      return (
        <div key={j} style={{ height: CELL_H, boxSizing: "border-box", position: "relative" }}>
          {right && <span aria-hidden style={perfV} />}
          {bottom && <span aria-hidden style={perfH} />}
          {c}
        </div>
      );
    });

  useEffect(() => {
    onLayout?.({ width, cols, full, rem, partialWidth: rem ? PAD + 1 + rem * cw : width, fullRowsHeight: PAD + full * CELL_H + (rem ? 0 : PAD), height: totH });
  }, [onLayout, width, cols, full, rem, cw, totH]);

  const shadow = { filter: "drop-shadow(0 12px 22px rgba(30,27,46,.10)) drop-shadow(0 2px 3px rgba(30,27,46,.06))" };
  const foil = "bp-foil";

  let body: ReactNode;
  if (rem === 0) {
    body = (
      <div className={foil} style={{ ...bg, display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, borderRadius: 26, padding: PAD, ...edges(true, true, true, true), boxShadow: "inset 0 1px 0 rgba(255,255,255,.8)" }}>
        {grid(0, n, cols, full, false)}
      </div>
    );
  } else {
    const pw = PAD + 1 + rem * cw; // the partial row is torn straight through the perforation
    if (full === 0) {
      const tt = teeth(CELL_H + 2 * PAD + 2, seed);
      const poly = ["0 0", ...tt.map(([y, d]) => `calc(100% - ${d.toFixed(1)}px) ${y.toFixed(1)}px`), "0 100%"].join(",");
      body = (
        <div className={foil} style={{ ...bg, position: "relative", width: pw, boxSizing: "border-box", display: "grid", gridTemplateColumns: `repeat(${rem}, ${cw}px)`, padding: `${PAD}px 0 ${PAD}px ${PAD}px`, ...edges(true, false, true, true), borderRadius: "26px 0 0 26px", boxShadow: "inset 0 1px 0 rgba(255,255,255,.8)", clipPath: `polygon(${poly})` }}>
          {grid(0, n, rem, 1, false)}
          <TearLine d={"M" + tt.map(([y, d]) => `${(pw - d).toFixed(1)} ${y.toFixed(1)}`).join(" L")} w={pw} h={CELL_H + 2 * PAD + 2} style={{ left: -1, top: -1 }} />
        </div>
      );
    } else {
      const tb = teeth(width - pw, seed + 3);
      const topHpx = 1 + topH;
      const polyT = ["0 0", "100% 0", ...tb.map(([x, d]) => `${(width - x).toFixed(1)}px calc(100% - ${d.toFixed(1)}px)`), `${(pw - 1).toFixed(1)}px 100%`, "0 100%"].join(",");
      const ph = CELL_H + PAD + 1;
      const tr = teeth(ph, seed + 5);
      const polyP = ["0 0", `${pw.toFixed(1)}px 0`, ...tr.map(([y, d]) => `calc(100% - ${d.toFixed(1)}px) ${y.toFixed(1)}px`), "0 100%"].join(",");
      body = (
        <>
          <div className={foil} style={{ ...bg, position: "relative", display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, borderRadius: "26px 26px 0 0", padding: `${PAD}px ${PAD}px 0`, ...edges(true, true, false, true), boxShadow: "inset 0 1px 0 rgba(255,255,255,.8)", clipPath: `polygon(${polyT})` }}>
            {grid(0, full * cols, cols, full, true)}
            <TearLine d={"M" + tb.map(([x, d]) => `${(width - x).toFixed(1)} ${(topHpx - d).toFixed(1)}`).join(" L")} w={width} h={topHpx} style={{ left: -1, top: -1 }} />
          </div>
          <div className={foil} style={{ ...bg, backgroundPosition: `0 -${topH}px`, position: "relative", width: pw, boxSizing: "border-box", display: "grid", gridTemplateColumns: `repeat(${rem}, ${cw}px)`, padding: `0 0 ${PAD}px ${PAD}px`, ...edges(false, false, true, true), borderRadius: "0 0 0 26px", clipPath: `polygon(${polyP})` }}>
            {grid(full * cols, n, rem, 1, false)}
            <TearLine d={"M" + tr.map(([y, d]) => `${(pw - d).toFixed(1)} ${y.toFixed(1)}`).join(" L")} w={pw} h={ph} style={{ left: -1, top: 0 }} />
          </div>
        </>
      );
    }
  }

  return <div ref={ref} style={shadow} role={blank ? undefined : "list"} aria-label={blank ? undefined : "Today's pack"} aria-hidden={blank || undefined}>{body}</div>;
}

function Cell({ item, colour, reward, highlighted, fresh, onPop, onHold, label }: {
  item: PackItem; colour: ColourKey | "goal"; reward: string | null; highlighted: boolean; fresh?: boolean;
  onPop: (i: PackItem) => void; onHold: (i: PackItem) => void; label?: string;
}) {
  const popped = !!item.completionId;
  const timer = useRef<number | null>(null);
  const held = useRef(false);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const start = () => {
    held.current = false;
    if (popped) return;
    timer.current = window.setTimeout(() => { held.current = true; onHold(item); }, LONG_PRESS_MS);
  };
  const cancel = () => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; };

  return (
    <button
      type="button" role="listitem"
      aria-label={popped ? `Popped: ${item.name}` : label ?? `Pop ${item.name}`}
      aria-disabled={popped}
      className={`pack-cell relative flex h-full w-full select-none flex-col items-center gap-1.5 border-0 bg-transparent px-1 pt-3 font-[inherit] ${reward ? "pack-cell--pop" : ""}`}
      style={highlighted ? { boxShadow: "inset 0 0 0 3px #1E1B2E", borderRadius: 18, background: "rgba(255,255,255,.55)" } : undefined}
      onPointerDown={start} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
      onContextMenu={(e) => { e.preventDefault(); if (!popped) onHold(item); }}
      onKeyDown={(e) => { if ((e.key === "F10" && e.shiftKey) || e.key === "ContextMenu") { e.preventDefault(); if (!popped) onHold(item); } }}
      onClick={() => { if (held.current) { held.current = false; return; } if (!popped) onPop(item); }}
    >
      {/* Just added: the pill drops into its pocket with a soft glow behind it, and a small "New" tag in the corner */}
      {fresh && !popped && <span aria-hidden="true" className="pack-fresh-tag absolute right-1.5 top-1.5 z-10 rounded-full bg-[#8A6FE0] px-1.5 py-[3px] text-[9px] font-extrabold uppercase leading-none tracking-[0.06em] text-white">New</span>}
      {popped ? <Popped level={item.level} seed={item.id} /> : fresh ? <span className="pack-fresh-pill"><span className="relative z-[1]"><Pocket level={item.level} colour={colour} /></span></span> : <Pocket level={item.level} colour={colour} />}
      <span className="line-clamp-2 text-center text-[13px] leading-tight" style={{ fontWeight: popped ? 700 : 800, color: popped ? "#666975" : "#1E1B2E" }}>
        {item.name}{item.round > 1 ? ` ×${item.round}` : ""}
      </span>
      {reward && (
        <span role="status" className="reward-chip pointer-events-none absolute left-1/2 top-1.5 z-10 whitespace-nowrap rounded-full bg-ink px-2.5 py-1.5 text-xs font-extrabold text-white shadow-[0_6px_14px_rgba(30,27,46,0.2)]">
          {reward}
        </span>
      )}
    </button>
  );
}

export { COLOUR };
