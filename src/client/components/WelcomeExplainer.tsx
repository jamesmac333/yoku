import type { ColourKey, Level } from "../../shared/model.ts";
import { Pocket, Popped } from "../today/Pack.tsx";
import { COLOUR, Pill } from "./Pill.tsx";

// Still pictures that explain Yoku on the first screen of setup, built from the real pills and pockets.
// Several layouts to choose between; the chosen one stays and the rest go.

export type ExplainerKind = "steps" | "pack" | "breakdown" | "day";

const Arrow = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="flex-none text-ink/40">
    <path d="M3 9h11M10 4.5 14.5 9 10 13.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Foil = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`bp-foil rounded-[16px] ${className}`} style={{ backgroundSize: "300px 120px" }}>{children}</div>
);

const Mini = ({ scale = 0.62, children }: { scale?: number; children: React.ReactNode }) => (
  <span className="flex items-center justify-center" style={{ height: 58 * scale, width: 96 * scale }}>
    <span style={{ transform: `scale(${scale})` }}>{children}</span>
  </span>
);

/** A: three numbered steps in a row, each with a small picture */
function Steps() {
  const cell = "flex flex-1 flex-col items-center gap-2 text-center";
  return (
    <div className="flex items-start gap-1.5 rounded-[24px] bg-card px-3 py-4">
      <div className={cell}>
        <span className="flex h-[52px] items-center"><span className="rounded-full bg-[#A8DCE6] px-2.5 py-1 text-[11px] font-extrabold">Get fitter</span></span>
        <span className="text-[13px] font-extrabold leading-tight">1. Pick a habit</span>
      </div>
      <span className="pt-[17px]"><Arrow /></span>
      <div className={cell}>
        <Foil className="flex h-[52px] items-center gap-0.5 px-1.5">
          <Mini scale={0.42}><Pocket level={0} colour="fitness" /></Mini>
          <Mini scale={0.42}><Pocket level={1} colour="fitness" /></Mini>
          <Mini scale={0.42}><Pocket level={2} colour="fitness" /></Mini>
        </Foil>
        <span className="text-[13px] font-extrabold leading-tight">2. Break it into small tasks</span>
      </div>
      <span className="pt-[17px]"><Arrow /></span>
      <div className={cell}>
        <span className="relative flex h-[52px] items-center">
          <Foil className="flex h-[52px] items-center px-1.5"><Mini scale={0.55}><Popped level={1} seed="a" /></Mini></Foil>
          <span className="absolute -right-3 -top-2 rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-extrabold text-white">+20 pts</span>
        </span>
        <span className="text-[13px] font-extrabold leading-tight">3. Pop them to earn</span>
      </div>
    </div>
  );
}

/** B: one pack with labels pointing at its parts */
function Pack() {
  const cells: [string, Level, ColourKey, boolean][] = [["Stretch", 0, "fitness", true], ["20-min walk", 1, "fitness", false], ["Gym", 2, "fitness", false]];
  return (
    <div className="flex flex-col gap-2.5 rounded-[24px] bg-card p-4">
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-[#A8DCE6] px-2.5 py-1 text-xs font-extrabold">Get fitter</span>
        <span className="text-xs font-bold text-quiet">← a habit you want to build</span>
      </div>
      <Foil className="grid grid-cols-3 py-2">
        {cells.map(([n, l, c, done], i) => (
          <div key={n} className="relative flex flex-col items-center gap-0.5" style={i < 2 ? { borderRight: "1.5px dashed #fff" } : undefined}>
            <Mini scale={0.7}>{done ? <Popped level={l} seed={n} /> : <Pocket level={l} colour={c} />}</Mini>
            <span className={`text-[11px] font-extrabold ${done ? "opacity-40" : ""}`}>{n}</span>
            {done && <span className="absolute -top-1 right-1 rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-extrabold text-white">+10</span>}
          </div>
        ))}
      </Foil>
      <div className="grid grid-cols-3 text-center text-[11px] font-bold leading-tight text-quiet">
        <span>Popped: done today</span>
        <span className="col-span-2">Small tasks, from easy to hard, as pills</span>
      </div>
      <span className="text-[13px] font-extrabold">Pop a pill when it's done. Points for habits, pocket money for jobs at home.</span>
    </div>
  );
}

/** C: a big habit broken down into pills, like a sum */
function Breakdown() {
  const pills: [string, Level][] = [["Stretch", 0], ["Walk", 1], ["Gym", 2]];
  return (
    <div className="flex flex-col gap-3 rounded-[24px] bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col items-center gap-1.5">
          <span className="rounded-2xl px-3 py-2 text-[15px] font-extrabold" style={{ background: COLOUR.fitness[0] }}>Get fitter</span>
          <span className="text-[11px] font-bold text-quiet">Hard to just do</span>
        </div>
        <Arrow />
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-end gap-2">
            {pills.map(([n, l]) => (
              <span key={n} className="flex flex-col items-center gap-1"><Pill level={l} colour="fitness" width={l === 2 ? 46 : 36} /><span className="text-[10px] font-extrabold">{n}</span></span>
            ))}
          </div>
          <span className="text-[11px] font-bold text-quiet">Easy to start</span>
        </div>
      </div>
      <div className="flex items-center gap-2.5 rounded-2xl bg-white px-3 py-2.5">
        <Mini scale={0.5}><Popped level={1} seed="walk" /></Mini>
        <span className="text-[13px] font-extrabold leading-snug">Pop one when it's done to earn points, or pocket money for jobs at home.</span>
      </div>
    </div>
  );
}

/** D: what a day looks like: a pack of mixed tasks, some popped, with what they earned */
function Day() {
  const cells: [string, Level, ColourKey, string | null][] = [
    ["Stretch", 0, "fitness", "+10 pts"], ["Dishes", 1, "cooking", "+$3"], ["Read", 0, "hobby", null],
    ["Gym", 2, "fitness", null], ["Mow lawns", 2, "garden", null], ["Call Mum", 0, "social", "+10 pts"],
  ];
  return (
    <div className="flex flex-col gap-2.5 rounded-[24px] bg-card p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-[15px] font-extrabold">A day in Yoku</span>
        <span className="text-xs font-bold text-quiet">3 to go · 20 pts · $3</span>
      </div>
      <Foil className="grid grid-cols-3 gap-y-1 py-2">
        {cells.map(([n, l, c, got], i) => (
          <div key={n} className="relative flex flex-col items-center" style={i % 3 < 2 ? { borderRight: "1.5px dashed #fff" } : undefined}>
            <Mini scale={0.6}>{got ? <Popped level={l} seed={n} /> : <Pocket level={l} colour={c} />}</Mini>
            <span className={`text-[10px] font-extrabold ${got ? "opacity-40" : ""}`}>{n}</span>
            {got && <span className="absolute right-0.5 top-0 rounded-full bg-ink px-1.5 py-0.5 text-[9px] font-extrabold text-white">{got}</span>}
          </div>
        ))}
      </Foil>
      <span className="text-[13px] font-bold leading-snug text-quiet">Each morning you fill a pack with small tasks from your habits. Pop each one as you do it.</span>
    </div>
  );
}

export function WelcomeExplainer({ kind = "steps" }: { kind?: ExplainerKind }) {
  return kind === "pack" ? <Pack /> : kind === "breakdown" ? <Breakdown /> : kind === "day" ? <Day /> : <Steps />;
}
