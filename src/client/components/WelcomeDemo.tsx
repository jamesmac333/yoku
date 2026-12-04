import { useEffect, useRef, useState } from "react";
import type { ColourKey, Level } from "../../shared/model.ts";
import { Pocket, Popped } from "../today/Pack.tsx";

// A short looping demo of how Yoku works, on the first screen of setup: pick a habit, add tasks,
// pop them through the day, finish the pack. Built from the real pockets so it looks like the app.

const CELLS: { name: string; level: Level; colour: ColourKey; reward: string }[] = [
  { name: "Stretch", level: 0, colour: "fitness", reward: "+10 pts" },
  { name: "Dishes", level: 1, colour: "cooking", reward: "+$3" },
  { name: "Gym", level: 2, colour: "fitness", reward: "+35 pts" },
];
const CAPTIONS = ["Pick a habit", "Add tasks for good days and bad", "Pop them through the day", "Finish the pack"];
// When each caption starts, and when the loop restarts (ms)
const STARTS = [0, 1700, 3700, 6000];
const LOOP = 9000;
const POP_AT = [4050, 4950, 6350];
const FLIP_AT = 7000;

const reduce = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function WelcomeDemo() {
  const still = reduce();
  const [t, setT] = useState(still ? 6500 : 0);
  const start = useRef(performance.now());
  useEffect(() => {
    if (still) return;
    let raf = 0;
    const tick = (now: number) => {
      setT((now - start.current) % LOOP);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still]);
  // Tapping skips to the next part
  const skip = () => {
    if (still) return;
    const next = STARTS.find((s) => s > t + 50) ?? LOOP;
    start.current = performance.now() - (next % LOOP);
  };

  const step = STARTS.filter((s) => t >= s).length - 1;
  const chip = t >= 250;
  const pills = t >= STARTS[1];
  const popped = POP_AT.map((at) => t >= at);
  const flipped = t >= FLIP_AT;
  // The finger hovers over the next pocket to pop, just before it pops
  const finger = POP_AT.findIndex((at) => t >= at - 450 && t < at + 150);

  return (
    <button type="button" onClick={skip} aria-label="How Yoku works: pick a habit, add tasks for good days and bad, pop them through the day, and finish the pack"
      className="flex w-full flex-col items-center gap-3 rounded-[24px] border-0 bg-card px-4 pb-4 pt-5 text-ink">
      <div className="flex h-7 items-center">
        <span className={`rounded-full bg-[#A8DCE6] px-3 py-1 text-xs font-extrabold transition-all duration-500 ${chip && !flipped ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"}`}>Get fitter</span>
      </div>
      <div className="relative h-[124px] w-full max-w-[330px] [perspective:900px]">
        <div className="relative h-full w-full transition-transform duration-[900ms] ease-in-out [transform-style:preserve-3d]"
          style={{ transform: flipped ? "rotateY(180deg)" : "none" }}>
          {/* Front: the foil with three pockets */}
          <div className="bp-foil absolute inset-0 grid grid-cols-3 rounded-[22px] [backface-visibility:hidden]" style={{ backgroundSize: "330px 124px" }}>
            {CELLS.map((c, i) => (
              <div key={c.name} className="relative flex flex-col items-center justify-center gap-1.5" style={i < 2 ? { borderRight: "1.5px dashed #fff" } : undefined}>
                <div className="relative flex h-[50px] items-center justify-center" style={{ transform: "scale(.82)" }}>
                  {!pills ? <span className="h-[46px] w-[46px] rounded-full border-2 border-dashed border-white/80" />
                    : popped[i] ? <span className="demo-pop"><Popped level={c.level} seed={c.name} /></span>
                    : <span className="demo-drop" style={{ animationDelay: `${i * 180}ms` }}><Pocket level={c.level} colour={c.colour} /></span>}
                  {finger === i && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="demo-finger h-10 w-10 rounded-full border-2 border-white bg-ink/25" /></span>}
                  {popped[i] && t < POP_AT[i] + 1100 && (
                    <span className="demo-reward absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-2 py-0.5 text-[11px] font-extrabold text-white">{c.reward}</span>
                  )}
                </div>
                <span className={`text-xs font-extrabold transition-opacity duration-300 ${pills ? (popped[i] ? "opacity-40" : "opacity-100") : "opacity-0"}`}>{c.name}</span>
              </div>
            ))}
          </div>
          {/* Back: the finished day */}
          <div className="bp-foil absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-[22px] [backface-visibility:hidden] [transform:rotateY(180deg)]" style={{ backgroundSize: "330px 124px" }}>
            <span className="text-[22px] font-extrabold">Day done</span>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold">55 pts · $3</span>
          </div>
        </div>
      </div>
      <div className="flex min-h-[24px] items-center">
        <span key={step} className="fade-in text-[15px] font-extrabold">{step + 1}. {CAPTIONS[step]}</span>
      </div>
      <span className="flex gap-1.5" aria-hidden="true">
        {CAPTIONS.map((c, i) => <span key={c} className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? "w-5 bg-ink" : "w-1.5 bg-ink/20"}`} />)}
      </span>
    </button>
  );
}
