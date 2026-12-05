// Design mock-ups only (dev, ?mock=…): rewards shop and weekly wrap. Static data, nothing saved.
import { useEffect, type ReactNode } from "react";
import type { ColourKey, Level } from "../../shared/model.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { BottomBar, ChevronIcon, CloseIcon, DashedAdd, MinusIcon, PlusIcon, PrimaryButton } from "../components/ui.tsx";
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

export function Mocks({ which }: { which: string }) {
  const M: Record<string, () => ReactNode> = { market: Market, buy: Buy, spin: Spin, rewards: Rewards, claim: Claim, "new-reward": NewReward, wrap1: Wrap1, wrap2: Wrap2, wrap3: Wrap3, "wrap-card": WrapCard };
  const C = M[which] ?? Rewards;
  return <C />;
}
