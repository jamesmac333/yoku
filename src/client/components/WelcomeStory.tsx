import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ColourKey, Level } from "../../shared/model.ts";
import { Pocket, Popped } from "../today/Pack.tsx";
import { COLOUR, Pill } from "./Pill.tsx";

// How Yoku works, as a short story on the first screen of setup, drawn with the app's own pills and pockets.
// Three ways to animate it while we choose: "pinned" (the picture stays while the steps scroll past),
// "scrub" (everything follows your finger), and "spring" (each step bounces in and plays once).

export type StoryStyle = "pinned" | "scrub" | "spring";

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** Progress through part of a step: 0 before `a`, 1 after `b` */
const sub = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
/** Overshoots a little, then settles: the springy feel */
const easeBack = (t: number) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const STEPS = [
  { colour: "#7B68D9", text: "Pick a few healthy habits you want to start or keep track of." },
  { colour: "#3FA9BD", text: "Break each one into small, achievable tasks you can repeat daily, weekly or monthly." },
  { colour: "#E0A126", text: "Each morning, check in with how you're feeling and set a goal for what you can manage today." },
  { colour: "#E98A57", text: "Get rewarded through the day as you pop each task." },
];

const tag = (name: string, colour: ColourKey) => (
  <span className="inline-block whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-extrabold" style={{ background: COLOUR[colour][0] }}>{name}</span>
);
const Mini = ({ scale, children }: { scale: number; children: ReactNode }) => (
  <span className="flex items-center justify-center" style={{ height: 58 * scale, width: 96 * scale }}><span style={{ transform: `scale(${scale})` }}>{children}</span></span>
);

type Ease = (t: number) => number;

/** The four pictures, each drawn for a progress p from 0 (not started) to 1 (finished) */
function Scene({ step, p, ease }: { step: number; p: number; ease: Ease }) {
  const e = (a: number, b: number) => ease(sub(p, a, b));
  if (step === 0) {
    const tags: [string, ColourKey, number, number][] = [["Get fitter", "fitness", -1, -4], ["Sleep better", "laundry", 1, 3], ["Read more", "hobby", -1, -2], ["Keep the kitchen tidy", "cooking", 1, 3]];
    return (
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {tags.map(([n, c, dir, rot], i) => {
          const t = e(i * 0.15, i * 0.15 + 0.45);
          return <span key={n} style={{ opacity: clamp(t * 1.6), transform: `translateX(${(1 - t) * dir * 160}px) rotate(${rot + (1 - t) * dir * 30}deg)` }}>{tag(n, c)}</span>;
        })}
      </div>
    );
  }
  if (step === 1) {
    const rows: [string, Level, string][] = [["10 push-ups", 0, "Daily"], ["20-minute walk", 1, "Weekly"], ["Long hike", 3, "Monthly"]];
    const head = e(0, 0.3);
    return (
      <div className="flex w-full max-w-[290px] flex-col gap-2">
        <span className="self-start" style={{ opacity: clamp(head), transform: `scale(${0.6 + head * 0.4})`, transformOrigin: "left center" }}>{tag("Get fitter", "fitness")}</span>
        {rows.map(([name, l, f], i) => {
          const t = e(0.2 + i * 0.17, 0.55 + i * 0.17);
          return (
            <span key={name} className="flex items-center gap-2.5 rounded-2xl bg-white px-3 py-2"
              style={{ opacity: clamp(t * 1.5), transform: `translate(${(1 - t) * -40}px, ${(1 - t) * -46 * (i + 1)}px) scale(${0.7 + t * 0.3})` }}>
              <Pill level={l} colour="fitness" width={l === 3 ? 30 : 40} />
              <span className="flex-1 text-[13px] font-extrabold">{name}</span>
              <span className="rounded-full bg-chip px-2 py-0.5 text-[11px] font-extrabold text-quiet">{f}</span>
            </span>
          );
        })}
      </div>
    );
  }
  if (step === 2) {
    const moods = ["Low", "Steady", "Bright"];
    const pick = p < 0.25 ? 0 : 1;
    const goal = e(0.3, 0.55);
    const pills: [Level, ColourKey][] = [[0, "fitness"], [1, "hobby"], [0, "cooking"]];
    return (
      <div className="flex w-full max-w-[290px] flex-col items-center gap-3">
        <div className="relative flex w-full rounded-[14px] bg-chip p-1" style={{ opacity: clamp(e(0, 0.12)) }}>
          <span className="absolute bottom-1 top-1 rounded-[11px] bg-white shadow-[0_1px_3px_rgba(30,27,46,0.12)] transition-[left] duration-300"
            style={{ width: "calc((100% - 8px) / 3)", left: `calc(4px + ${pick} * (100% - 8px) / 3)` }} />
          {moods.map((m, i) => <span key={m} className={`relative flex-1 p-2 text-center text-[13px] ${i === pick ? "font-extrabold" : "font-bold text-quiet"}`}>{m}</span>)}
        </div>
        <span className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5" style={{ opacity: clamp(goal), transform: `scale(${0.5 + goal * 0.5})` }}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="6.5" fill="none" stroke="#ECEAF1" strokeWidth="3" />
            <circle cx="9" cy="9" r="6.5" fill="none" stroke="#BFA9EE" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${40.8 * clamp(goal) * 0.6} 40.8`} transform="rotate(-90 9 9)" />
          </svg>
          <span className="text-[13px] font-extrabold">Today's goal · {Math.round(clamp(goal) * 50)} pts</span>
        </span>
        <div className="flex h-12 items-end gap-2">
          {pills.map(([l, c], i) => {
            const t = e(0.5 + i * 0.12, 0.8 + i * 0.12);
            return <span key={i} style={{ opacity: clamp(t * 2), transform: `translateY(${(1 - t) * -90}px) rotate(${(1 - t) * (i - 1) * 40}deg)` }}><Pill level={l} colour={c} width={l ? 76 : 52} /></span>;
          })}
        </div>
      </div>
    );
  }
  const cells: [string, Level, ColourKey, string][] = [["10 push-ups", 0, "fitness", "+10 pts"], ["Dishes", 1, "cooking", "+$3"], ["Read", 0, "hobby", "+10 pts"]];
  const pops = [0.25, 0.48, 0.71];
  const done = sub(p, 0.82, 1);
  return (
    <div className="flex w-full max-w-[300px] flex-col items-center gap-3">
      <div className="bp-foil grid w-full grid-cols-3 rounded-[18px] py-2.5" style={{ backgroundSize: "300px 110px", opacity: clamp(e(0, 0.15)) }}>
        {cells.map(([n, l, c, got], i) => {
          const popped = p >= pops[i];
          const f = sub(p, pops[i], pops[i] + 0.2);
          return (
            <div key={n} className="relative flex flex-col items-center gap-0.5" style={i < 2 ? { borderRight: "1.5px dashed #fff" } : undefined}>
              <span style={{ transform: `scale(${popped ? 1 - Math.sin(Math.min(1, f * 2) * Math.PI) * 0.15 : 1})` }}>
                <Mini scale={0.66}>{popped ? <Popped level={l} seed={n} /> : <Pocket level={l} colour={c} />}</Mini>
              </span>
              <span className={`text-[11px] font-extrabold ${popped ? "opacity-40" : ""}`}>{n}</span>
              {popped && (
                <span className="absolute left-1/2 top-0 whitespace-nowrap rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                  style={{ transform: `translate(-50%, ${-6 - easeOut(f) * 16}px)` }}>{got}</span>
              )}
            </div>
          );
        })}
      </div>
      <span className="flex items-center gap-2 rounded-[16px] border-[1.5px] border-goal-deep bg-goal px-3.5 py-2"
        style={{ opacity: done, transform: `translateY(${(1 - ease(done)) * 24}px) scale(${0.85 + ease(done) * 0.15})` }}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="#1E1B2E" /><path d="M5.5 10.5 8.5 13.5 14.5 7" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span className="text-[13px] font-extrabold">Daily goal reached · 30 pts · $3</span>
      </span>
    </div>
  );
}

const Num = ({ i, style }: { i: number; style?: React.CSSProperties }) => (
  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full text-[17px] font-extrabold text-white" style={{ background: STEPS[i].colour, ...style }}>{i + 1}</span>
);
const Card = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-[150px] items-center justify-center overflow-hidden rounded-[24px] bg-card px-4 py-5">{children}</div>
);

/** Calls `read` on scroll and resize, at most once a frame */
function useOnScroll(read: () => void) {
  useEffect(() => {
    if (reduced()) return;
    let raf = 0;
    const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; read(); }); };
    read();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, [read]);
}

// ---------- B: scroll-driven. Each step's progress follows its position on screen

function ScrubStep({ i }: { i: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(reduced() ? 1 : 0);
  const [read] = useState(() => () => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect(), vh = window.innerHeight;
    setP(clamp((vh * 0.92 - r.top) / (vh * 0.6)));
  });
  useOnScroll(read);
  const head = sub(p, 0, 0.25);
  return (
    <div ref={ref} className="flex flex-col gap-3.5">
      <div className="flex items-start gap-3" style={{ opacity: head, transform: `translateY(${(1 - head) * 16}px)` }}>
        <Num i={i} style={{ transform: `scale(${0.6 + head * 0.4})` }} />
        <p className="m-0 pt-1 text-[17px] font-extrabold leading-snug">{STEPS[i].text}</p>
      </div>
      <Card><Scene step={i} p={sub(p, 0.1, 1)} ease={easeOut} /></Card>
    </div>
  );
}

// ---------- C: springy. Each step plays once, with a bounce, when it comes into view

function SpringStep({ i }: { i: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(reduced() ? 1 : 0);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now(), dur = i === 3 ? 2600 : 1500;
      const tick = (now: number) => { const t = clamp((now - t0) / dur); setP(t); if (t < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.45 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [i]);
  const head = easeBack(sub(p, 0, 0.3));
  return (
    <div ref={ref} className="flex flex-col gap-3.5">
      <div className="flex items-start gap-3" style={{ opacity: clamp(head), transform: `translateX(${(1 - head) * -30}px)` }}>
        <Num i={i} style={{ transform: `scale(${head}) rotate(${(1 - head) * -90}deg)` }} />
        <p className="m-0 pt-1 text-[17px] font-extrabold leading-snug">{STEPS[i].text}</p>
      </div>
      <Card><Scene step={i} p={sub(p, 0.1, 1)} ease={easeBack} /></Card>
    </div>
  );
}

// ---------- A: pinned. The picture stays on screen while you scroll, and changes with each step

function Pinned() {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(reduced() ? 3.999 : 0);
  const [read] = useState(() => () => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect(), vh = window.innerHeight;
    // How far through the four steps, from 0 to just under 4
    setPos(Math.min(3.999, Math.max(0, ((vh * 0.15 - r.top) / (r.height - vh * 0.75)) * 4)));
  });
  useOnScroll(read);
  const step = Math.floor(pos);
  const local = clamp((pos - step) * 1.35);
  return (
    <div ref={ref} className="relative" style={{ height: reduced() ? "auto" : "260vh" }}>
      <div className="sticky flex flex-col gap-4" style={{ top: 72 }}>
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {STEPS.map((s, i) => <span key={i} className="h-1.5 rounded-full transition-all duration-300" style={{ width: i === step ? 22 : 6, background: i <= step ? s.colour : "rgba(30,27,46,.15)" }} />)}
        </div>
        <div key={step} className="fade-in flex items-start gap-3">
          <Num i={step} />
          <p className="m-0 pt-1 text-[17px] font-extrabold leading-snug">{STEPS[step].text}</p>
        </div>
        <Card><div key={step} className="fade-in flex w-full justify-center"><Scene step={step} p={local} ease={easeOut} /></div></Card>
        <span className="text-center text-xs font-bold text-quiet">{step < 3 ? "Keep scrolling" : "Now let's set yours up"}</span>
      </div>
    </div>
  );
}

export function WelcomeStory({ style = "pinned" }: { style?: StoryStyle }) {
  if (style === "pinned") return <div aria-label="How Yoku works"><Pinned /></div>;
  const Step = style === "scrub" ? ScrubStep : SpringStep;
  return (
    <div className="flex flex-col gap-7" aria-label="How Yoku works">
      {STEPS.map((_, i) => <Step key={i} i={i} />)}
    </div>
  );
}
