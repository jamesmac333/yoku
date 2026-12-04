import { useEffect, useRef, useState } from "react";
import { LEVELS, type Level, type PayFrequency } from "../../shared/model.ts";
import { formatCents } from "../../shared/rules.ts";
import { Pill } from "./Pill.tsx";

const dollars = (cents: number) => formatCents(cents).replace(/\.00$/, "");
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A dollar amount that counts up from $0 after a delay */
function CountUp({ cents, delay }: { cents: number; delay: number }) {
  const [shown, setShown] = useState(reduceMotion() ? cents : 0);
  useEffect(() => {
    if (reduceMotion()) return setShown(cents);
    let raf = 0;
    const start = performance.now() + delay, dur = 650;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / dur));
      setShown(Math.round((cents * (1 - Math.pow(1 - k, 3))) / 10) * 10);
      if (k < 1) raf = requestAnimationFrame(tick);
      else setShown(cents);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cents, delay]);
  return <>{dollars(shown)}</>;
}

const periodOf = (f: PayFrequency) => (f === "monthly" ? "month" : f === "weekly" ? "week" : "fortnight");

/** The big reveal: each difficulty's pill drops in and its price counts up, then what that adds up to */
export function PriceReveal({ prices, likelyCents, capCents, payFrequency, scroll = true }: {
  prices: readonly number[]; likelyCents: number; capCents: number; payFrequency: PayFrequency; scroll?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (scroll) ref.current?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "center" }); }, [scroll]);
  const period = periodOf(payFrequency);
  return (
    <div ref={ref} className="price-reveal flex flex-col gap-3.5 rounded-[22px] bg-[#FFE4D2] p-[18px]" aria-live="polite">
      <h2 className="m-0 text-lg font-extrabold">Here's what each task is worth</h2>
      <div className="grid grid-cols-4 gap-2">
        {LEVELS.map((n, i) => (
          <div key={n} className="price-tile flex flex-col items-center gap-1 rounded-2xl bg-white px-1 pb-3 pt-4" style={{ animationDelay: `${150 + i * 160}ms` }}>
            <span className="price-pill" style={{ animationDelay: `${150 + i * 160}ms` }}><Pill level={i as Level} colour="cooking" width={56} /></span>
            <span className="text-xs font-extrabold">{n}</span>
            <span className="text-[19px] font-extrabold tracking-tight"><CountUp cents={prices[i]} delay={350 + i * 160} /></span>
          </div>
        ))}
      </div>
      <span className="price-note text-[13px] font-semibold leading-relaxed text-ink/70">
        On a typical day of household tasks you'll earn about <b className="text-ink">{dollars(Math.min(likelyCents, capCents))}</b> a {period}. Extra tasks and big weeks
        top out at your {dollars(capCents)} cap.
      </span>
    </div>
  );
}
