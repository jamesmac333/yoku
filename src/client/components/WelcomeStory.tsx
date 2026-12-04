import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ColourKey, Level } from "../../shared/model.ts";
import { Pocket, Popped } from "../today/Pack.tsx";
import { COLOUR, Pill } from "./Pill.tsx";

// How Yoku works, as a short story on the first screen of setup. Each step draws itself in
// as it scrolls into view, using the same pills, pockets and colours as the rest of the app.

/** Adds "in" once the element has scrolled into view (straight away if motion is reduced) */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) { setShown(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, shown] as const;
}

/** Parts of a picture that arrive one after another */
const Bit = ({ i, children, className = "", style }: { i: number; children: ReactNode; className?: string; style?: React.CSSProperties }) => (
  <span className={`story-bit ${className}`} style={{ transitionDelay: `${120 + i * 110}ms`, ...style }}>{children}</span>
);

const Mini = ({ scale, children }: { scale: number; children: ReactNode }) => (
  <span className="flex items-center justify-center" style={{ height: 58 * scale, width: 96 * scale }}>
    <span style={{ transform: `scale(${scale})` }}>{children}</span>
  </span>
);

function Step({ n, colour, title, children }: { n: number; colour: string; title: ReactNode; children: ReactNode }) {
  const [ref, shown] = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={`story-step flex flex-col gap-3.5 ${shown ? "in" : ""}`}>
      <div className="flex items-start gap-3">
        <span className="story-num flex h-9 w-9 flex-none items-center justify-center rounded-full text-[17px] font-extrabold text-white" style={{ background: colour }}>{n}</span>
        <p className="story-text m-0 pt-1 text-[17px] font-extrabold leading-snug">{title}</p>
      </div>
      <div className="flex min-h-[132px] items-center justify-center rounded-[24px] bg-card px-4 py-5">{children}</div>
    </div>
  );
}

const habit = (name: string, colour: ColourKey) => (
  <span className="rounded-full px-3.5 py-2 text-sm font-extrabold" style={{ background: COLOUR[colour][0] }}>{name}</span>
);

export function WelcomeStory() {
  return (
    <div className="flex flex-col gap-7" aria-label="How Yoku works">
      <Step n={1} colour="#7B68D9" title="Pick a few healthy habits you want to start or keep track of.">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Bit i={0} className="-rotate-3">{habit("Get fitter", "fitness")}</Bit>
          <Bit i={1} className="rotate-2">{habit("Sleep better", "laundry")}</Bit>
          <Bit i={2} className="-rotate-1">{habit("Read more", "hobby")}</Bit>
          <Bit i={3} className="rotate-3">{habit("Keep the kitchen tidy", "cooking")}</Bit>
        </div>
      </Step>

      <Step n={2} colour="#3FA9BD" title="Break each one into small, achievable tasks you can repeat daily, weekly or monthly.">
        <div className="flex w-full max-w-[290px] flex-col gap-2">
          <Bit i={0} className="self-start">{habit("Get fitter", "fitness")}</Bit>
          {([["10 push-ups", 0, "Daily"], ["20-minute walk", 1, "Weekly"], ["Long hike", 3, "Monthly"]] as [string, Level, string][]).map(([name, l, f], i) => (
            <Bit key={name} i={i + 1} className="flex items-center gap-2.5 rounded-2xl bg-white px-3 py-2">
              <Pill level={l} colour="fitness" width={l === 3 ? 30 : 40} />
              <span className="flex-1 text-[13px] font-extrabold">{name}</span>
              <span className="rounded-full bg-chip px-2 py-0.5 text-[11px] font-extrabold text-quiet">{f}</span>
            </Bit>
          ))}
        </div>
      </Step>

      <Step n={3} colour="#E0A126" title="Each morning, check in with how you're feeling and set a goal for what you can manage today.">
        <div className="flex w-full max-w-[290px] flex-col items-center gap-3">
          <Bit i={0} className="flex w-full rounded-[14px] bg-chip p-1">
            {["Low", "Steady", "Bright"].map((t) => (
              <span key={t} className={`flex-1 rounded-[11px] p-2 text-center text-[13px] ${t === "Steady" ? "bg-white font-extrabold shadow-[0_1px_3px_rgba(30,27,46,0.12)]" : "font-bold text-quiet"}`}>{t}</span>
            ))}
          </Bit>
          <div className="flex items-center gap-3">
            <Bit i={1} className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5">
              <span className="h-3 w-3 rounded-full bg-[#BFA9EE]" /><span className="text-[13px] font-extrabold">Today's goal · 50 pts</span>
            </Bit>
          </div>
          <div className="flex items-end gap-2">
            {([[0, "fitness"], [1, "hobby"], [0, "cooking"]] as [Level, ColourKey][]).map(([l, c], i) => (
              <Bit key={i} i={i + 2} className="story-drop"><Pill level={l} colour={c} width={l ? 76 : 52} /></Bit>
            ))}
          </div>
        </div>
      </Step>

      <Step n={4} colour="#E98A57" title="Get rewarded through the day as you pop each task.">
        <div className="flex w-full max-w-[300px] flex-col items-center gap-3">
          <div className="bp-foil grid w-full grid-cols-3 rounded-[18px] py-2.5" style={{ backgroundSize: "300px 110px" }}>
            {([["10 push-ups", 0, "fitness", "+10 pts"], ["Dishes", 1, "cooking", "+$3"], ["Read", 0, "hobby", null]] as [string, Level, ColourKey, string | null][]).map(([n, l, c, got], i) => (
              <div key={n} className="relative flex flex-col items-center gap-0.5" style={i < 2 ? { borderRight: "1.5px dashed #fff" } : undefined}>
                <Mini scale={0.66}>{got ? <Popped level={l} seed={n} /> : <Pocket level={l} colour={c} />}</Mini>
                <span className={`text-[11px] font-extrabold ${got ? "opacity-40" : ""}`}>{n}</span>
                {got && <Bit i={i + 1} className="absolute -top-2 right-1 rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-extrabold text-white">{got}</Bit>}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Bit i={3} className="rounded-full border-[1.5px] border-goal-deep bg-goal px-3 py-1.5 text-[13px] font-extrabold">Points for habits</Bit>
            <Bit i={4} className="rounded-full border-[1.5px] border-[#FFA982] bg-[#FFE4D2] px-3 py-1.5 text-[13px] font-extrabold">Pocket money for jobs at home</Bit>
          </div>
        </div>
      </Step>
    </div>
  );
}
