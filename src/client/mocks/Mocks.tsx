// Design mock-ups only (dev, ?mock=…): rewards shop and weekly wrap. Static data, nothing saved.
import { useEffect, type ReactNode } from "react";
import type { ColourKey, Level } from "../../shared/model.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { BottomBar, CheckIcon, ChevronIcon, CloseIcon, DashedAdd, MinusIcon, PlusIcon, PrimaryButton } from "../components/ui.tsx";
import { Pocket, Popped } from "../today/Pack.tsx";

const BALANCE = 1240;
const REWARDS: { name: string; cost: number; colour: ColourKey; level: Level; note?: string }[] = [
  { name: "Takeaway night", cost: 300, colour: "cooking", level: 1 },
  { name: "New watercolour paints", cost: 900, colour: "hobby", level: 2 },
  { name: "Cinema with a friend", cost: 1400, colour: "social", level: 2 },
  { name: "Weekend away", cost: 5000, colour: "garden", level: 3, note: "A big one. About 7 weeks of your usual points." },
];

function Phone({ section, children }: { section?: "you" | "bank"; children: ReactNode }) {
  useEffect(() => { document.documentElement.dataset.section = section ?? "today"; }, [section]);
  return <div className="relative mx-auto min-h-screen max-w-[430px]">{children}</div>;
}

const Bar = ({ pct, colour = "var(--color-accent)" }: { pct: number; colour?: string }) => (
  <span className="block h-2.5 w-full overflow-hidden rounded-full bg-chip"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: colour }} /></span>
);

function RewardCard({ r }: { r: (typeof REWARDS)[number] }) {
  const can = BALANCE >= r.cost;
  const [light, deep] = COLOUR[r.colour];
  return (
    <div className="flex flex-col gap-3 rounded-[20px] bg-card p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl" style={{ background: light }}><Pill level={r.level} colour={r.colour} width={34} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-extrabold">{r.name}</span>
          <span className="text-xs font-bold text-quiet">{r.cost.toLocaleString()} pts</span>
        </span>
        {can
          ? <button type="button" className="rounded-full border-0 bg-ink px-4 py-2 text-[13px] font-extrabold text-white">Claim</button>
          : <span className="text-xs font-extrabold text-quiet">{(r.cost - BALANCE).toLocaleString()} to go</span>}
      </div>
      {!can && <Bar pct={(BALANCE / r.cost) * 100} colour={deep} />}
      {r.note && <span className="text-xs font-semibold text-quiet">{r.note}</span>}
    </div>
  );
}

/** You tab → Rewards */
function Rewards() {
  return (
    <Phone section="you">
      <main className="flex flex-col gap-4 px-5 pb-12 pt-8">
        <div className="flex items-center gap-2 text-sm font-bold text-quiet"><ChevronIcon dir="left" /> You</div>
        <h1 className="m-0 text-[34px] font-extrabold leading-none tracking-[-0.02em]">Rewards</h1>
        <section className="flex flex-col gap-1 rounded-[24px] bg-hero p-[22px]">
          <span className="text-sm font-bold">Points to spend</span>
          <span className="text-[52px] font-extrabold leading-none tracking-[-0.03em]">{BALANCE.toLocaleString()}</span>
          <span className="text-[13px] font-bold text-ink/60">+180 this week · from your personal habits</span>
        </section>
        <span className="-mb-1 mt-1 text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Your rewards</span>
        {REWARDS.map((r) => <RewardCard key={r.name} r={r} />)}
        <DashedAdd colour="#9C82E6" onClick={() => {}}>New reward</DashedAdd>
        <span className="-mb-1 mt-2 text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Claimed</span>
        <div className="flex flex-col rounded-[20px] bg-card px-4">
          {[["Takeaway night", 300, "28 Nov"], ["Lie-in, no alarm", 150, "16 Nov"], ["Takeaway night", 300, "2 Nov"]].map(([n, c, d], i) => (
            <div key={i} className={`flex items-center justify-between py-3.5 ${i ? "border-t border-line" : ""}`}>
              <span className="flex flex-col"><span className="text-sm font-extrabold">{n}</span><span className="text-xs font-semibold text-quiet">{d}</span></span>
              <span className="text-sm font-extrabold text-quiet">−{c} pts</span>
            </div>
          ))}
        </div>
        <span className="text-center text-xs font-semibold text-quiet">Points you spend still count in your stats.</span>
      </main>
    </Phone>
  );
}

function SheetFrame({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end">
      <div className="absolute inset-0 bg-[rgba(30,27,46,0.38)]" />
      <div className="relative flex max-h-[88vh] w-full flex-col gap-4 overflow-y-auto rounded-t-[28px] bg-white px-5 pb-8 pt-3 [--color-card:#f6f5fa] [--color-chip:#f3f2f7]">
        <span className="mx-auto h-[5px] w-10 rounded-full bg-[#D9D6E2]" />
        {children}
      </div>
    </div>
  );
}

/** Claiming a reward */
function Claim() {
  const r = REWARDS[0], [light] = COLOUR[r.colour];
  return (
    <>
      <Rewards />
      <SheetFrame>
        <div className="flex justify-end"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-card"><CloseIcon /></span></div>
        <div className="-mt-6 flex flex-col items-center gap-3 text-center">
          <span className="flex h-24 w-24 items-center justify-center rounded-[28px]" style={{ background: light }}><Pill level={r.level} colour={r.colour} width={64} /></span>
          <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Claim a reward</span>
          <h2 className="m-0 text-[28px] font-extrabold leading-tight">{r.name}</h2>
          <span className="max-w-[280px] text-sm font-semibold leading-relaxed text-quiet">Go and enjoy it. You popped 31 pills this week to get here.</span>
        </div>
        <div className="flex flex-col rounded-[20px] bg-card px-4">
          {[["Points now", BALANCE.toLocaleString()], ["This reward", `−${r.cost}`], ["Left after", (BALANCE - r.cost).toLocaleString()]].map(([a, b], i) => (
            <div key={a} className={`flex justify-between py-3 text-sm ${i ? "border-t border-line" : ""} ${i === 2 ? "font-extrabold" : "font-bold"}`}><span>{a}</span><span>{b}</span></div>
          ))}
        </div>
        <label className="flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3.5">
          <span className="flex flex-col"><span className="text-[15px] font-extrabold">Keep it for next time</span><span className="text-xs font-medium text-quiet">It goes back on your list after you claim it</span></span>
          <span className="relative h-[30px] w-[52px] flex-none rounded-full bg-ink"><span className="absolute left-[25px] top-[3px] h-6 w-6 rounded-full bg-white" /></span>
        </label>
        <BottomBar><PrimaryButton>Claim for {r.cost} pts</PrimaryButton></BottomBar>
      </SheetFrame>
    </>
  );
}

/** Adding a reward: cost suggestions in days of your usual points */
function NewReward() {
  return (
    <>
      <Rewards />
      <SheetFrame>
        <div className="flex items-start justify-between"><h2 className="m-0 text-xl font-extrabold">New reward</h2><span className="flex h-9 w-9 items-center justify-center rounded-full bg-card"><CloseIcon /></span></div>
        <label className="flex flex-col gap-2"><span className="text-lg font-extrabold">What's the treat?</span>
          <span className="rounded-2xl border-[1.5px] border-ink px-4 py-3.5 text-base font-bold">New running shoes</span></label>
        <span className="text-lg font-extrabold">How many points?</span>
        <span className="-mt-2 text-xs font-semibold text-quiet">You usually earn about 110 points a day.</span>
        <div className="grid grid-cols-2 gap-2.5">
          {[["Small", 300, "about 3 days", 0], ["Medium", 800, "about a week", 1], ["Big", 2000, "about 3 weeks", 2], ["Huge", 5000, "about 7 weeks", 3]].map(([t, c, d, l]) => (
            <span key={t as string} className={`flex flex-col items-start gap-1 rounded-[18px] p-3.5 ${t === "Big" ? "bg-goal shadow-[inset_0_0_0_2px_#9C82E6]" : "bg-card"}`}>
              <Pill level={l as Level} colour="goal" width={30} />
              <span className="text-[15px] font-extrabold">{t} · {(c as number).toLocaleString()}</span>
              <span className="text-xs font-semibold text-quiet">{d}</span>
            </span>
          ))}
        </div>
        <span className="text-[13px] font-bold text-quiet">Or type your own amount</span>
        <BottomBar><PrimaryButton>Add reward</PrimaryButton></BottomBar>
      </SheetFrame>
    </>
  );
}

/* ---------------- Weekly wrap ---------------- */

const WEEK = [{ d: "M", p: 90 }, { d: "T", p: 140 }, { d: "W", p: 210 }, { d: "T", p: 60 }, { d: "F", p: 120 }, { d: "S", p: 0 }, { d: "S", p: 150 }];
const POPS: [ColourKey, Level][] = [["hobby", 0], ["fitness", 2], ["cooking", 1], ["hobby", 1], ["learning", 0], ["fitness", 0], ["cleaning", 0], ["hobby", 3], ["creative", 1], ["fitness", 1], ["cooking", 0], ["garden", 2]];

function Story({ step, bg, children, button }: { step: number; bg: string; children: ReactNode; button: string }) {
  return (
    <Phone>
      <main className="flex min-h-screen flex-col gap-5 px-5 pb-8 pt-5" style={{ background: bg }}>
        <div className="flex items-center gap-2">
          <div className="flex flex-1 gap-1.5">{[0, 1, 2].map((i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-ink" : "bg-ink/15"}`} />)}</div>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/70"><CloseIcon /></span>
        </div>
        <span className="text-xs font-extrabold uppercase tracking-[0.08em] text-ink/60">Your week · 30 Nov – 6 Dec</span>
        {children}
        <div className="mt-auto"><PrimaryButton>{button}</PrimaryButton></div>
      </main>
    </Phone>
  );
}

function Wrap1() {
  return (
    <Story step={0} bg="#F2EEFC" button="Next">
      <h1 className="m-0 text-[44px] font-extrabold leading-[1] tracking-[-0.03em]">You popped<br /><span className="text-[96px] leading-[1.05]">31</span><br />pills this week</h1>
      <div className="bp-foil grid grid-cols-4 gap-y-3 rounded-[24px] p-4 [&_svg]:h-auto [&_svg]:w-full">
        {POPS.map(([c, l], i) => <span key={i} className="px-1">{i % 5 === 3 ? <Popped level={l} seed={`w${i}`} /> : <Pocket level={l} colour={c} />}</span>)}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col rounded-[20px] bg-white p-4"><span className="text-[28px] font-extrabold leading-none">770</span><span className="text-xs font-bold text-quiet">points</span></div>
        <div className="flex flex-col rounded-[20px] bg-white p-4"><span className="text-[28px] font-extrabold leading-none">$18.50</span><span className="text-xs font-bold text-quiet">household money</span></div>
      </div>
    </Story>
  );
}

function Wrap2() {
  const max = Math.max(...WEEK.map((w) => w.p));
  const [light, deep] = COLOUR.hobby;
  return (
    <Story step={1} bg="#FFF6E2" button="Next">
      <h1 className="m-0 text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em]">Wednesday was your big day</h1>
      <div className="flex h-[170px] items-end gap-2 rounded-[24px] bg-white p-4">
        {WEEK.map((w, i) => (
          <span key={i} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-[11px] font-extrabold text-quiet">{w.p || ""}</span>
            <span className="w-full rounded-[10px]" style={{ height: Math.max(6, (w.p / max) * 104), background: i === 2 ? "#E3A52E" : "#FFDB94" }} />
            <span className={`text-xs font-extrabold ${i === 2 ? "" : "text-quiet"}`}>{w.d}</span>
          </span>
        ))}
      </div>
      <span className="-mb-2 text-xs font-extrabold uppercase tracking-[0.06em] text-ink/60">Most popped habit</span>
      <div className="flex items-center gap-3.5 rounded-[24px] p-4" style={{ background: light, boxShadow: `inset 0 0 0 2px ${deep}` }}>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/70"><Pill level={1} colour="hobby" width={40} /></span>
        <span className="flex flex-col"><span className="text-xl font-extrabold">Hobby</span><span className="text-[13px] font-bold text-ink/60">9 pops · Read 20 pages 5 times</span></span>
      </div>
      <span className="text-sm font-semibold leading-relaxed text-ink/70">Something new this week: <span className="font-extrabold text-ink">Go for a run</span>, popped for the first time on Tuesday.</span>
    </Story>
  );
}

function Wrap3() {
  return (
    <Story step={2} bg="#EAF6EF" button="Start next week">
      <h1 className="m-0 text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em]">You showed up on the hard days too</h1>
      <div className="flex flex-col gap-3 rounded-[24px] bg-white p-4">
        <span className="text-sm font-extrabold">How you felt</span>
        <div className="flex h-9 overflow-hidden rounded-full">
          <span className="flex flex-[2] items-center justify-center bg-[#D9D6E2] text-xs font-extrabold">2 low</span>
          <span className="flex flex-[4] items-center justify-center bg-[#C4E3F5] text-xs font-extrabold">4 steady</span>
          <span className="flex flex-[1] items-center justify-center bg-[#FFDB94] text-xs font-extrabold">1 bright</span>
        </div>
        <span className="text-[13px] font-semibold leading-relaxed text-quiet">Both low days, you still popped something. That's the habit doing its job.</span>
      </div>
      <div className="flex flex-col gap-2.5 rounded-[24px] bg-white p-4">
        <span className="flex items-center justify-between text-sm font-extrabold"><span>Takeaway night</span><span className="rounded-full bg-ink px-3 py-1 text-xs text-white">Ready to claim</span></span>
        <span className="flex items-center justify-between text-sm font-extrabold"><span>New watercolour paints</span><span className="text-xs text-quiet">340 pts to go</span></span>
        <Bar pct={62} colour="#FFBC52" />
      </div>
      <span className="text-sm font-semibold leading-relaxed text-ink/70">Skipped Saturday? No worries. Nothing was lost.</span>
    </Story>
  );
}

/** Where the wrap appears: a card at the top of Today on Sunday */
function WrapCard() {
  return (
    <Phone>
      <main className="flex flex-col gap-4 px-5 pt-8">
        <div className="flex items-end justify-between"><span className="flex flex-col"><span className="text-[34px] font-extrabold leading-none tracking-[-0.02em]">Sunday</span><span className="text-sm font-medium text-quiet">6 December</span></span></div>
        <div className="flex items-center gap-3.5 rounded-[24px] bg-goal p-4 shadow-[inset_0_0_0_2px_#BFA9EE]">
          <span className="flex -space-x-3">{(["hobby", "fitness", "cooking"] as ColourKey[]).map((c, i) => <span key={c} className="flex h-11 w-11 items-center justify-center rounded-full bg-white ring-2 ring-goal"><Pill level={(i % 3) as Level} colour={c} width={28} /></span>)}</span>
          <span className="flex flex-1 flex-col"><span className="text-[15px] font-extrabold">Your week is wrapped</span><span className="text-xs font-bold text-ink/60">31 pills · 770 points · 1 reward ready</span></span>
          <span className="rounded-full bg-ink px-3.5 py-2 text-[13px] font-extrabold text-white">See it</span>
        </div>
        <div className="bp-foil h-[300px] rounded-[24px] opacity-60" />
      </main>
    </Phone>
  );
}


/* ---------------- Treat market ---------------- */

const SHELF: { name: string; cost: number; colour: ColourKey; level: Level }[] = [
  { name: "Takeaway night", cost: 300, colour: "cooking", level: 1 },
  { name: "Lie-in, no alarm", cost: 150, colour: "laundry", level: 0 },
  { name: "Fancy coffee", cost: 80, colour: "pets", level: 0 },
  { name: "Watercolour paints", cost: 900, colour: "hobby", level: 2 },
  { name: "Cinema night", cost: 1400, colour: "social", level: 2 },
];

const Wallet = ({ pts }: { pts: number }) => (
  <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-extrabold shadow-[0_1px_3px_rgba(30,27,46,0.1)]">
    <span className="h-3.5 w-3.5 rounded-full bg-[#9C82E6] shadow-[inset_0_-2px_0_rgba(0,0,0,.15)]" />{pts.toLocaleString()} pts
  </span>
);

/** A gumball-style capsule machine full of little pills */
function Machine({ size = 120 }: { size?: number }) {
  const bits: [ColourKey, number, number, number][] = [["cooking", 22, 30, -20], ["hobby", 52, 22, 15], ["social", 36, 52, 40], ["fitness", 64, 48, -35], ["laundry", 18, 58, 70], ["garden", 50, 70, 5], ["creative", 74, 70, -60], ["pets", 30, 78, 25]];
  return (
    <span className="relative block flex-none" style={{ width: size, height: size * 1.25 }} aria-hidden="true">
      <span className="absolute inset-x-0 top-0 block aspect-square overflow-hidden rounded-full border-[3px] border-white/90 bg-white/45 shadow-[inset_0_-8px_16px_rgba(30,27,46,.08)]">
        {bits.map(([c, x, y, r], i) => <span key={i} className="absolute" style={{ left: `${x - 12}%`, top: `${y - 10}%`, transform: `rotate(${r}deg)` }}><Pill level={(i % 3) as Level} colour={c} width={size * 0.26} /></span>)}
        <span className="absolute left-[18%] top-[12%] h-[18%] w-[10%] rotate-[25deg] rounded-full bg-white/80" />
      </span>
      <span className="absolute inset-x-[14%] bottom-0 flex h-[30%] items-center justify-center rounded-b-[18px] rounded-t-[8px] bg-[#9C82E6]">
        <span className="h-[44%] w-[34%] rounded-full bg-[#7D63C9] shadow-[inset_0_2px_0_rgba(0,0,0,.2)]" />
      </span>
    </span>
  );
}

function TreatTile({ t, wallet }: { t: (typeof SHELF)[number]; wallet: number }) {
  const [light, deep] = COLOUR[t.colour];
  const can = wallet >= t.cost;
  return (
    <div className="flex flex-col gap-2.5 rounded-[22px] bg-card p-3">
      <span className="relative flex h-[92px] items-center justify-center rounded-[16px]" style={{ background: light }}>
        <span className={can ? "" : "opacity-50 grayscale-[.4]"}><Pill level={t.level} colour={t.colour} width={84} /></span>
        <span className="absolute -right-1 -top-1.5 rotate-6 rounded-[10px] px-2 py-1 text-xs font-extrabold text-white shadow-[0_2px_4px_rgba(30,27,46,.18)]" style={{ background: can ? "#1E1B2E" : "#9C98AE" }}>{t.cost} pts</span>
      </span>
      <span className="min-h-[38px] px-1 text-sm font-extrabold leading-tight">{t.name}</span>
      {can
        ? <span className="flex justify-center rounded-full py-2 text-[13px] font-extrabold" style={{ background: light, boxShadow: `inset 0 0 0 1.5px ${deep}` }}>Buy</span>
        : <span className="flex justify-center rounded-full bg-chip py-2 text-[13px] font-extrabold text-quiet">{(t.cost - wallet).toLocaleString()} more</span>}
    </div>
  );
}

function Ticket({ name, colour, level, used }: { name: string; colour: ColourKey; level: Level; used?: string }) {
  const [light, deep] = COLOUR[colour];
  return (
    <div className={`relative flex items-stretch overflow-hidden rounded-[18px] ${used ? "opacity-55" : ""}`} style={{ background: light }}>
      <span className="flex w-[70px] flex-none items-center justify-center border-r-2 border-dashed" style={{ borderColor: deep }}><Pill level={level} colour={colour} width={48} /></span>
      <span className="flex flex-1 flex-col justify-center px-3.5 py-3"><span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-ink/55">Treat ticket</span><span className="text-[15px] font-extrabold">{name}</span></span>
      <span className="flex items-center pr-3.5">{used ? <span className="text-xs font-extrabold text-ink/60">Enjoyed {used}</span> : <span className="rounded-full bg-ink px-3.5 py-2 text-[13px] font-extrabold text-white">Use it</span>}</span>
      <span className="absolute -top-2 left-[62px] h-4 w-4 rounded-full" style={{ background: "var(--color-page)" }} />
      <span className="absolute -bottom-2 left-[62px] h-4 w-4 rounded-full" style={{ background: "var(--color-page)" }} />
    </div>
  );
}

function Market() {
  return (
    <Phone section="you">
      <main className="flex flex-col gap-4 px-5 pb-12 pt-8">
        <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-bold text-quiet"><ChevronIcon dir="left" /> You</span><Wallet pts={BALANCE} /></div>
        <h1 className="m-0 text-[34px] font-extrabold leading-none tracking-[-0.02em]">Treat market</h1>
        <section className="flex items-center gap-4 overflow-hidden rounded-[24px] bg-hero p-4 pr-3">
          <Machine size={96} />
          <span className="flex flex-1 flex-col gap-1.5">
            <span className="text-lg font-extrabold leading-tight">Surprise me</span>
            <span className="text-xs font-semibold leading-snug text-ink/65">A random treat from your shelf. Could be a big one.</span>
            <span className="mt-1 self-start rounded-full bg-ink px-3.5 py-2 text-[13px] font-extrabold text-white">Spin · 250 pts</span>
          </span>
        </section>
        <span className="-mb-1 mt-1 flex items-center justify-between text-xs font-extrabold uppercase tracking-[0.06em] text-quiet"><span>Your shelf</span><span className="normal-case tracking-normal">Prices you set</span></span>
        <div className="grid grid-cols-2 gap-3">
          {SHELF.map((t) => <TreatTile key={t.name} t={t} wallet={BALANCE} />)}
          <button type="button" className="flex flex-col items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-[#9C82E6] bg-white/50 p-3 text-sm font-extrabold text-ink">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#9C82E6] text-white"><PlusIcon size={14} /></span>Stock a treat
          </button>
        </div>
        <span className="-mb-1 mt-2 text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Your treats · 2 to use</span>
        <Ticket name="Takeaway night" colour="cooking" level={1} />
        <Ticket name="Fancy coffee" colour="pets" level={0} />
        <Ticket name="Lie-in, no alarm" colour="laundry" level={0} used="29 Nov" />
      </main>
    </Phone>
  );
}

function Buy() {
  const t = SHELF[0], [light, deep] = COLOUR[t.colour];
  return (
    <>
      <Market />
      <SheetFrame>
        <div className="flex justify-end"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-card"><CloseIcon /></span></div>
        <div className="-mt-6 flex flex-col items-center gap-2 text-center">
          <span className="relative flex h-28 w-28 items-center justify-center rounded-full" style={{ background: light, boxShadow: `inset 0 0 0 3px ${deep}` }}>
            <Pill level={t.level} colour={t.colour} width={84} />
            <span className="absolute -right-2 top-1 rotate-6 rounded-[10px] bg-ink px-2.5 py-1 text-sm font-extrabold text-white">{t.cost} pts</span>
          </span>
          <h2 className="m-0 mt-2 text-[28px] font-extrabold leading-tight">{t.name}</h2>
          <span className="max-w-[290px] text-sm font-semibold leading-relaxed text-quiet">It goes in Your treats as a ticket. Use it tonight, or save it for whenever.</span>
        </div>
        <div className="flex items-center justify-center gap-3 rounded-[20px] bg-card p-4 text-sm font-extrabold">
          <Wallet pts={BALANCE} /><span className="text-quiet">→</span><Wallet pts={BALANCE - t.cost} />
        </div>
        <div className="flex items-center justify-between rounded-[20px] bg-card px-4 py-3">
          <span className="text-[15px] font-extrabold">How many?</span>
          <span className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-white"><MinusIcon /></span><span className="w-5 text-center text-[17px] font-extrabold">1</span><span className="flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line bg-white"><PlusIcon /></span></span>
        </div>
        <BottomBar><PrimaryButton>Buy for {t.cost} pts</PrimaryButton></BottomBar>
      </SheetFrame>
    </>
  );
}

function Spin() {
  const t = SHELF[3], [light, deep] = COLOUR[t.colour];
  const dots = ["#FFB3C8", "#FFDB94", "#A8DCE6", "#CFE5C3", "#E4DAFA", "#FFCBB0"];
  return (
    <Phone section="you">
      <main className="relative flex min-h-screen flex-col items-center gap-4 overflow-hidden px-5 pb-8 pt-6 text-center">
        <div className="flex w-full justify-between"><Wallet pts={BALANCE - 250} /><span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/70"><CloseIcon /></span></div>
        {Array.from({ length: 22 }, (_, i) => <span key={i} className="absolute h-2.5 w-2.5 rounded-full" style={{ background: dots[i % 6], left: `${(i * 37) % 96}%`, top: `${10 + ((i * 53) % 40)}%`, transform: `scale(${0.7 + (i % 3) * 0.3})` }} />)}
        <span className="mt-6 text-xs font-extrabold uppercase tracking-[0.1em] text-quiet">Out it pops… a big one</span>
        {/* Capsule cracked open */}
        <span className="relative mt-2 flex h-[220px] w-[220px] items-center justify-center">
          <span className="absolute left-2 top-6 h-[100px] w-[180px] -rotate-[24deg] rounded-t-full border-[3px] border-white" style={{ background: "#9C82E6" }} />
          <span className="absolute bottom-4 right-1 h-[100px] w-[180px] rotate-[14deg] rounded-b-full border-[3px] border-white bg-white/90" />
          <span className="relative z-10 flex h-[120px] w-[120px] items-center justify-center rounded-full bg-white shadow-[0_10px_30px_rgba(156,130,230,.45)]" style={{ boxShadow: `0 0 0 6px ${light}, 0 12px 30px rgba(156,130,230,.45)` }}>
            <Pill level={t.level} colour={t.colour} width={96} />
          </span>
        </span>
        <h1 className="m-0 text-[36px] font-extrabold leading-tight tracking-[-0.02em]">{t.name}!</h1>
        <span className="max-w-[300px] text-sm font-semibold leading-relaxed text-quiet">Worth {t.cost} pts on your shelf, and you got it for 250. It's in Your treats.</span>
        <span className="rounded-full px-3 py-1.5 text-xs font-extrabold" style={{ background: light, boxShadow: `inset 0 0 0 1.5px ${deep}` }}>Treat ticket added</span>
        <div className="mt-auto flex w-full flex-col gap-2"><PrimaryButton>Use it now</PrimaryButton><span className="py-2 text-sm font-extrabold">Save it for later</span></div>
      </main>
    </Phone>
  );
}

/* ---------------- Store directions ---------------- */

const STOCK: { name: string; cost: number; colour: ColourKey; level: Level; tag?: string }[] = [
  { name: "Takeaway night", cost: 300, colour: "cooking", level: 1 },
  { name: "Lie-in", cost: 150, colour: "laundry", level: 0 },
  { name: "Fancy coffee", cost: 80, colour: "pets", level: 0, tag: "In basket" },
  { name: "Watercolours", cost: 900, colour: "hobby", level: 2 },
  { name: "Cinema night", cost: 1400, colour: "social", level: 2 },
  { name: "Bath & a book", cost: 120, colour: "health", level: 0 },
];

/** Floating basket button with a count, opens checkout */
const BasketButton = ({ n, pts, dark }: { n: number; pts: number; dark?: boolean }) => (
  <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[430px] px-5 pb-6 pt-3">
    <span className={`flex items-center gap-3 rounded-[20px] p-3 pl-4 shadow-[0_8px_24px_rgba(30,27,46,0.25)] ${dark ? "bg-white text-ink" : "bg-ink text-white"}`}>
      <span className="relative flex h-10 w-10 items-center justify-center">
        <BasketIcon />
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF7FA3] px-1 text-[11px] font-extrabold text-white">{n}</span>
      </span>
      <span className="flex flex-1 flex-col"><span className="text-[15px] font-extrabold">Basket · {n} treats</span><span className={`text-xs font-bold ${dark ? "text-quiet" : "text-white/60"}`}>{pts} pts</span></span>
      <span className={`rounded-full px-4 py-2.5 text-sm font-extrabold ${dark ? "bg-ink text-white" : "bg-white text-ink"}`}>Checkout</span>
    </span>
  </div>
);
function BasketIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 11h20l-2 11.5a2 2 0 0 1-2 1.5H8a2 2 0 0 1-2-1.5L4 11Z" /><path d="M9.5 11 13 4M18.5 11 15 4" /><path d="M10.5 15.5v4M14 15.5v4M17.5 15.5v4" />
    </svg>
  );
}

/* A: corner shop: striped awning, sign, wooden shelves, products sitting on them */
function Awning() {
  const stripes = Array.from({ length: 10 });
  return (
    <div className="relative -mx-5" aria-hidden="true">
      <div className="flex h-12">{stripes.map((_, i) => <span key={i} className={`flex-1 ${i % 2 ? "bg-white" : "bg-[#9C82E6]"}`} />)}</div>
      <div className="flex">{stripes.map((_, i) => <span key={i} className={`h-5 flex-1 rounded-b-full ${i % 2 ? "bg-white" : "bg-[#9C82E6]"}`} />)}</div>
    </div>
  );
}
function Product({ t, size = 76 }: { t: (typeof STOCK)[number]; size?: number }) {
  const [light, deep] = COLOUR[t.colour];
  const can = BALANCE >= t.cost;
  return (
    <span className="relative flex flex-col items-center">
      {/* the treat in a little jar */}
      <span className="relative flex items-center justify-center rounded-t-[14px] rounded-b-[18px] border-[3px] border-white/90 shadow-[0_4px_10px_rgba(30,27,46,.12)]"
        style={{ width: size, height: size * 1.05, background: `linear-gradient(160deg, ${light}, ${light} 55%, ${deep}33)` }}>
        <span className="absolute -top-2.5 h-3 w-[70%] rounded-md" style={{ background: deep }} />
        <span className={can ? "" : "opacity-50"}><Pill level={t.level} colour={t.colour} width={size * 0.62} /></span>
        <span className="absolute left-[14%] top-[14%] h-[30%] w-[10%] rounded-full bg-white/60" />
      </span>
      <span className="absolute -right-2 top-3 rotate-[8deg] rounded-md bg-white px-1.5 py-0.5 text-[11px] font-extrabold text-ink shadow-[0_1px_3px_rgba(30,27,46,.2)]">{t.cost}</span>
      {t.tag && <span className="absolute -left-1 top-0 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-white"><CheckIcon size={11} /></span>}
    </span>
  );
}
function Shelf({ items }: { items: (typeof STOCK) }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-end justify-around px-2">{items.map((t) => (
        <span key={t.name} className="flex w-[30%] flex-col items-center gap-1.5"><Product t={t} /></span>
      ))}</div>
      <span className="z-10 -mt-0.5 h-3.5 rounded-[4px] bg-[#D9B48A] shadow-[0_6px_0_#B98F62,0_10px_14px_rgba(30,27,46,.15)]" />
      <div className="mt-3 flex justify-around px-2">{items.map((t) => <span key={t.name} className="w-[30%] text-center text-[13px] font-extrabold leading-tight">{t.name}</span>)}</div>
    </div>
  );
}
function ShopA() {
  return (
    <Phone section="you">
      <main className="flex flex-col gap-5 px-5 pb-32" style={{ background: "#F7F2FF" }}>
        <Awning />
        <div className="-mt-2 flex items-center justify-between">
          <span className="rounded-[14px] border-[3px] border-ink bg-white px-4 py-1.5 text-xl font-extrabold tracking-[-0.01em] shadow-[3px_3px_0_#1E1B2E]">James's Treat Shop</span>
          <Wallet pts={BALANCE} />
        </div>
        <span className="-mb-2 text-sm font-semibold text-quiet">Open every day. Prices set by the owner.</span>
        <div className="flex flex-col gap-6 rounded-[24px] bg-white/70 p-4 pt-6">
          <Shelf items={STOCK.slice(0, 3)} />
          <Shelf items={STOCK.slice(3, 6)} />
        </div>
        <div className="flex items-center gap-3 rounded-[24px] bg-hero p-4">
          <Machine size={70} />
          <span className="flex flex-1 flex-col"><span className="text-base font-extrabold">Lucky dip · 250</span><span className="text-xs font-semibold text-ink/60">By the till. Anything could pop out.</span></span>
        </div>
      </main>
      <BasketButton n={2} pts={380} />
    </Phone>
  );
}

/* B: vending machine: the whole page is the machine, rows with codes, a tray below */
function ShopB() {
  const rows = [STOCK.slice(0, 3), STOCK.slice(3, 6)];
  return (
    <Phone section="you">
      <main className="flex min-h-screen flex-col gap-4 px-4 pb-32 pt-6" style={{ background: "#EDE6FB" }}>
        <div className="flex items-center justify-between px-1"><span className="text-[28px] font-extrabold tracking-[-0.02em]">Treat machine</span><Wallet pts={BALANCE} /></div>
        <div className="flex flex-col gap-3 rounded-[30px] bg-[#7D63C9] p-3 shadow-[inset_0_-6px_0_rgba(0,0,0,.15)]">
          <div className="flex items-center justify-between rounded-[16px] bg-[#2B2440] px-4 py-2 font-mono text-sm font-bold text-[#B9F6C9]"><span>INSERT POINTS</span><span>1,240</span></div>
          <div className="flex flex-col gap-2 rounded-[22px] bg-[linear-gradient(160deg,#F9F7FF,#E7E0F7)] p-3 shadow-[inset_0_2px_10px_rgba(30,27,46,.15)]">
            {rows.map((r, ri) => (
              <div key={ri} className="flex flex-col">
                <div className="flex justify-around">{r.map((t) => {
                  const [light] = COLOUR[t.colour]; const can = BALANCE >= t.cost;
                  return (
                    <span key={t.name} className="flex w-[31%] flex-col items-center gap-1 pb-1">
                      <span className="relative flex h-[74px] w-full items-center justify-center rounded-[12px]" style={{ background: light }}>
                        <span className={can ? "" : "opacity-45"}><Pill level={t.level} colour={t.colour} width={50} /></span>
                        {t.tag && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-white"><CheckIcon size={9} /></span>}
                      </span>
                      <span className="text-center text-[11px] font-extrabold leading-tight">{t.name}</span>
                    </span>
                  );
                })}</div>
                {/* spiral rail with codes and prices */}
                <div className="flex justify-around border-t-[3px] border-[#C9BEE6] pt-1">{r.map((t, i) => (
                  <span key={t.name} className="flex w-[31%] items-center justify-between rounded-md bg-[#2B2440] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"><span className="text-[#B9F6C9]">{"AB"[ri]}{i + 1}</span><span>{t.cost}</span></span>
                ))}</div>
              </div>
            ))}
          </div>
          <div className="flex gap-3">
            <div className="flex flex-1 items-center justify-center rounded-[16px] bg-[#2B2440] py-4 text-xs font-extrabold uppercase tracking-[0.12em] text-white/50">Push · tray</div>
            <div className="grid grid-cols-3 gap-1.5 rounded-[16px] bg-[#6A52B5] p-2">{["A", "B", "1", "2", "3", "OK"].map((k) => <span key={k} className="flex h-7 w-9 items-center justify-center rounded-lg bg-white/90 text-[11px] font-extrabold">{k}</span>)}</div>
          </div>
        </div>
        <span className="px-1 text-sm font-semibold text-quiet">Tap a treat to drop it in your basket. Nothing's spent until checkout.</span>
      </main>
      <BasketButton n={2} pts={380} />
    </Phone>
  );
}

/* C: the dispensary: Yoku's own world. Each treat comes on its own blister card; a counter with a till */
function BlisterCard({ t }: { t: (typeof STOCK)[number] }) {
  const can = BALANCE >= t.cost;
  return (
    <span className="relative flex flex-col overflow-hidden rounded-[18px] bg-white shadow-[0_2px_8px_rgba(30,27,46,.08)]">
      <span className="flex items-center justify-between px-3 pt-2.5"><span className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-quiet">Treat</span><span className="text-xs font-extrabold">{t.cost} pts</span></span>
      <span className="bp-foil mx-3 mt-1.5 flex h-[78px] items-center justify-center rounded-[14px] [&_svg]:h-auto [&_svg]:w-[86px]">
        <span className={can ? "" : "opacity-50 grayscale-[.3]"}><Pocket level={t.level} colour={t.colour} /></span>
      </span>
      <span className="px-3 pb-1 pt-2 text-sm font-extrabold leading-tight">{t.name}</span>
      <span className="px-3 pb-3 text-[11px] font-bold text-quiet">{can ? (t.tag ? "1 in basket" : "Tap to add") : `${t.cost - BALANCE} more pts`}</span>
      {t.tag && <span className="absolute right-2 top-9 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-white"><CheckIcon size={11} /></span>}
    </span>
  );
}
function ShopC() {
  return (
    <Phone section="you">
      <main className="flex flex-col gap-4 px-5 pb-32 pt-6">
        <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-bold text-quiet"><ChevronIcon dir="left" /> You</span><Wallet pts={BALANCE} /></div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-quiet">Yoku</span>
          <h1 className="m-0 text-[36px] font-extrabold leading-none tracking-[-0.02em]">The Treat Counter</h1>
          <span className="text-sm font-semibold text-quiet">Every treat comes in its own blister. Pop it when you enjoy it.</span>
        </div>
        <div className="flex gap-2 overflow-hidden">{["All", "Small", "Big", "Can afford"].map((c, i) => <span key={c} className={`rounded-full px-3.5 py-2 text-[13px] font-extrabold ${i === 0 ? "bg-ink text-white" : "bg-white"}`}>{c}</span>)}</div>
        <div className="grid grid-cols-2 gap-3">{STOCK.map((t) => <BlisterCard key={t.name} t={t} />)}</div>
        {/* the counter */}
        <div className="relative mt-2 flex items-end gap-3 rounded-[24px] bg-hero p-4 pt-5">
          <Machine size={64} />
          <span className="flex flex-1 flex-col"><span className="text-base font-extrabold">Lucky dip · 250</span><span className="text-xs font-semibold text-ink/60">Rare treats and Yoku bonuses inside.</span></span>
        </div>
      </main>
      <BasketButton n={2} pts={380} />
    </Phone>
  );
}

/* Checkout: the basket as a receipt */
function Checkout() {
  const items = [STOCK[2], STOCK[0]];
  const total = items.reduce((n, t) => n + t.cost, 0);
  return (
    <>
      <ShopC />
      <SheetFrame>
        <div className="flex items-start justify-between"><h2 className="m-0 text-xl font-extrabold">Your basket</h2><span className="flex h-9 w-9 items-center justify-center rounded-full bg-card"><CloseIcon /></span></div>
        <div className="relative flex flex-col bg-[#FBFAFE] px-4 pb-5 pt-4 font-medium shadow-[0_2px_10px_rgba(30,27,46,.08)]"
          style={{ maskImage: "radial-gradient(circle at 8px 100%, transparent 7px, #000 7.5px)", maskSize: "16px 100%", WebkitMaskImage: "radial-gradient(circle at 8px 100%, transparent 7px, #000 7.5px)", WebkitMaskSize: "16px 100%" }}>
          <span className="text-center font-mono text-xs font-bold tracking-[0.2em] text-quiet">* JAMES'S TREAT SHOP *</span>
          <span className="mb-2 text-center font-mono text-[11px] text-quiet">Sat 5 Dec · 6:52pm</span>
          {items.map((t) => (
            <div key={t.name} className="flex items-center gap-3 border-b border-dashed border-line py-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: COLOUR[t.colour][0] }}><Pill level={t.level} colour={t.colour} width={28} /></span>
              <span className="flex-1 text-[15px] font-extrabold">{t.name}</span>
              <span className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-line bg-white"><MinusIcon size={11} /></span><span className="w-3 text-center text-sm font-extrabold">1</span><span className="flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-line bg-white"><PlusIcon size={11} /></span></span>
              <span className="w-12 text-right font-mono text-sm font-bold">{t.cost}</span>
            </div>
          ))}
          <div className="flex justify-between pt-3 font-mono text-sm"><span>Points now</span><span>{BALANCE.toLocaleString()}</span></div>
          <div className="flex justify-between font-mono text-sm"><span>Basket</span><span>−{total}</span></div>
          <div className="mt-1 flex justify-between border-t-2 border-ink pt-2 font-mono text-base font-extrabold"><span>LEFT</span><span>{(BALANCE - total).toLocaleString()}</span></div>
        </div>
        <span className="text-center text-xs font-semibold text-quiet">Each treat becomes a ticket in Your treats, ready whenever you are.</span>
        <BottomBar><PrimaryButton>Pay {total} pts</PrimaryButton></BottomBar>
      </SheetFrame>
    </>
  );
}

/* Lucky dip with too few treats: locked until the shelf has 4 */
function DipLocked() {
  return (
    <Phone section="you">
      <main className="flex flex-col gap-4 px-5 pt-8">
        <div className="flex items-center gap-4 rounded-[24px] bg-hero p-4">
          <span className="opacity-60 grayscale-[.5]"><Machine size={80} /></span>
          <span className="flex flex-1 flex-col gap-1.5">
            <span className="text-base font-extrabold">Lucky dip</span>
            <span className="text-xs font-semibold leading-snug text-ink/65">Stock 2 more treats to fill the machine. Then it mixes in rare treats and Yoku bonuses.</span>
            <span className="mt-1 flex gap-1">{[1, 1, 0, 0].map((f, i) => <span key={i} className={`h-2 flex-1 rounded-full ${f ? "bg-[#9C82E6]" : "bg-white/70"}`} />)}</span>
          </span>
        </div>
        <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">What's in the machine</span>
        <div className="flex flex-col rounded-[20px] bg-card px-4">
          {[["Your treats", "Most dips", "Cheaper ones more often"], ["A rare one", "About 1 in 6", "A treat worth more than the dip"], ["Points back", "About 1 in 5", "Half your points returned"], ["Double-points day", "About 1 in 10", "Tomorrow's pops count twice"], ["A new pack style", "Rare", "Gold foil, holo, matte black…"]].map(([a, b, c], i) => (
            <div key={a} className={`flex items-center justify-between gap-3 py-3 ${i ? "border-t border-line" : ""}`}>
              <span className="flex flex-col"><span className="text-sm font-extrabold">{a}</span><span className="text-xs font-semibold text-quiet">{c}</span></span>
              <span className="whitespace-nowrap text-xs font-extrabold text-quiet">{b}</span>
            </div>
          ))}
        </div>
      </main>
    </Phone>
  );
}

/* A, refined: hanging sign, shelves by price, fuller jars with hanging tags, a counter with the till */
const STOCK2: { name: string; cost: number; colour: ColourKey; level: Level; inBasket?: number }[] = [
  { name: "Fancy coffee", cost: 80, colour: "pets", level: 0, inBasket: 1 },
  { name: "Bath & a book", cost: 120, colour: "health", level: 0 },
  { name: "Lie-in", cost: 150, colour: "laundry", level: 0 },
  { name: "Takeaway night", cost: 300, colour: "cooking", level: 1, inBasket: 1 },
  { name: "New book", cost: 450, colour: "learning", level: 1 },
  { name: "Day trip", cost: 700, colour: "garden", level: 2 },
  { name: "Watercolours", cost: 900, colour: "hobby", level: 2 },
  { name: "Cinema night", cost: 1400, colour: "social", level: 2 },
  { name: "Weekend away", cost: 5000, colour: "fitness", level: 3 },
];

function Awning2() {
  const n = 9;
  return (
    <div className="relative -mx-5" aria-hidden="true">
      <div className="h-3 bg-[#7D63C9]" />
      <div className="flex h-11">{Array.from({ length: n }, (_, i) => <span key={i} className={`flex-1 ${i % 2 ? "bg-white" : "bg-[#9C82E6]"}`} style={{ boxShadow: "inset 0 -10px 12px -10px rgba(0,0,0,.12)" }} />)}</div>
      <div className="flex">{Array.from({ length: n }, (_, i) => <span key={i} className={`h-[22px] flex-1 rounded-b-full ${i % 2 ? "bg-white" : "bg-[#9C82E6]"}`} />)}</div>
      {/* hanging open sign */}
      <span className="absolute right-6 top-[78px] flex flex-col items-center">
        <span className="h-4 w-[38px] border-x-2 border-t-2 border-ink/50 [clip-path:polygon(0_100%,50%_0,100%_100%)]" />
        <span className="-mt-px -rotate-3 rounded-lg border-2 border-ink bg-[#CFE5C3] px-2 py-0.5 text-[11px] font-extrabold tracking-[0.08em]">OPEN</span>
      </span>
    </div>
  );
}

function Jar({ t }: { t: (typeof STOCK2)[number] }) {
  const [light, deep] = COLOUR[t.colour];
  const can = BALANCE >= t.cost;
  const w = 84;
  return (
    <span className="relative flex w-[96px] flex-none flex-col items-center gap-2">
      <span className="relative" style={{ width: w, height: w * 1.12 }}>
        {/* lid */}
        <span className="absolute left-1/2 top-0 z-10 h-[14px] w-[66%] -translate-x-1/2 rounded-[5px]" style={{ background: deep, boxShadow: "inset 0 -3px 0 rgba(0,0,0,.12)" }} />
        {/* glass */}
        <span className="absolute inset-x-0 bottom-0 top-[10px] overflow-hidden rounded-t-[16px] rounded-b-[20px] border-[3px] border-white"
          style={{ background: `linear-gradient(170deg, ${light}cc, ${light})`, boxShadow: "0 5px 12px rgba(30,27,46,.13)" }}>
          {/* a few pills piled inside */}
          <span className="absolute bottom-[6%] left-[8%] rotate-[-18deg]"><Pill level={t.level} colour={t.colour} width={w * 0.5} /></span>
          <span className="absolute bottom-[8%] right-[6%] rotate-[24deg]"><Pill level={t.level} colour={t.colour} width={w * 0.46} /></span>
          <span className="absolute bottom-[34%] left-[26%] rotate-[6deg]"><Pill level={t.level} colour={t.colour} width={w * 0.5} /></span>
          <span className="absolute left-[12%] top-[10%] h-[40%] w-[9%] rounded-full bg-white/70" />
          {!can && <span className="absolute inset-0 bg-white/55 backdrop-blur-[1px]" />}
        </span>
        {/* hanging price tag */}
        <span className="absolute -right-3 top-[26px] z-20 flex rotate-[10deg] items-center">
          <span className="h-px w-3 bg-ink/40" />
          <span className={`rounded-[7px] px-1.5 py-0.5 text-[11px] font-extrabold shadow-[0_1px_3px_rgba(30,27,46,.2)] ${can ? "bg-white text-ink" : "bg-[#EDEBF2] text-quiet"}`}>{t.cost}<span className="text-[9px]"> pts</span></span>
        </span>
        {t.inBasket && <span className="absolute -left-1.5 top-[6px] z-20 flex h-6 min-w-6 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-extrabold text-white shadow-[0_0_0_2px_white]">{t.inBasket}</span>}
      </span>
      <span className="text-center text-[13px] font-extrabold leading-tight">{t.name}</span>
      {!can && <span className="-mt-1.5 text-[11px] font-bold text-quiet">{(t.cost - BALANCE).toLocaleString()} to go</span>}
    </span>
  );
}

function Shelf2({ title, sub, items, add }: { title: string; sub: string; items: (typeof STOCK2); add?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className="mb-2.5 flex items-baseline justify-between px-1"><span className="text-[15px] font-extrabold">{title}</span><span className="text-xs font-bold text-quiet">{sub}</span></span>
      <div className="-mx-4 flex items-end gap-2 overflow-hidden px-4 pb-0">
        {items.map((t) => <Jar key={t.name} t={t} />)}
        {add && (
          <span className="flex w-[96px] flex-none flex-col items-center gap-2">
            <span className="flex h-[94px] w-[84px] items-center justify-center rounded-t-[16px] rounded-b-[20px] border-[2.5px] border-dashed border-[#9C82E6] bg-white/40">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#9C82E6] text-white"><PlusIcon size={13} /></span>
            </span>
            <span className="text-[13px] font-extrabold text-quiet">Stock a treat</span>
          </span>
        )}
      </div>
      {/* the shelf board, pinned under the jars */}
      <span className="relative z-10 -mx-1 -mt-[52px] mb-[38px] h-3.5 rounded-[4px] bg-[#D9B48A] shadow-[0_6px_0_#B98F62,0_10px_14px_rgba(30,27,46,.14)]" style={{ order: 1 }} />
    </div>
  );
}

function ShopA2() {
  return (
    <Phone section="you">
      <main className="flex min-h-screen flex-col gap-4 px-5 pb-32" style={{ background: "#F7F2FF" }}>
        <Awning2 />
        <div className="-mt-1 flex items-start justify-between">
          <span className="flex flex-col items-center">
            <span className="flex w-[70%] justify-between"><span className="h-3 w-0.5 bg-ink/40" /><span className="h-3 w-0.5 bg-ink/40" /></span>
            <span className="rounded-[14px] border-[3px] border-ink bg-white px-4 py-1.5 text-xl font-extrabold tracking-[-0.01em] shadow-[3px_3px_0_#1E1B2E]">James's Treat Shop</span>
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-quiet">Prices set by the owner.</span>
          <Wallet pts={BALANCE} />
        </div>
        <div className="flex flex-col gap-1 rounded-[24px] bg-white/75 p-4">
          <ShelfRow title="Little treats" sub="under 200" items={STOCK2.slice(0, 3)} />
          <ShelfRow title="Treats" sub="200–1,000" items={STOCK2.slice(3, 7)} />
          <ShelfRow title="Big treats" sub="save up" items={STOCK2.slice(7)} add />
        </div>
        {/* the counter */}
        <div className="relative mt-3">
          <div className="relative z-10 flex items-end justify-between px-3">
            <span className="flex items-end gap-2"><Machine size={70} /><span className="mb-2 flex flex-col"><span className="text-sm font-extrabold">Lucky dip</span><span className="text-xs font-bold text-quiet">250 a go</span></span></span>
            <span className="mb-1 flex flex-col items-center gap-1">
              <span className="relative flex h-[58px] w-[54px] items-end justify-center rounded-b-[8px] rounded-t-[4px] bg-[#E8D3B5] pb-2 shadow-[inset_0_-4px_0_rgba(0,0,0,.08)]">
                <span className="absolute top-0 h-[10px] w-full bg-[repeating-linear-gradient(90deg,#D9BE98_0_6px,#E8D3B5_6px_12px)]" />
                <span className="rounded-full bg-ink px-1.5 text-[11px] font-extrabold text-white">2</span>
              </span>
              <span className="text-xs font-extrabold">Your treats</span>
            </span>
          </div>
          <div className="-mx-5 -mt-1 h-16 rounded-t-[14px] bg-[#D9B48A] shadow-[inset_0_6px_0_#E6C49C]" />
        </div>
      </main>
      <BasketButton n={2} pts={380} />
    </Phone>
  );
}

/** Shelf with jars standing on the board */
function ShelfRow({ title, sub, items, add }: { title: string; sub: string; items: (typeof STOCK2); add?: boolean }) {
  return (
    <div className="flex flex-col pb-3">
      <span className="mb-2 flex items-baseline justify-between px-1"><span className="text-[15px] font-extrabold">{title}</span><span className="text-xs font-bold text-quiet">{sub}</span></span>
      <div className="relative -mx-4 overflow-hidden px-4">
        <div className="flex items-end gap-2">
          {items.map((t, i) => <span key={t.name} className="relative flex flex-col" style={{ zIndex: 10 - i }}><JarOnly t={t} /></span>)}
          {add && <span className="flex h-[94px] w-[84px] flex-none items-center justify-center rounded-t-[16px] rounded-b-[20px] border-[2.5px] border-dashed border-[#9C82E6] bg-white/40"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#9C82E6] text-white"><PlusIcon size={13} /></span></span>}
        </div>
        <span className="relative z-10 -mx-1 block h-3.5 rounded-[4px] bg-[#D9B48A] shadow-[0_6px_0_#B98F62,0_10px_14px_rgba(30,27,46,.14)]" />
        <div className="mt-3 flex gap-2">
          {items.map((t) => (
            <span key={t.name} className="flex w-[96px] flex-none flex-col items-center">
              <span className="text-center text-[13px] font-extrabold leading-tight">{t.name}</span>
              {BALANCE < t.cost && <span className="text-[11px] font-bold text-quiet">{(t.cost - BALANCE).toLocaleString()} to go</span>}
            </span>
          ))}
          {add && <span className="w-[84px] flex-none text-center text-[13px] font-extrabold text-quiet">Stock a treat</span>}
        </div>
      </div>
    </div>
  );
}
function JarOnly({ t }: { t: (typeof STOCK2)[number] }) {
  return <span className="flex w-[96px] justify-center"><JarGlass t={t} /></span>;
}
function JarGlass({ t }: { t: (typeof STOCK2)[number] }) {
  const [light, deep] = COLOUR[t.colour];
  const can = BALANCE >= t.cost;
  const w = 84;
  const pw = t.level === 0 ? 0.85 : 0.55; // round Easy pills draw small, so give them more room
  return (
    <span className="relative block" style={{ width: w, height: w * 1.12 }}>
      <span className="absolute left-1/2 top-0 z-10 h-[14px] w-[66%] -translate-x-1/2 rounded-[5px]" style={{ background: deep, boxShadow: "inset 0 -3px 0 rgba(0,0,0,.12)" }} />
      <span className="absolute inset-x-0 bottom-0 top-[10px] overflow-hidden rounded-t-[16px] rounded-b-[20px] border-[3px] border-white"
        style={{ background: `linear-gradient(170deg, ${light}cc, ${light})`, boxShadow: "0 5px 12px rgba(30,27,46,.13)" }}>
        <span className="absolute bottom-[4%] left-[4%] rotate-[-18deg]"><Pill level={t.level} colour={t.colour} width={w * pw} /></span>
        <span className="absolute bottom-[6%] right-[2%] rotate-[24deg]"><Pill level={t.level} colour={t.colour} width={w * pw * 0.92} /></span>
        <span className="absolute bottom-[32%] left-[22%] rotate-[6deg]"><Pill level={t.level} colour={t.colour} width={w * pw} /></span>
        <span className="absolute left-[12%] top-[10%] h-[40%] w-[9%] rounded-full bg-white/70" />
        {!can && <span className="absolute inset-0 bg-white/55" />}
      </span>
      <span className="absolute -right-1 top-[18px] z-20 flex rotate-[8deg] items-center">
        <span className={`rounded-[7px] px-1.5 py-0.5 text-[11px] font-extrabold shadow-[0_1px_3px_rgba(30,27,46,.2)] ${can ? "bg-white text-ink" : "bg-[#EDEBF2] text-quiet"}`}>{t.cost}<span className="text-[9px]"> pts</span></span>
      </span>
      {t.inBasket && <span className="absolute -left-1.5 top-[4px] z-20 flex h-6 min-w-6 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-extrabold text-white shadow-[0_0_0_2px_white]">{t.inBasket}</span>}
    </span>
  );
}

/* ---------------- Treats that aren't pills ---------------- */

type Look = "lolly" | "icon" | "both" | "gumball";
const ICON: Record<string, string> = {
  // simple drawn icons, 24×24 strokes
  coffee: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9ZM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c0 1 1 1.3 1 2.3M11.5 3.5c0 1 1 1.3 1 2.3",
  bath: "M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5v-2ZM6 12V6a2 2 0 0 1 3.6-1.2M7 19l-1 2M17 19l1 2",
  moon: "M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5ZM16 4l.6 1.4L18 6l-1.4.6L16 8l-.6-1.4L14 6l1.4-.6L16 4Z",
  takeaway: "M5 8h14l-1.5 12h-11L5 8ZM8 8l1-4h6l1 4M9.5 12.5h5",
  book: "M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5V5.5ZM12 6v13.5",
  tree: "M12 3 6 12h3l-4 6h14l-4-6h3l-6-9ZM12 18v3",
  palette: "M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.5-1.5-1.8-1.5-3s1-2 2.5-2H18a3 3 0 0 0 3-3c0-4.4-4-8-9-8ZM7.5 11.5h.01M10 7.5h.01M15 7.5h.01",
  film: "M4 5h16v14H4V5ZM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4",
  bag: "M5 8h14l-1 12H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2",
};
const LOOKSTOCK: { name: string; cost: number; colour: ColourKey; icon: string; inBasket?: number }[] = [
  { name: "Fancy coffee", cost: 80, colour: "pets", icon: "coffee", inBasket: 1 },
  { name: "Bath & a book", cost: 120, colour: "health", icon: "bath" },
  { name: "Lie-in", cost: 150, colour: "laundry", icon: "moon" },
  { name: "Takeaway night", cost: 300, colour: "cooking", icon: "takeaway", inBasket: 1 },
  { name: "New book", cost: 450, colour: "learning", icon: "book" },
  { name: "Day trip", cost: 700, colour: "garden", icon: "tree" },
  { name: "Watercolours", cost: 900, colour: "hobby", icon: "palette" },
  { name: "Cinema night", cost: 1400, colour: "social", icon: "film" },
  { name: "Weekend away", cost: 5000, colour: "fitness", icon: "bag" },
];

/** A twist-wrapped sweet */
function Lolly({ colour, size, rot = 0 }: { colour: ColourKey; size: number; rot?: number }) {
  const [light, deep] = COLOUR[colour];
  return (
    <svg width={size} height={size * 0.55} viewBox="0 0 44 24" style={{ transform: `rotate(${rot}deg)` }} aria-hidden="true">
      <path d="M10 12 1 4.5v15L10 12ZM34 12l9-7.5v15L34 12Z" fill={deep} />
      <ellipse cx="22" cy="12" rx="13" ry="10" fill={light} stroke={deep} strokeWidth="2.2" />
      <path d="M15 8c3-3 9-3 12-1" stroke="white" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".8" />
      <path d="M17 13c2 3 6 4 10 2" stroke={deep} strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".5" />
    </svg>
  );
}
function TreatIcon({ name, size = 26, colour = "#1E1B2E" }: { name: string; size?: number; colour?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={colour} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[name]} /></svg>
  );
}

function LookJar({ t, look }: { t: (typeof LOOKSTOCK)[number]; look: Look }) {
  const [light, deep] = COLOUR[t.colour];
  const can = BALANCE >= t.cost;
  const w = 84;
  return (
    <span className="relative block" style={{ width: w, height: w * 1.12 }}>
      <span className="absolute left-1/2 top-0 z-10 h-[14px] w-[66%] -translate-x-1/2 rounded-[5px]" style={{ background: deep, boxShadow: "inset 0 -3px 0 rgba(0,0,0,.12)" }} />
      <span className="absolute inset-x-0 bottom-0 top-[10px] overflow-hidden rounded-t-[16px] rounded-b-[20px] border-[3px] border-white"
        style={{ background: look === "icon" ? light : `linear-gradient(170deg, ${light}99, ${light})`, boxShadow: "0 5px 12px rgba(30,27,46,.13)" }}>
        {look === "gumball" && (
          <>
            <GumballFill colour={t.colour} />
            <span className="absolute left-1/2 top-[5px] flex h-[40px] w-[40px] -translate-x-1/2 items-center justify-center rounded-full bg-white" style={{ boxShadow: `inset 0 0 0 2px ${deep}` }}>
              <TreatIcon name={t.icon} size={25} />
            </span>
          </>
        )}
        {(look === "lolly" || look === "both") && (
          <>
            <span className="absolute bottom-[3%] left-[2%]"><Lolly colour={t.colour} size={40} rot={-14} /></span>
            <span className="absolute bottom-[5%] right-[0%]"><Lolly colour={t.colour} size={38} rot={20} /></span>
            <span className="absolute bottom-[26%] left-[20%]"><Lolly colour={t.colour} size={40} rot={4} /></span>
            {look === "lolly" && <span className="absolute bottom-[46%] left-[8%]"><Lolly colour={t.colour} size={34} rot={-30} /></span>}
          </>
        )}
        {(look === "icon" || look === "both") && (
          <span className={`absolute left-1/2 flex -translate-x-1/2 items-center justify-center rounded-[10px] bg-white shadow-[0_1px_3px_rgba(30,27,46,.12)] ${look === "icon" ? "top-1/2 h-[46px] w-[46px] -translate-y-1/2 rounded-full" : "top-[18%] h-8 w-[56%]"}`}
            style={{ boxShadow: `inset 0 0 0 1.5px ${deep}` }}>
            <TreatIcon name={t.icon} size={look === "icon" ? 26 : 18} />
          </span>
        )}
        <span className="absolute left-[10%] top-[10%] h-[40%] w-[8%] rounded-full bg-white/70" />
        {!can && <span className="absolute inset-0 bg-white/55" />}
      </span>
      {look !== "gumball" && (<span className="absolute -right-1 top-[18px] z-20 flex rotate-[8deg] items-center">
        <span className={`rounded-[7px] px-1.5 py-0.5 text-[11px] font-extrabold shadow-[0_1px_3px_rgba(30,27,46,.2)] ${can ? "bg-white text-ink" : "bg-[#EDEBF2] text-quiet"}`}>{t.cost}<span className="text-[9px]"> pts</span></span>
      </span>)}
      {t.inBasket && <span className="absolute -left-1.5 top-[4px] z-20 flex h-6 min-w-6 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-extrabold text-white shadow-[0_0_0_2px_white]">{t.inBasket}</span>}
    </span>
  );
}

/** A jar of gumballs: perfect circles, neatly stacked (each row sits in the dips of the row below) */
function GumballFill({ colour }: { colour: ColourKey }) {
  const [light, deep] = COLOUR[colour];
  const d = 21, gap = 3; // ball size and gap, px
  const rows = [3, 2]; // bottom to top: leaves room for the bigger label
  const pitch = d + gap;
  const rowH = Math.round(pitch * 0.87);
  return (
    <span className="absolute inset-x-0 bottom-[5px] flex flex-col-reverse items-center">
      {rows.map((n, r) => (
        <span key={r} className="flex" style={{ gap, marginBottom: r ? -(pitch - rowH) : 0 }}>
          {Array.from({ length: n }, (_, i) => {
            const dark = (i + r) % 2 === 0;
            return (
              <span key={i} className="block flex-none rounded-full" style={{
                width: d, height: d,
                background: `radial-gradient(circle at 34% 30%, rgba(255,255,255,.75) 0 14%, transparent 15%), ${dark ? deep : `color-mix(in srgb, ${deep} 50%, ${light})`}`,
                boxShadow: "inset -2px -3px 0 rgba(0,0,0,.10)",
              }} />
            );
          })}
        </span>
      ))}
    </span>
  );
}

/** Gumball machine: round sweets, no pills */
function Gumballs({ size = 70 }: { size?: number }) {
  const balls: [ColourKey, number, number][] = [["cooking", 20, 30], ["hobby", 48, 22], ["social", 34, 50], ["fitness", 62, 46], ["laundry", 16, 60], ["garden", 48, 68], ["creative", 72, 66], ["pets", 28, 78], ["learning", 60, 82]];
  return (
    <span className="relative block flex-none" style={{ width: size, height: size * 1.25 }} aria-hidden="true">
      <span className="absolute inset-x-0 top-0 block aspect-square overflow-hidden rounded-full border-[3px] border-white/90 bg-white/45">
        {balls.map(([c, x, y], i) => <span key={i} className="absolute rounded-full" style={{ left: `${x - 10}%`, top: `${y - 10}%`, width: size * 0.22, height: size * 0.22, background: COLOUR[c][1], boxShadow: "inset -2px -3px 0 rgba(0,0,0,.12), inset 2px 2px 0 rgba(255,255,255,.5)" }} />)}
        <span className="absolute left-[18%] top-[12%] h-[18%] w-[10%] rotate-[25deg] rounded-full bg-white/80" />
      </span>
      <span className="absolute inset-x-[14%] bottom-0 flex h-[30%] items-center justify-center rounded-b-[18px] rounded-t-[8px] bg-[#9C82E6]"><span className="h-[44%] w-[34%] rounded-full bg-[#7D63C9]" /></span>
    </span>
  );
}

function LookShop({ look }: { look: Look }) {
  const rows: [string, string, typeof LOOKSTOCK][] = [["Little treats", "under 200", LOOKSTOCK.slice(0, 3)], ["Treats", "200–1,000", LOOKSTOCK.slice(3, 7)], ["Big treats", "save up", LOOKSTOCK.slice(7)]];
  return (
    <Phone section="you">
      <main className="flex min-h-screen flex-col gap-4 px-5 pb-32" style={{ background: "#F7F2FF" }}>
        <Awning2 />
        <span className="-mt-1 flex flex-col items-start">
          <span className="ml-8 flex w-[60%] justify-between"><span className="h-3 w-0.5 bg-ink/40" /><span className="h-3 w-0.5 bg-ink/40" /></span>
          <span className="rounded-[14px] border-[3px] border-ink bg-white px-4 py-1.5 text-xl font-extrabold tracking-[-0.01em] shadow-[3px_3px_0_#1E1B2E]">James's Treat Shop</span>
        </span>
        <div className="flex items-center justify-between"><span className="text-sm font-semibold text-quiet">Prices set by the owner.</span><Wallet pts={BALANCE} /></div>
        <div className="flex flex-col gap-1 rounded-[24px] bg-white/75 p-4">
          {rows.map(([title, sub, items], ri) => (
            <div key={title} className="flex flex-col pb-3">
              <span className="mb-2 flex items-baseline justify-between px-1"><span className="text-[15px] font-extrabold">{title}</span><span className="text-xs font-bold text-quiet">{sub}</span></span>
              <div className="relative -mx-4 overflow-hidden px-4">
                <div className="flex items-end gap-2">
                  {items.map((t, i) => <span key={t.name} className="relative flex w-[96px] flex-none justify-center" style={{ zIndex: 10 - i }}><LookJar t={t} look={look} /></span>)}
                  {ri === 2 && <span className="flex h-[94px] w-[84px] flex-none items-center justify-center rounded-t-[16px] rounded-b-[20px] border-[2.5px] border-dashed border-[#9C82E6] bg-white/40"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#9C82E6] text-white"><PlusIcon size={13} /></span></span>}
                </div>
                <span className="relative z-10 -mx-1 block h-3.5 rounded-[4px] bg-[#D9B48A] shadow-[0_6px_0_#B98F62,0_10px_14px_rgba(30,27,46,.14)]" />
                {look === "gumball" && (
                  <div className="relative z-20 -mt-[11px] flex gap-2">
                    {items.map((t) => {
                      const can = BALANCE >= t.cost;
                      return <span key={t.name} className="flex w-[96px] flex-none justify-center"><span className={`rounded-[5px] px-1.5 py-px text-[11px] font-extrabold shadow-[0_1px_2px_rgba(30,27,46,.25)] ${can ? "bg-white text-ink" : "bg-[#EDEBF2] text-quiet"}`}>{t.cost}<span className="text-[9px]"> pts</span></span></span>;
                    })}
                  </div>
                )}
                <div className={`${look === "gumball" ? "mt-2" : "mt-3"} flex gap-2`}>
                  {items.map((t) => (
                    <span key={t.name} className="flex w-[96px] flex-none flex-col items-center">
                      <span className="text-center text-[13px] font-extrabold leading-tight">{t.name}</span>
                      {BALANCE < t.cost && <span className="text-[11px] font-bold text-quiet">{(t.cost - BALANCE).toLocaleString()} to go</span>}
                    </span>
                  ))}
                  {ri === 2 && <span className="w-[84px] flex-none text-center text-[13px] font-extrabold text-quiet">Stock a treat</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="relative mt-3">
          <div className="relative z-10 flex items-end justify-between px-3">
            <span className="flex items-end gap-2"><Gumballs size={70} /><span className="mb-2 flex flex-col"><span className="text-sm font-extrabold">Lucky dip</span><span className="text-xs font-bold text-quiet">250 a go</span></span></span>
            <span className="mb-1 flex flex-col items-center gap-1">
              <span className="relative flex h-[58px] w-[54px] items-end justify-center rounded-b-[8px] rounded-t-[4px] bg-[#E8D3B5] pb-2 shadow-[inset_0_-4px_0_rgba(0,0,0,.08)]">
                <span className="absolute top-0 h-[10px] w-full bg-[repeating-linear-gradient(90deg,#D9BE98_0_6px,#E8D3B5_6px_12px)]" />
                <span className="rounded-full bg-ink px-1.5 text-[11px] font-extrabold text-white">2</span>
              </span>
              <span className="text-xs font-extrabold">Your treats</span>
            </span>
          </div>
          <div className="-mx-5 -mt-1 h-16 rounded-t-[14px] bg-[#D9B48A] shadow-[inset_0_6px_0_#E6C49C]" />
        </div>
      </main>
      <BasketButton n={2} pts={380} />
    </Phone>
  );
}

/** Choosing a look for a new treat: icon picker */
function StockTreat() {
  const icons = Object.keys(ICON);
  return (
    <>
      <LookShop look="both" />
      <SheetFrame>
        <div className="flex items-start justify-between"><h2 className="m-0 text-xl font-extrabold">Stock a treat</h2><span className="flex h-9 w-9 items-center justify-center rounded-full bg-card"><CloseIcon /></span></div>
        <div className="flex items-center gap-4">
          <span className="flex w-[96px] justify-center"><LookJar t={{ name: "Fancy coffee", cost: 80, colour: "pets", icon: "coffee" }} look="both" /></span>
          <span className="flex flex-1 flex-col gap-2">
            <span className="rounded-2xl border-[1.5px] border-ink px-4 py-3 text-base font-bold">Fancy coffee</span>
            <span className="rounded-2xl border-[1.5px] border-line px-4 py-3 text-base font-bold">80 pts</span>
          </span>
        </div>
        <span className="text-lg font-extrabold">Label</span>
        <div className="grid grid-cols-5 gap-2">{icons.map((k) => (
          <span key={k} className={`flex aspect-square items-center justify-center rounded-2xl ${k === "coffee" ? "bg-ink" : "bg-card"}`}><TreatIcon name={k} size={22} colour={k === "coffee" ? "#fff" : "#1E1B2E"} /></span>
        ))}</div>
        <span className="text-lg font-extrabold">Sweets</span>
        <div className="flex flex-wrap gap-2">{(["pets", "cooking", "hobby", "social", "garden", "laundry", "learning", "fitness"] as ColourKey[]).map((c) => (
          <span key={c} className={`flex h-12 w-14 items-center justify-center rounded-2xl ${c === "pets" ? "bg-goal shadow-[inset_0_0_0_2px_#9C82E6]" : "bg-card"}`}><Lolly colour={c} size={36} /></span>
        ))}</div>
        <BottomBar><PrimaryButton>Put it on the shelf</PrimaryButton></BottomBar>
      </SheetFrame>
    </>
  );
}

/* ---------------- Simple shop: three tiers, 4 spaces each, preset prices ---------------- */
const DAY = 110; // your usual day, in points (last 4 weeks, missed days included)
const TIERS = [
  { key: "little", title: "Little treats", days: 2, sub: "about 2 days" },
  { key: "treat", title: "Treats", days: 7, sub: "about a week" },
  { key: "big", title: "Big treats", days: 21, sub: "about 3 weeks" },
] as const;
const nice = (n: number) => (n < 500 ? Math.round(n / 10) * 10 : n < 2000 ? Math.round(n / 50) * 50 : Math.round(n / 100) * 100);
const SHOP: Record<string, { name: string; colour: ColourKey; icon: string; nudge: number; inBasket?: number }[]> = {
  little: [{ name: "Fancy coffee", colour: "pets", icon: "coffee", nudge: -0.2, inBasket: 1 }, { name: "Bath & a book", colour: "health", icon: "bath", nudge: 0 }, { name: "Lie-in", colour: "laundry", icon: "moon", nudge: 0.1 }],
  treat: [{ name: "Takeaway night", colour: "cooking", icon: "takeaway", nudge: -0.1, inBasket: 1 }, { name: "New book", colour: "learning", icon: "book", nudge: 0 }, { name: "Cinema night", colour: "social", icon: "film", nudge: 0.15 }],
  big: [{ name: "Watercolour set", colour: "hobby", icon: "palette", nudge: -0.1 }, { name: "Weekend away", colour: "fitness", icon: "bag", nudge: 0.25 }],
};
const priceOf = (days: number, nudge: number) => nice(DAY * days * (1 + nudge));

function ShopV2() {
  const used = Object.values(SHOP).reduce((n, l) => n + l.length, 0);
  return (
    <Phone section="you">
      <main className="flex min-h-screen flex-col gap-4 px-5 pb-32" style={{ background: "#F7F2FF" }}>
        <Awning2 />
        <span className="-mt-1 flex flex-col items-start">
          <span className="ml-8 flex w-[60%] justify-between"><span className="h-3 w-0.5 bg-ink/40" /><span className="h-3 w-0.5 bg-ink/40" /></span>
          <span className="rounded-[14px] border-[3px] border-ink bg-white px-4 py-1.5 text-xl font-extrabold tracking-[-0.01em] shadow-[3px_3px_0_#1E1B2E]">James's Treat Shop</span>
        </span>
        <div className="flex items-center justify-between"><span className="text-sm font-semibold text-quiet">{used} of 12 spaces stocked</span><Wallet pts={BALANCE} /></div>
        <div className="flex flex-col gap-1 rounded-[24px] bg-white/75 p-4">
          {TIERS.map((tier) => {
            const items = SHOP[tier.key].map((t) => ({ ...t, cost: priceOf(tier.days, t.nudge) }));
            const empty = 4 - items.length;
            return (
              <div key={tier.key} className="flex flex-col pb-3">
                <span className="mb-2 flex items-baseline justify-between px-1"><span className="text-[15px] font-extrabold">{tier.title}</span><span className="text-xs font-bold text-quiet">{tier.sub}</span></span>
                <div className="relative -mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
                  <div className="flex w-max flex-col">
                    <div className="flex items-end gap-2">
                      {items.map((t, i) => <span key={t.name} className="relative flex w-[96px] flex-none justify-center" style={{ zIndex: 10 - i }}><LookJar t={t} look="gumball" /></span>)}
                      {Array.from({ length: empty }, (_, i) => (
                        <span key={i} className="flex w-[96px] flex-none justify-center">
                          <span className={`flex h-[94px] w-[84px] items-center justify-center rounded-t-[16px] rounded-b-[20px] border-[2.5px] border-dashed ${i === 0 ? "border-[#9C82E6] bg-white/40" : "border-[#D9D6E2]"}`}>
                            {i === 0 && <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#9C82E6] text-white"><PlusIcon size={13} /></span>}
                          </span>
                        </span>
                      ))}
                    </div>
                    <span className="relative z-10 -mx-1 block h-3.5 rounded-[4px] bg-[#D9B48A] shadow-[0_6px_0_#B98F62,0_10px_14px_rgba(30,27,46,.14)]" />
                    <div className="relative z-20 -mt-[11px] flex gap-2">
                      {items.map((t) => <span key={t.name} className="flex w-[96px] flex-none justify-center"><span className={`rounded-[5px] px-1.5 py-px text-[11px] font-extrabold shadow-[0_1px_2px_rgba(30,27,46,.25)] ${BALANCE >= t.cost ? "bg-white text-ink" : "bg-[#EDEBF2] text-quiet"}`}>{t.cost.toLocaleString()}<span className="text-[9px]"> pts</span></span></span>)}
                    </div>
                    <div className="mt-2 flex gap-2">
                      {items.map((t) => (
                        <span key={t.name} className="flex w-[96px] flex-none flex-col items-center">
                          <span className="text-center text-[13px] font-extrabold leading-tight">{t.name}</span>
                          {BALANCE < t.cost && <span className="text-[11px] font-bold text-quiet">{(t.cost - BALANCE).toLocaleString()} to go</span>}
                        </span>
                      ))}
                      {empty > 0 && <span className="w-[96px] flex-none text-center text-[13px] font-extrabold text-quiet">Stock a treat</span>}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="relative mt-3">
          <div className="relative z-10 flex items-end justify-between px-4">
            <span className="mb-3 max-w-[200px] text-xs font-semibold leading-snug text-quiet">Prices follow your usual pace, about {DAY} points a day.</span>
            <span className="mb-1 flex flex-col items-center gap-1">
              <span className="relative flex h-[58px] w-[54px] items-end justify-center rounded-b-[8px] rounded-t-[4px] bg-[#E8D3B5] pb-2 shadow-[inset_0_-4px_0_rgba(0,0,0,.08)]">
                <span className="absolute top-0 h-[10px] w-full bg-[repeating-linear-gradient(90deg,#D9BE98_0_6px,#E8D3B5_6px_12px)]" />
                <span className="rounded-full bg-ink px-1.5 text-[11px] font-extrabold text-white">2</span>
              </span>
              <span className="text-xs font-extrabold">Your treats</span>
            </span>
          </div>
          <div className="-mx-5 -mt-1 h-16 rounded-t-[14px] bg-[#D9B48A] shadow-[inset_0_6px_0_#E6C49C]" />
        </div>
      </main>
      <BasketButton n={2} pts={priceOf(2, -0.2) + priceOf(7, -0.1)} />
    </Phone>
  );
}

/** Stocking a treat: pick the size, the price is set for you, nudge it a little */
function StockV2Over() { return <StockV2 over />; }
function StockV2({ over }: { over?: boolean } = {}) {
  const icons = Object.keys(ICON);
  const t = { name: "New running shoes", colour: "fitness" as ColourKey, icon: "bag" };
  const price = priceOf(21, 0);
  return (
    <>
      {over ? <ShopV3 /> : <ShopV2 />}
      <SheetFrame>
        <div className="flex items-start justify-between"><h2 className="m-0 text-xl font-extrabold">Stock a treat</h2><span className="flex h-9 w-9 items-center justify-center rounded-full bg-card"><CloseIcon /></span></div>
        <div className="flex items-center gap-4">
          <span className="flex w-[96px] flex-none justify-center"><LookJar t={{ ...t, cost: price }} look="gumball" /></span>
          <span className="flex-1 rounded-2xl border-[1.5px] border-ink px-4 py-3.5 text-base font-bold">{t.name}</span>
        </div>
        <span className="text-lg font-extrabold">How big a treat?</span>
        <div className="grid grid-cols-3 gap-2">
          {TIERS.map((tier) => {
            const on = tier.key === "big";
            const full = tier.key === "little" ? false : false;
            return (
              <span key={tier.key} className={`flex flex-col gap-0.5 rounded-[18px] p-3 ${on ? "bg-goal shadow-[inset_0_0_0_2px_#9C82E6]" : "bg-card"} ${full ? "opacity-40" : ""}`}>
                <span className="text-sm font-extrabold">{tier.title.replace(" treats", "").replace("Treats", "Treat")}</span>
                <span className="text-[15px] font-extrabold">{priceOf(tier.days, 0).toLocaleString()}</span>
                <span className="text-[11px] font-bold text-quiet">{tier.sub}</span>
                <span className="text-[11px] font-bold text-quiet">{4 - SHOP[tier.key].length} space{4 - SHOP[tier.key].length === 1 ? "" : "s"} left</span>
              </span>
            );
          })}
        </div>
        <div className="flex flex-col gap-2 rounded-[20px] bg-card p-4">
          <span className="flex items-center justify-between"><span className="text-[15px] font-extrabold">Price</span><span className="text-[17px] font-extrabold">{price.toLocaleString()} pts</span></span>
          <span className="relative mt-1 block h-2 rounded-full bg-[#E4E1EC]"><span className="absolute left-0 top-0 h-2 w-1/2 rounded-full bg-[#9C82E6]" /><span className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#9C82E6] bg-white" /></span>
          <span className="flex justify-between text-[11px] font-bold text-quiet"><span>A bit less</span><span>Just right</span><span>A bit more</span></span>
          <span className="text-xs font-semibold text-quiet">About 3 weeks of your usual days. You can nudge it by up to a quarter either way.</span>
        </div>
        <span className="text-lg font-extrabold">Label</span>
        <div className="grid grid-cols-5 gap-2">{icons.map((k) => (
          <span key={k} className={`flex aspect-square items-center justify-center rounded-2xl ${k === t.icon ? "bg-ink" : "bg-card"}`}><TreatIcon name={k} size={26} colour={k === t.icon ? "#fff" : "#1E1B2E"} /></span>
        ))}</div>
        <span className="text-lg font-extrabold">Colour</span>
        <div className="flex flex-wrap gap-2.5">{(["pets", "cooking", "hobby", "social", "garden", "laundry", "learning", "fitness"] as ColourKey[]).map((c) => (
          <span key={c} className={`h-10 w-10 rounded-full ${c === t.colour ? "ring-[3px] ring-ink ring-offset-2" : ""}`} style={{ background: COLOUR[c][1], boxShadow: "inset -2px -3px 0 rgba(0,0,0,.10)" }} />
        ))}</div>
        <BottomBar><PrimaryButton>Put it on the shelf</PrimaryButton></BottomBar>
      </SheetFrame>
    </>
  );
}

/* ---------------- Shop counter with a till, and visual pricing ---------------- */

/** Paper bag chip for the header: treats you've bought */
const BagChip = ({ n }: { n: number }) => (
  <span className="flex items-center gap-1.5 rounded-full bg-white py-1 pl-1.5 pr-3 text-sm font-extrabold shadow-[0_1px_3px_rgba(30,27,46,0.1)]">
    <span className="relative flex h-6 w-5 items-end justify-center rounded-b-[3px] rounded-t-[2px] bg-[#E8D3B5]"><span className="absolute top-0 h-[5px] w-full bg-[repeating-linear-gradient(90deg,#D9BE98_0_3px,#E8D3B5_3px_6px)]" /></span>
    My treats · {n}
  </span>
);

/** A wicker basket sitting on the counter */
function Basket({ n }: { n: number }) {
  return (
    <span className="relative block h-[52px] w-[74px]" aria-hidden="true">
      <span className="absolute left-[10%] top-0 h-[34px] w-[80%] rounded-t-full border-[4px] border-b-0 border-[#B98F62]" />
      {/* jars poking out */}
      <span className="absolute left-[18%] top-[12px] h-5 w-4 rounded-t-[4px] bg-[#F6B7D2] shadow-[inset_0_3px_0_#E58FB5]" />
      <span className="absolute left-[44%] top-[9px] h-6 w-[18px] rounded-t-[4px] bg-[#FFCBB0] shadow-[inset_0_3px_0_#FF9F6E]" />
      <span className="absolute bottom-0 h-[30px] w-full rounded-b-[12px] rounded-t-[6px] bg-[repeating-linear-gradient(90deg,#D9B48A_0_7px,#C99E70_7px_9px)] shadow-[inset_0_-4px_0_rgba(0,0,0,.08)]" />
      <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#FF7FA3] px-1 text-xs font-extrabold text-white shadow-[0_0_0_2px_white]">{n}</span>
    </span>
  );
}

/** The counter: wooden top, basket on the left, a till on the right whose big key is Checkout */
function Counter({ n, pts }: { n: number; pts: number }) {
  return (
    <div className="sticky bottom-0 z-30 -mx-5 mt-auto bg-[linear-gradient(to_top,#F7F2FF_0,#F7F2FF_70%,rgba(247,242,255,0)_100%)] pt-6">
      <div className="relative z-10 flex items-end justify-between px-5">
        <span className="mb-[-2px] flex items-end gap-2.5">
          <Basket n={n} />
          <span className="mb-1.5 flex flex-col"><span className="text-[13px] font-extrabold">{n} in your basket</span><span className="text-xs font-bold text-ink/55">Tap a jar to add</span></span>
        </span>
        {/* the till */}
        <span className="flex flex-col items-end">
          <span className="mr-3 flex h-[26px] w-[92px] items-center justify-end rounded-t-[8px] bg-[#2B2440] px-2 font-mono text-[13px] font-bold text-[#B9F6C9] shadow-[inset_0_0_0_2px_#3D3457]">{pts} PTS</span>
          <span className="flex w-[128px] flex-col gap-1.5 rounded-t-[14px] bg-[#7D63C9] p-2 pb-2.5 shadow-[inset_0_4px_0_#9C82E6]">
            <span className="grid grid-cols-4 gap-1">{Array.from({ length: 8 }, (_, i) => <span key={i} className="h-2 rounded-[3px] bg-white/80" />)}</span>
            <span className="flex h-9 items-center justify-center rounded-[10px] bg-ink text-sm font-extrabold text-white shadow-[0_3px_0_#000]">Checkout</span>
          </span>
        </span>
      </div>
      <div className="h-[34px] rounded-t-[10px] bg-[#D9B48A] pb-[env(safe-area-inset-bottom)] shadow-[inset_0_5px_0_#E6C49C,0_-6px_16px_rgba(30,27,46,.08)]">
        <span className="block h-full bg-[repeating-linear-gradient(90deg,transparent_0_46px,rgba(0,0,0,.04)_46px_48px)]" />
      </div>
    </div>
  );
}

function ShopV3() {
  const used = Object.values(SHOP).reduce((n, l) => n + l.length, 0);
  return (
    <Phone section="you">
      <main className="flex min-h-screen flex-col gap-4 px-5" style={{ background: "#F7F2FF" }}>
        <Awning2 />
        <span className="-mt-1 flex flex-col items-start">
          <span className="ml-8 flex w-[60%] justify-between"><span className="h-3 w-0.5 bg-ink/40" /><span className="h-3 w-0.5 bg-ink/40" /></span>
          <span className="rounded-[14px] border-[3px] border-ink bg-white px-4 py-1.5 text-xl font-extrabold tracking-[-0.01em] shadow-[3px_3px_0_#1E1B2E]">James's Treat Shop</span>
        </span>
        <div className="flex items-center justify-between gap-2"><BagChip n={2} /><Wallet pts={BALANCE} /></div>
        <div className="flex flex-col gap-1 rounded-[24px] bg-white/75 p-4">
          {TIERS.map((tier) => {
            const items = SHOP[tier.key].map((t) => ({ ...t, cost: priceOf(tier.days, t.nudge) }));
            const empty = 4 - items.length;
            return (
              <div key={tier.key} className="flex flex-col pb-3">
                <span className="mb-2 flex items-baseline justify-between px-1"><span className="text-[15px] font-extrabold">{tier.title}</span><span className="text-xs font-bold text-quiet">{tier.sub}</span></span>
                <div className="relative -mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
                  <div className="flex w-max flex-col">
                    <div className="flex items-end gap-2">
                      {items.map((t, i) => <span key={t.name} className="relative flex w-[96px] flex-none justify-center" style={{ zIndex: 10 - i }}><LookJar t={t} look="gumball" /></span>)}
                      {Array.from({ length: empty }, (_, i) => (
                        <span key={i} className="flex w-[96px] flex-none justify-center">
                          <span className={`flex h-[94px] w-[84px] items-center justify-center rounded-t-[16px] rounded-b-[20px] border-[2.5px] border-dashed ${i === 0 ? "border-[#9C82E6] bg-white/40" : "border-[#D9D6E2]"}`}>
                            {i === 0 && <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#9C82E6] text-white"><PlusIcon size={13} /></span>}
                          </span>
                        </span>
                      ))}
                    </div>
                    <span className="relative z-10 -mx-1 block h-3.5 rounded-[4px] bg-[#D9B48A] shadow-[0_6px_0_#B98F62,0_10px_14px_rgba(30,27,46,.14)]" />
                    <div className="relative z-20 -mt-[11px] flex gap-2">
                      {items.map((t) => <span key={t.name} className="flex w-[96px] flex-none justify-center"><span className={`rounded-[5px] px-1.5 py-px text-[11px] font-extrabold shadow-[0_1px_2px_rgba(30,27,46,.25)] ${BALANCE >= t.cost ? "bg-white text-ink" : "bg-[#EDEBF2] text-quiet"}`}>{t.cost.toLocaleString()}<span className="text-[9px]"> pts</span></span></span>)}
                    </div>
                    <div className="mt-2 flex gap-2">
                      {items.map((t) => (
                        <span key={t.name} className="flex w-[96px] flex-none flex-col items-center">
                          <span className="text-center text-[13px] font-extrabold leading-tight">{t.name}</span>
                          {BALANCE < t.cost && <span className="text-[11px] font-bold text-quiet">{(t.cost - BALANCE).toLocaleString()} to go</span>}
                        </span>
                      ))}
                      {empty > 0 && <span className="w-[96px] flex-none text-center text-[13px] font-extrabold text-quiet">Stock a treat</span>}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <span className="pb-2 text-center text-xs font-semibold text-quiet">Prices follow your usual pace, about {DAY} points a day.</span>
        <Counter n={2} pts={priceOf(2, -0.2) + priceOf(7, -0.1)} />
      </main>
    </Phone>
  );
}

/** An empty-ish jar outline at a given size, for the size picker */
function SizeJar({ scale, on, colour, balls }: { scale: number; on: boolean; colour: ColourKey; balls: number }) {
  const [light, deep] = COLOUR[colour];
  const w = 64 * scale, h = 70 * scale, d = 13 * scale;
  const perRow = Math.max(2, Math.floor((w - 10) / (d + 2)));
  return (
    <span className="relative block" style={{ width: w, height: h }}>
      <span className="absolute left-1/2 top-0 z-10 h-[9px] w-[66%] -translate-x-1/2 rounded-[4px]" style={{ background: on ? deep : "#D9D6E2" }} />
      <span className="absolute inset-x-0 bottom-0 top-[6px] flex flex-wrap-reverse content-start justify-center gap-[2px] overflow-hidden rounded-t-[12px] rounded-b-[16px] border-[2.5px] border-white p-[4px]"
        style={{ background: on ? light : "#F3F2F7", boxShadow: on ? `0 0 0 2.5px ${deep}` : "0 2px 6px rgba(30,27,46,.08)", width: "100%" }}>
        {Array.from({ length: Math.min(balls, perRow * 4) }, (_, i) => <span key={i} className="block flex-none rounded-full" style={{ width: d, height: d, background: on ? deep : "#D9D6E2" }} />)}
      </span>
    </span>
  );
}

/** Stocking a treat: the size is a jar size; the price is shown as days of your usual effort */
function StockV3() {
  const icons = Object.keys(ICON);
  const t = { name: "New running shoes", colour: "fitness" as ColourKey, icon: "bag" };
  const days = 21, nudgeDays = 2, total = days + nudgeDays;
  const price = nice(DAY * total);
  return (
    <>
      <ShopV3 />
      <SheetFrame>
        <div className="flex items-start justify-between"><h2 className="m-0 text-xl font-extrabold">Stock a treat</h2><span className="flex h-9 w-9 items-center justify-center rounded-full bg-card"><CloseIcon /></span></div>
        <span className="rounded-2xl border-[1.5px] border-ink px-4 py-3.5 text-base font-bold">{t.name}</span>
        <span className="text-lg font-extrabold">How big a treat?</span>
        <div className="flex items-end justify-between gap-2 rounded-[22px] bg-card px-4 pb-3 pt-4">
          {([["Little", 0.7, 3, "little"], ["Treat", 0.95, 8, "treat"], ["Big", 1.2, 16, "big"]] as const).map(([label, sc, balls, key]) => {
            const on = key === "big";
            return (
              <span key={key} className="flex flex-1 flex-col items-center gap-2">
                <SizeJar scale={sc} on={on} colour={t.colour} balls={balls} />
                <span className={`text-sm font-extrabold ${on ? "" : "text-quiet"}`}>{label}</span>
                <span className="-mt-2 text-[11px] font-bold text-quiet">{4 - SHOP[key].length} left</span>
              </span>
            );
          })}
        </div>
        {/* price as days of effort */}
        <div className="flex flex-col gap-3 rounded-[22px] bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-line bg-white"><MinusIcon /></span>
            <span className="flex flex-col items-center"><span className="text-[26px] font-extrabold leading-none tracking-[-0.02em]">{price.toLocaleString()} pts</span><span className="mt-1 text-xs font-bold text-quiet">about {total} of your days</span></span>
            <span className="flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-line bg-white"><PlusIcon /></span>
          </div>
          <div className="flex flex-col gap-1.5" role="img" aria-label={`${total} days`}>
            {[0, 1, 2, 3].map((w) => (
              <span key={w} className="flex gap-1.5">
                {Array.from({ length: 7 }, (_, d) => {
                  const n = w * 7 + d;
                  const filled = n < days, extra = n >= days && n < total;
                  return <span key={d} className="h-[22px] flex-1 rounded-[7px]" style={{ background: filled ? COLOUR[t.colour][1] : extra ? COLOUR[t.colour][0] : "#ECEAF2", boxShadow: extra ? `inset 0 0 0 2px ${COLOUR[t.colour][1]}` : undefined }} />;
                })}
              </span>
            ))}
          </div>
          <span className="text-xs font-semibold leading-relaxed text-quiet">Each square is one of your usual days. A big treat is about 3 weeks; you've added 2 days. You can go up to a quarter more or less.</span>
        </div>
        <span className="text-lg font-extrabold">Label</span>
        <div className="grid grid-cols-5 gap-2">{icons.map((k) => (
          <span key={k} className={`flex aspect-square items-center justify-center rounded-2xl ${k === t.icon ? "bg-ink" : "bg-card"}`}><TreatIcon name={k} size={26} colour={k === t.icon ? "#fff" : "#1E1B2E"} /></span>
        ))}</div>
        <BottomBar><PrimaryButton>Put it on the shelf</PrimaryButton></BottomBar>
      </SheetFrame>
    </>
  );
}

/* ---------------- Checkout pop-up: a receipt printing out of the till ---------------- */
function TillCheckout() {
  const items = [
    { name: "Fancy coffee", colour: "pets" as ColourKey, icon: "coffee", cost: priceOf(2, -0.2), qty: 1 },
    { name: "Takeaway night", colour: "cooking" as ColourKey, icon: "takeaway", cost: priceOf(7, -0.1), qty: 1 },
  ];
  const total = items.reduce((n, t) => n + t.cost * t.qty, 0);
  return (
    <>
      <ShopV3 />
      <div className="fixed inset-0 z-40 flex items-end">
        <div className="absolute inset-0 bg-[rgba(30,27,46,0.45)]" />
        <div className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[28px] bg-[#F7F2FF]">
          {/* the till, seen from the front */}
          <div className="relative flex flex-col items-center bg-[#7D63C9] px-5 pb-0 pt-3 shadow-[inset_0_-6px_0_rgba(0,0,0,.12)]">
            <span className="mb-2 h-[5px] w-10 rounded-full bg-white/40" />
            <span className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/85"><CloseIcon /></span>
            <span className="flex w-[78%] items-center justify-between rounded-[12px] bg-[#2B2440] px-4 py-2.5 font-mono text-[#B9F6C9] shadow-[inset_0_0_0_3px_#3D3457]">
              <span className="text-xs font-bold tracking-[0.15em]">TOTAL</span><span className="text-2xl font-bold">{total} PTS</span>
            </span>
            <span className="mt-3 grid w-[78%] grid-cols-6 gap-1.5">{Array.from({ length: 12 }, (_, i) => <span key={i} className="h-3 rounded-[4px] bg-white/75 shadow-[0_2px_0_rgba(0,0,0,.15)]" />)}</span>
            {/* paper slot */}
            <span className="mt-4 h-3 w-[86%] rounded-t-[6px] bg-[#2B2440]" />
          </div>
          {/* the receipt, printed out of the slot */}
          <div className="relative -mt-1 flex justify-center overflow-y-auto px-5 pb-36">
            <div className="relative w-[82%] bg-white px-5 pb-8 pt-5 font-mono text-[13px] text-ink shadow-[0_10px_24px_rgba(30,27,46,.12)]"
              style={{ WebkitMaskImage: "linear-gradient(#000,#000), radial-gradient(circle at 7px 0, transparent 6.5px, #000 7px)", WebkitMaskSize: "100% calc(100% - 7px), 14px 7px", WebkitMaskPosition: "top, bottom", WebkitMaskRepeat: "no-repeat, repeat-x", maskImage: "linear-gradient(#000,#000), radial-gradient(circle at 7px 0, transparent 6.5px, #000 7px)", maskSize: "100% calc(100% - 7px), 14px 7px", maskPosition: "top, bottom", maskRepeat: "no-repeat, repeat-x" }}>
              <span className="block text-center text-[15px] font-bold tracking-[0.12em]">JAMES'S TREAT SHOP</span>
              <span className="block text-center text-[11px] text-quiet">Sat 5 Dec · 8:58pm · till 1</span>
              <span className="my-3 block border-t-2 border-dashed border-ink/25" />
              {items.map((t) => (
                <div key={t.name} className="flex items-center gap-2.5 py-2">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full" style={{ background: COLOUR[t.colour][0], boxShadow: `inset 0 0 0 1.5px ${COLOUR[t.colour][1]}` }}><TreatIcon name={t.icon} size={18} /></span>
                  <span className="flex min-w-0 flex-1 flex-col"><span className="truncate font-sans text-sm font-extrabold">{t.name}</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-quiet"><span className="flex h-5 w-5 items-center justify-center rounded-full border border-line font-sans"><MinusIcon size={8} /></span>{t.qty}<span className="flex h-5 w-5 items-center justify-center rounded-full border border-line font-sans"><PlusIcon size={8} /></span></span></span>
                  <span className="font-bold">{t.cost * t.qty}</span>
                </div>
              ))}
              <span className="my-3 block border-t-2 border-dashed border-ink/25" />
              <div className="flex justify-between"><span>IN YOUR JAR</span><span>{BALANCE.toLocaleString()}</span></div>
              <div className="flex justify-between"><span>BASKET</span><span>−{total}</span></div>
              <div className="mt-2 flex justify-between border-t-2 border-ink pt-2 text-base font-bold"><span>LEFT</span><span>{(BALANCE - total).toLocaleString()}</span></div>
              <span className="mt-4 block text-center text-[11px] leading-relaxed text-quiet">** THANK YOU FOR SHOPPING **<br />Your treats go in My treats.<br />Enjoy them whenever you like.</span>
              {/* barcode */}
              <span className="mx-auto mt-3 flex h-8 w-[70%] gap-[2px]">{Array.from({ length: 34 }, (_, i) => <span key={i} className="h-full bg-ink" style={{ width: [1, 2, 1, 3, 1, 2][i % 6] }} />)}</span>
            </div>
          </div>
          {/* the till's big key */}
          <div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,#F7F2FF_70%,rgba(247,242,255,0))] px-5 pb-8 pt-6">
            <span className="flex h-[58px] items-center justify-center rounded-[18px] bg-ink text-[17px] font-extrabold text-white shadow-[0_5px_0_#000]">Pay {total} pts</span>
            <span className="mt-2 block text-center text-xs font-bold text-quiet">Keep shopping</span>
          </div>
        </div>
      </div>
    </>
  );
}

/** Holding a jar: edit or take it off the shelf */
function JarHold() {
  const t = { name: "Takeaway night", colour: "cooking" as ColourKey, icon: "takeaway", cost: priceOf(7, -0.1) };
  const [light, deep] = COLOUR[t.colour];
  return (
    <>
      <ShopV3 />
      <SheetFrame>
        <div className="flex items-center gap-4 rounded-[22px] p-4" style={{ background: light }}>
          <span className="flex w-[90px] flex-none justify-center"><LookJar t={t} look="gumball" /></span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-ink/60">Treat · about a week</span>
            <span className="text-lg font-extrabold leading-tight">{t.name}</span>
            <span className="text-sm font-bold text-ink/60">{t.cost} pts · bought 3 times</span>
          </span>
          <span className="flex h-9 w-9 flex-none items-center justify-center self-start rounded-full bg-white/70"><CloseIcon /></span>
        </div>
        {[
          { icon: <EditIconMock />, t: "Edit", d: "Name, label, colour, price", danger: false },
          { icon: <PlusIcon size={14} />, t: "Add to basket", d: `${t.cost} pts`, danger: false },
          { icon: <MinusIcon size={14} />, t: "Take off the shelf", d: "Frees up a space. Treats you've bought stay in My treats.", danger: true },
        ].map((o) => (
          <span key={o.t} className="flex items-center gap-3.5 rounded-[18px] bg-card p-3.5">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full" style={o.danger ? { background: "#FDE4E4", color: "#C4363B" } : { background: light, boxShadow: `inset 0 0 0 1.5px ${deep}` }}>{o.icon}</span>
            <span className="flex flex-col gap-0.5"><span className="text-[15px] font-extrabold" style={o.danger ? { color: "#C4363B" } : undefined}>{o.t}</span><span className="text-xs font-semibold text-quiet">{o.d}</span></span>
          </span>
        ))}
      </SheetFrame>
    </>
  );
}
const EditIconMock = () => <svg width="16" height="16" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M9.5 2.5 11.5 4.5 5 11H3V9L9.5 2.5Z" /></svg>;

/** The earlier stocking sheet (size cards + nudge slider), over the counter shop */
function StockV2b() {
  return <StockV2Over />;
}

export function Mocks({ which }: { which: string }) {
  const M: Record<string, () => ReactNode> = { till: TillCheckout, hold: JarHold, stock2b: StockV2b, shop3: ShopV3, stock3: StockV3, shop2: ShopV2, stock2: StockV2, gumball: () => <LookShop look="gumball" />, lolly: () => <LookShop look="lolly" />, icon: () => <LookShop look="icon" />, both: () => <LookShop look="both" />, stock: StockTreat, shopA2: ShopA2, shopA: ShopA, shopB: ShopB, shopC: ShopC, checkout: Checkout, dip: DipLocked, market: Market, buy: Buy, spin: Spin, rewards: Rewards, claim: Claim, "new-reward": NewReward, wrap1: Wrap1, wrap2: Wrap2, wrap3: Wrap3, "wrap-card": WrapCard };
  const C = M[which] ?? Rewards;
  return <C />;
}
