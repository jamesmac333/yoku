import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Settings, WeekWrap as Wrap } from "../../shared/model.ts";
import { formatCents, paysMoney } from "../../shared/rules.ts";
import { api } from "../api.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { CloseIcon, PrimaryButton } from "../components/ui.tsx";
import { useLockedPage, useSlideDownOnClose } from "../components/viewport.ts";
import { Pocket } from "./Pack.tsx";

const SEEN = "yoku.wrapSeen";
const weekday = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "long", timeZone: "UTC" });
const short = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-NZ", { day: "numeric", month: "short", timeZone: "UTC" });
const seen = () => { try { return localStorage.getItem(SEEN); } catch { return null; } };

/**
 * On Sunday (and Monday, for anyone who missed it) a card at the top of Today offers a look back at the week.
 * It goes once you've seen it.
 */
export function WrapCard({ date, settings }: { date: string; settings: Settings }) {
  const dow = new Date(date + "T12:00:00Z").getUTCDay();
  const [wrap, setWrap] = useState<Wrap | null>(null);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (dow !== 0 && dow !== 1) return;
    api.weekWrap().then((w) => { if (w.pops > 0 && seen() !== w.end) setWrap(w); }).catch(() => {});
  }, [date, dow]);
  if (!wrap || hidden) return null;
  const show = () => {
    setOpen(true);
    try { localStorage.setItem(SEEN, wrap.end); } catch { /* storage unavailable */ }
  };
  const picks = wrap.pills.slice(-3);
  return (
    <>
      <button type="button" onClick={show}
        className="added-pop flex w-full items-center gap-3.5 rounded-[24px] border-0 bg-goal p-4 text-left text-ink shadow-[inset_0_0_0_2px_#BFA9EE]">
        <span className="flex flex-none -space-x-3" aria-hidden="true">
          {picks.map((p, i) => <span key={i} className="flex h-11 w-11 items-center justify-center rounded-full bg-white ring-2 ring-goal"><Pill level={p.level} colour={p.colour} width={28} /></span>)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-extrabold">{dow === 0 ? "Your week is wrapped" : "Last week, wrapped"}</span>
          <span className="text-xs font-bold text-ink/60">{wrap.pops} pill{wrap.pops === 1 ? "" : "s"}{settings.personalOn && wrap.points ? ` · ${wrap.points} points` : ""}{paysMoney(settings) && wrap.cents ? ` · ${formatCents(wrap.cents)}` : ""}</span>
        </span>
        <span className="flex-none rounded-full bg-ink px-3.5 py-2 text-[13px] font-extrabold text-white">See it</span>
      </button>
      {open && <WrapStory wrap={wrap} settings={settings} onClose={() => { setOpen(false); setHidden(true); }} />}
    </>
  );
}

function WrapStory({ wrap, settings, onClose }: { wrap: Wrap; settings: Settings; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useLockedPage();
  useSlideDownOnClose(ref);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const steps = [<Popped key="a" wrap={wrap} settings={settings} />, <BigDay key="b" wrap={wrap} settings={settings} />, <Kind key="c" wrap={wrap} />];
  const bg = ["#F2EEFC", "#FFF6E2", "#EAF6EF"][step];
  const last = step === steps.length - 1;
  return (
    <div ref={ref} className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Your week">
      <div className="sheet-panel sheet-in absolute inset-0 overflow-y-auto transition-colors duration-300" style={{ background: bg }}>
        <main className="mx-auto flex min-h-full max-w-[460px] flex-col gap-5 px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),20px)]">
          <div className="flex items-center gap-3">
            <div className="flex flex-1 gap-1.5" aria-hidden="true">
              {steps.map((_, i) => <button key={i} type="button" tabIndex={-1} onClick={() => setStep(i)} className={`h-1.5 flex-1 rounded-full border-0 p-0 ${i <= step ? "bg-ink" : "bg-ink/15"}`} />)}
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className="flex h-9 w-9 flex-none items-center justify-center rounded-full border-0 bg-white/70 text-ink"><CloseIcon /></button>
          </div>
          <span className="text-xs font-extrabold uppercase tracking-[0.08em] text-ink/60">Your week · {short(wrap.start)} – {short(wrap.end)}</span>
          <div key={step} className="added-pop flex flex-col gap-5" aria-live="polite">{steps[step]}</div>
          <div className="mt-auto flex flex-col gap-1 pt-4">
            <PrimaryButton onClick={() => (last ? onClose() : setStep(step + 1))}>{last ? "Start next week" : "Next"}</PrimaryButton>
            {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="border-0 bg-transparent p-2 text-sm font-extrabold text-ink/70">Back</button>}
          </div>
        </main>
      </div>
    </div>
  );
}

const Tile = ({ big, small }: { big: ReactNode; small: string }) => (
  <div className="flex flex-1 flex-col rounded-[20px] bg-white p-4"><span className="text-[28px] font-extrabold leading-none">{big}</span><span className="text-xs font-bold text-quiet">{small}</span></div>
);

function Popped({ wrap, settings }: { wrap: Wrap; settings: Settings }) {
  return (
    <>
      <h1 className="m-0 text-[44px] font-extrabold leading-[1] tracking-[-0.03em]">You popped<br /><span className="text-[96px] leading-[1.05]">{wrap.pops}</span><br />pill{wrap.pops === 1 ? "" : "s"} this week</h1>
      <div className="bp-foil grid grid-cols-4 gap-y-3 rounded-[24px] p-4 [&_svg]:h-auto [&_svg]:w-full" aria-hidden="true">
        {wrap.pills.map((p, i) => <span key={i} className="px-1"><Pocket level={p.level} colour={p.colour} /></span>)}
      </div>
      <div className="flex gap-2.5">
        {settings.personalOn && <Tile big={wrap.points} small="points" />}
        {paysMoney(settings) && <Tile big={formatCents(wrap.cents)} small="household money" />}
        {!settings.personalOn && !paysMoney(settings) && <Tile big={wrap.points} small="points" />}
      </div>
    </>
  );
}

function BigDay({ wrap, settings }: { wrap: Wrap; settings: Settings }) {
  const val = (d: Wrap["days"][number]) => (settings.personalOn ? d.points : paysMoney(settings) ? d.cents : d.pops);
  const max = Math.max(1, ...wrap.days.map(val));
  const top = wrap.topHabit;
  return (
    <>
      <h1 className="m-0 text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em]">{wrap.bestDay ? `${weekday(wrap.bestDay)} was your big day` : "Your week"}</h1>
      <div className="flex h-[170px] items-end gap-2 rounded-[24px] bg-white p-4" role="img"
        aria-label={wrap.days.map((d) => `${weekday(d.date)} ${d.pops} pops`).join(", ")}>
        {wrap.days.map((d) => {
          const best = d.date === wrap.bestDay;
          const v = val(d);
          return (
            <span key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="text-[11px] font-extrabold text-quiet">{v ? (settings.personalOn || !paysMoney(settings) ? v : formatCents(v).replace(".00", "")) : ""}</span>
              <span className="w-full rounded-[10px]" style={{ height: Math.max(6, (v / max) * 100), background: best ? "#E3A52E" : "#FFDB94" }} />
              <span className={`text-xs font-extrabold ${best ? "" : "text-quiet"}`}>{weekday(d.date).slice(0, 1)}</span>
            </span>
          );
        })}
      </div>
      {top && (
        <>
          <span className="-mb-2 text-xs font-extrabold uppercase tracking-[0.06em] text-ink/60">Most popped habit</span>
          <div className="flex items-center gap-3.5 rounded-[24px] p-4" style={{ background: COLOUR[top.colour][0], boxShadow: `inset 0 0 0 2px ${COLOUR[top.colour][1]}` }}>
            <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-white/70"><Pill level={1} colour={top.colour} width={40} /></span>
            <span className="flex flex-col"><span className="text-xl font-extrabold">{top.name}</span>
              <span className="text-[13px] font-bold text-ink/60">{top.pops} pop{top.pops === 1 ? "" : "s"}{top.topTaskPops > 1 ? ` · ${top.topTask} ${top.topTaskPops} times` : ""}</span></span>
          </div>
        </>
      )}
      {wrap.firsts.length > 0 && (
        <span className="text-sm font-semibold leading-relaxed text-ink/70">
          New this week: {wrap.firsts.slice(0, 3).map((f, i) => <span key={f.name}>{i ? ", " : ""}<span className="font-extrabold text-ink">{f.name}</span></span>)}
          {wrap.firsts.length === 1 ? `, popped for the first time on ${weekday(wrap.firsts[0].date)}.` : ", all popped for the first time."}
        </span>
      )}
    </>
  );
}

function Kind({ wrap }: { wrap: Wrap }) {
  const felt = wrap.moods.low + wrap.moods.steady + wrap.moods.bright;
  const missed = 7 - wrap.activeDays;
  const lows = wrap.moods.low;
  const title = lows > 0 && wrap.lowDaysWithPops === lows ? "You showed up on the hard days too"
    : wrap.activeDays >= 5 ? "Little by little, most days" : "Every pill counts";
  return (
    <>
      <h1 className="m-0 text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em]">{title}</h1>
      {felt > 0 && (
        <div className="flex flex-col gap-3 rounded-[24px] bg-white p-4">
          <span className="text-sm font-extrabold">How you felt</span>
          <div className="flex h-9 overflow-hidden rounded-full">
            {([["low", "#D9D6E2"], ["steady", "#C4E3F5"], ["bright", "#FFDB94"]] as const).filter(([k]) => wrap.moods[k]).map(([k, c]) => (
              <span key={k} className="flex items-center justify-center whitespace-nowrap px-2 text-xs font-extrabold" style={{ flex: wrap.moods[k], background: c }}>{wrap.moods[k]} {k}</span>
            ))}
          </div>
          {lows > 0 && (
            <span className="text-[13px] font-semibold leading-relaxed text-quiet">
              {wrap.lowDaysWithPops === lows
                ? `${lows === 1 ? "On your low day" : lows === 2 ? "Both low days" : `All ${lows} low days`}, you still popped something. That's the habit doing its job.`
                : `Low days happen. You still popped something on ${wrap.lowDaysWithPops} of ${lows}.`}
            </span>
          )}
        </div>
      )}
      <div className="flex flex-col gap-2 rounded-[24px] bg-white p-4">
        <span className="text-sm font-extrabold">Days with a pop</span>
        <div className="flex gap-1.5" aria-label={`${wrap.activeDays} of 7 days`} role="img">
          {wrap.days.map((d) => <span key={d.date} className={`flex h-9 flex-1 items-center justify-center rounded-xl text-xs font-extrabold ${d.pops ? "bg-[#CFE5C3]" : "bg-chip text-quiet"}`}>{weekday(d.date).slice(0, 1)}</span>)}
        </div>
      </div>
      <span className="text-sm font-semibold leading-relaxed text-ink/70">
        {missed === 0 ? "Something popped every single day. Lovely." : `Missed ${missed === 1 ? `${weekday(wrap.days.find((d) => !d.pops)!.date)}` : `${missed} days`}? No worries. Nothing was lost.`}
      </span>
    </>
  );
}
