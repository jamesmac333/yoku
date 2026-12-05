import { useEffect, useState } from "react";
import type { BankView, Me, PeriodDetail, PayFrequency } from "../../shared/model.ts";
import { formatCents } from "../../shared/rules.ts";
import { api } from "../api.ts";
import { AppIcon } from "../components/Logo.tsx";
import { COLOUR } from "../components/Pill.tsx";
import { CloseIcon, PrimaryButton, TextButton } from "../components/ui.tsx";
const periodWord = (f: PayFrequency) => (f === "weekly" ? "week" : f === "monthly" ? "month" : "fortnight");
const shortDate = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

type Step = "summary" | "paid" | "review";

/** Payday: one number to pay yourself, a single tick, a short celebration, and an optional goal check */
export function PaydayFlow({ me, payday, onDone }: { me: Me; payday: string; onDone: () => void }) {
  const s = me.settings;
  const [detail, setDetail] = useState<PeriodDetail | null>(null);
  const [bank, setBank] = useState<BankView | null>(null);
  const [step, setStep] = useState<Step>("summary");
  const [lifetime, setLifetime] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.period(payday), api.bank()]).then(([d, b]) => {
      setDetail(d); setBank(b);
      if (d.period.paidAt) { setLifetime(d.lifetimeCents); setStep("paid"); }
    }).catch((e) => setError((e as Error).message));
  }, [payday]);

  if (error) return <main className="mx-auto flex min-h-full max-w-[460px] flex-col items-center justify-center gap-4 px-5 text-center"><p className="m-0 font-bold">{error}</p><PrimaryButton onClick={onDone}>Back</PrimaryButton></main>;
  if (!detail) return <div aria-busy="true" className="min-h-full" />;

  const p = detail.period;
  const word = periodWord(s.payFrequency);
  const review = s.goalEnabled && s.goalPoints ? bank?.goalReview ?? null : null;
  const max = Math.max(1, ...detail.byGroup.map((g) => g.cents), detail.bonusCents);

  async function paid() {
    try {
      await api.markPaid(p.payday);
      setLifetime(detail!.lifetimeCents + p.payoutCents);
      setStep("paid");
    } catch (e) { setError((e as Error).message); }
  }

  if (step === "paid") {
    return (
      <main className="relative mx-auto flex min-h-full max-w-[460px] flex-col px-6 pb-10 pt-8">
        <div className="fade-in flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <AppIcon size={96} />
          <span className="text-[15px] font-bold text-quiet">Paid to yourself</span>
          <span className="text-[64px] font-extrabold leading-none tracking-[-0.03em]">{formatCents(p.payoutCents)}</span>
          <span className="max-w-[300px] text-[15px] font-semibold leading-relaxed text-quiet">
            Nice work this {word}. Your lifetime household money is now <span className="font-extrabold text-ink">{formatCents(lifetime)}</span>.
          </span>
        </div>
        <PrimaryButton onClick={() => (review ? setStep("review") : onDone())}>{review ? "Continue" : "Done"}</PrimaryButton>
      </main>
    );
  }

  if (step === "review" && review) {
    return <GoalReview current={s.goalPoints!} review={review} onDone={onDone} />;
  }

  return (
    <main className="mx-auto flex min-h-full max-w-[460px] flex-col gap-[22px] px-5 pb-10 pt-8">
      <div className="flex items-center justify-between"><span className="text-sm font-medium text-quiet">{shortDate(p.payday)}</span><button type="button" aria-label="Close" onClick={onDone} className="flex h-9 w-9 items-center justify-center rounded-full border-0 bg-white text-ink"><CloseIcon /></button></div>
      <h1 className="-mt-3 m-0 text-[34px] font-extrabold leading-tight tracking-[-0.02em]">It's payday</h1>
      <section className="flex flex-col gap-1.5 rounded-[26px] bg-hero p-6">
        <span className="text-sm font-bold">{me.settings.moneyRetired ? "Your last pocket money" : `Your pay this ${word}`}</span>
        <span className="text-[56px] font-extrabold leading-none tracking-[-0.03em]">{formatCents(p.payoutCents)}</span>
        <span className="text-[13px] font-bold text-quiet">
          {detail.chores} household task{detail.chores === 1 ? "" : "s"} popped{detail.goalDays ? ` · ${detail.goalDays} daily goal${detail.goalDays === 1 ? "" : "s"} reached` : ""}
        </span>
        {p.earnedCents > p.payoutCents && (
          <span className="text-xs font-semibold text-quiet">You earned {formatCents(p.earnedCents)}; your pay cap is {formatCents(p.payoutCents)}.</span>
        )}
      </section>
      {(detail.byGroup.length > 0 || detail.bonusCents > 0) && (
        <section className="flex flex-col gap-3" aria-label="Where it came from">
          <h2 className="m-0 text-lg font-extrabold">Where it came from</h2>
          {[...detail.byGroup.map((g) => ({ name: g.name, cents: g.cents, colour: COLOUR[g.colour] })), ...(detail.bonusCents ? [{ name: "Goal bonus", cents: detail.bonusCents, colour: COLOUR.goal }] : [])].map((r) => (
            <div key={r.name} className="flex items-center gap-2.5">
              <span className="w-24 truncate text-[13px] font-bold">{r.name}</span>
              <span className="flex h-[26px] flex-1"><span className="flex h-[26px] overflow-hidden rounded-[13px]" style={{ width: `${Math.max(8, (r.cents / max) * 100)}%` }}>
                <span style={{ flex: 3, background: r.colour[0] }} /><span style={{ flex: 1, background: r.colour[1] }} /></span></span>
              <span className="w-16 text-right text-[13px] font-extrabold">{formatCents(r.cents)}</span>
            </div>
          ))}
        </section>
      )}
      <section className="flex flex-col gap-2.5 rounded-[22px] bg-card p-5">
        <span className="text-lg font-extrabold">Pay yourself {formatCents(p.payoutCents)}</span>
        <span className="text-[13px] font-medium leading-relaxed text-quiet">Move it to wherever you keep your fun money, then tick it off.</span>
        <PrimaryButton onClick={paid}>I've paid myself</PrimaryButton>
        <span className="text-center text-xs font-bold text-quiet">Not yet? It'll wait in the Shop.</span>
      </section>
    </main>
  );
}

function GoalReview({ current, review, onDone }: { current: number; review: { kind: "lower" | "raise"; suggested: number }; onDone: () => void }) {
  const [choice, setChoice] = useState<"change" | "keep">("change");
  const save = async () => { if (choice === "change") await api.updateSettings({ goalPoints: review.suggested }).catch(() => {}); onDone(); };
  const options: ["change" | "keep", string, string][] = [
    ["change", `${review.kind === "lower" ? "Lower" : "Raise"} it to ${review.suggested} pts`, review.kind === "lower" ? "Closer to your typical day" : "You've been flying past it"],
    ["keep", `Keep ${current} pts`, "No change"],
  ];
  return (
    <main className="mx-auto flex min-h-full max-w-[460px] flex-col gap-4 px-5 pb-10 pt-10">
      <span className="text-sm font-medium text-quiet">Payday · one more thing</span>
      <h1 className="m-0 text-[34px] font-extrabold leading-tight tracking-[-0.02em]">How's your daily goal?</h1>
      <p className="m-0 text-sm font-medium leading-relaxed text-quiet">
        {review.kind === "lower" ? "You reached it on fewer than half your days. A slightly lower goal might feel better." : "You reached it almost every day. You could aim a little higher."} It's completely up to you.
      </p>
      <div role="radiogroup" aria-label="Daily goal" className="flex flex-col gap-2">
        {options.map(([k, t, d]) => (
          <button key={k} type="button" role="radio" aria-checked={choice === k} onClick={() => setChoice(k)}
            className={`flex items-center justify-between rounded-[18px] border-2 p-4 text-left ${choice === k ? "border-ink bg-white" : "border-transparent bg-card"}`}>
            <span className="flex flex-col"><span className="text-[15px] font-extrabold">{t}</span><span className="text-xs font-semibold text-quiet">{d}</span></span>
            <span aria-hidden="true" className={`h-[22px] w-[22px] rounded-full border-2 ${choice === k ? "border-ink bg-ink" : "border-[#C9C6D3] bg-white"}`} />
          </button>
        ))}
      </div>
      <div className="mt-2"><PrimaryButton onClick={save}>Continue</PrimaryButton></div>
    </main>
  );
}
