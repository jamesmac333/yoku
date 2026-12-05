// The rules of Yoku as pure functions, so they can be tested and shared by server and app.
import type { Frequency, Level, PayFrequency, Settings, Task, Weekday } from "./model.ts";

/** Points per level: Easy, Medium, Hard, Extreme */
export const POINTS: Record<Level, number> = { 0: 10, 1: 20, 2: 35, 3: 50 };
/** Household habits earn 1.5× (rounded to 5): they help everyone, and they're the ones we put off */
export const HOUSEHOLD_BONUS = 1.5;
export const HOUSEHOLD_POINTS: Record<Level, number> = { 0: 15, 1: 30, 2: 55, 3: 75 };
/** Points a task earns when popped */
export const pointsFor = (t: { side: "personal" | "household"; level: Level; oneOff?: boolean }) =>
  t.side === "household" && !t.oneOff ? HOUSEHOLD_POINTS[t.level] : POINTS[t.level];
/** Price weight per level used by the suggested-price formula */
export const LEVEL_WEIGHT: Record<Level, number> = { 0: 1, 1: 2, 2: 3, 3: 5 };
/** Expected times per week, for the price formula */
export const TIMES_PER_WEEK: Record<Frequency, number> = { daily: 7, x6: 6, x5: 5, x4: 4, x3: 3, x2: 2, weekly: 1, fortnightly: 0.5, monthly: 0.25, adhoc: 0.5 };
/** Expected days between doing a task, for the due score */
export const INTERVAL_DAYS: Record<Exclude<Frequency, "adhoc">, number> = { daily: 1, x6: 7 / 6, x5: 7 / 5, x4: 7 / 4, x3: 7 / 3, x2: 7 / 2, weekly: 7, fortnightly: 14, monthly: 30 };

/** How a frequency reads: "Daily", "3× a week", "Random" */
export function frequencyLabel(f: Frequency): string {
  if (f.startsWith("x")) return `${f.slice(1)}× a week`;
  return { daily: "Daily", weekly: "Weekly", fortnightly: "Fortnightly", monthly: "Monthly", adhoc: "Random" }[f as "daily"];
}
/** Only weekly, fortnightly and monthly tasks have a preferred day */
export const takesDay = (f: Frequency) => f === "weekly" || f === "fortnightly" || f === "monthly";
export const WEEKS_PER_PERIOD: Record<PayFrequency, number> = { weekly: 1, fortnightly: 2, monthly: 52 / 12 };
/** Morning recommendations shown before "see all", by energy */
/** How many suggestions the morning screen shows, personal and household together, by mood. The rest are a tap away, grouped by habit */
export const ENERGY_COUNT = { low: 3, steady: 5, bright: 7 } as const;

/** Round cents to the nearest 50c, never below 50c */
export function roundToFiftyCents(cents: number): number {
  return Math.max(50, Math.round(cents / 50) * 50);
}

/**
 * Suggested chore prices for each level.
 * price = round to $0.50 of ((cap − bonus budget) × 0.9 / Σ(weight × times per week × weeks per period) × level weight)
 * The 10% headroom and the bonus budget keep a typical period comfortably under the cap.
 */
export function suggestPrices(
  chores: Pick<Task, "level" | "frequency">[],
  payCapCents: number,
  payFrequency: PayFrequency,
  goal: { enabled: boolean; bonusCents: number },
): [number, number, number, number] {
  const weeks = WEEKS_PER_PERIOD[payFrequency];
  const bonusBudget = goal.enabled ? goal.bonusCents * Math.round(weeks * 7) : 0;
  const pool = Math.max(0, payCapCents - bonusBudget) * 0.9;
  const units = chores.reduce((sum, c) => sum + LEVEL_WEIGHT[c.level] * TIMES_PER_WEEK[c.frequency] * weeks, 0);
  if (units === 0 || pool === 0) return [150, 300, 450, 750];
  const unit = pool / units;
  return [0, 1, 2, 3].map((l) => roundToFiftyCents(unit * LEVEL_WEIGHT[l as Level])) as [number, number, number, number];
}

/** A treat's price: your usual day × the tier's days × the nudge, rounded to a tidy number */
export function treatPrice(day: number, tier: "little" | "treat" | "big", nudge: number): number {
  const days = tier === "little" ? 2 : tier === "treat" ? 7 : 21;
  const n = day * days * (1 + Math.max(-0.25, Math.min(0.25, nudge)));
  return n < 500 ? Math.round(n / 10) * 10 : n < 2000 ? Math.round(n / 50) * 50 : Math.round(n / 100) * 100;
}

/** What a pop earns, saved on the completion at pop time */
/** Chores are switched on and earn money, so pay periods, prices, the Bank and payday all apply */
export const paysMoney = (s: Pick<Settings, "householdOn" | "choreRewards">) => s.householdOn && s.choreRewards !== "points";

export function rewardFor(
  item: { side: "personal" | "household"; level: Level; oneOff: boolean },
  settings: Pick<Settings, "pricesCents" | "choreRewards">,
  taskPriceCents: number | null = null,
): { points: number; cents: number } {
  // Pocket money is retired: every pop earns points, household habits 1.5×. (Old pops keep the cents they earned.)
  void settings; void taskPriceCents;
  return { points: pointsFor(item), cents: 0 };
}

/**
 * The app day for a moment in time: the calendar date in the user's time zone,
 * where the day only turns over at the reset hour (3am by default).
 */
export function appDate(now: Date, timeZone: string, dayStartHour: number): string {
  const shifted = new Date(now.getTime() - dayStartHour * 3600_000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(shifted);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Whole days from date a to date b (YYYY-MM-DD) */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}

export function weekdayOf(date: string): Weekday {
  return new Date(date + "T00:00:00Z").getUTCDay() as Weekday;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * How due a task is today. Days since last done ÷ expected interval, plus 1 on its preferred day.
 * Never done counts as fully due. Ad hoc tasks have no score (null) and sit in an "anytime" group.
 */
export function dueScore(task: Pick<Task, "frequency" | "preferredDay">, lastDone: string | null, today: string): number | null {
  if (task.frequency === "adhoc") return null;
  const interval = INTERVAL_DAYS[task.frequency];
  const base = lastDone === null ? 1 : Math.max(0, daysBetween(lastDone, today)) / interval;
  const preferred = task.preferredDay !== null && task.preferredDay === weekdayOf(today) ? 1 : 0;
  return base + preferred;
}

/** A soft "due" tint shows at a score of 1 or more */
export const isDue = (score: number | null) => score !== null && score >= 1;

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Daily goal after 14 days: median points on active days × 0.9, rounded to the nearest 5 */
export function calibrateGoal(pointsPerActiveDay: number[]): number | null {
  const active = pointsPerActiveDay.filter((p) => p > 0);
  if (active.length === 0) return null;
  return Math.max(10, Math.round((median(active) * 0.9) / 5) * 5);
}

/**
 * Payday goal check. Offers to lower the goal when it was reached on under 40% of days,
 * or to raise it when reached on over 85% of days and the typical day is 30% above the goal.
 */
export function goalReview(dailyPoints: number[], goal: number): { kind: "lower" | "raise"; suggested: number } | null {
  if (!dailyPoints.length) return null;
  const hitRate = dailyPoints.filter((p) => p >= goal).length / dailyPoints.length;
  const typical = median(dailyPoints.filter((p) => p > 0));
  const suggested = calibrateGoal(dailyPoints);
  if (suggested === null) return null;
  if (hitRate < 0.4 && suggested < goal) return { kind: "lower", suggested };
  if (hitRate > 0.85 && typical >= goal * 1.3 && suggested > goal) return { kind: "raise", suggested };
  return null;
}

/** What to pay yourself: the lower of what was earned and the cap. The first period gets the full cap. */
export const payout = (earnedCents: number, payCapCents: number) => Math.min(earnedCents, payCapCents);

/** The payday after this one */
export function nextPaydayAfter(payday: string, frequency: PayFrequency): string {
  if (frequency === "weekly") return addDays(payday, 7);
  if (frequency === "fortnightly") return addDays(payday, 14);
  const d = new Date(payday + "T00:00:00Z");
  const day = d.getUTCDate();
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next.toISOString().slice(0, 10);
}

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/**
 * Order for suggestions: how due a task is, lifted for daily tasks and for tasks you pop often.
 * Ad hoc tasks have no due score but still rise if you use them a lot.
 */
export function recommendRank(frequency: Frequency, score: number | null, popsLast30Days: number): number {
  return Math.min(score ?? 0.3, 3) + (frequency === "daily" ? 0.5 : 0) + Math.min(popsLast30Days, 10) * 0.1;
}

// ---------- Earnings goal

const STARTING_PRICES: [number, number, number, number] = [150, 300, 450, 750];

type PricedTask = Pick<Task, "level" | "frequency"> & { priceCents?: number | null };

/**
 * The share of your planned household tasks you'll actually do, given how many you do on a typical day.
 * Lots of tasks kept as options shouldn't make each one worth less: you only pick a few each day.
 * With no daily number, it assumes you do them all.
 */
export function shareDone(tasks: PricedTask[], payFrequency: PayFrequency, perDay?: number | null): number {
  if (!perDay) return 1;
  const weeks = WEEKS_PER_PERIOD[payFrequency];
  const planned = tasks.reduce((sum, t) => sum + TIMES_PER_WEEK[t.frequency] * weeks, 0);
  return planned ? Math.min(1, (perDay * 7 * weeks) / planned) : 1;
}

/** Prices that earn about the goal each pay period, doing your usual number of household tasks a day (or all of them) */
export function pricesForGoal(tasks: PricedTask[], goalCents: number, payFrequency: PayFrequency, perDay?: number | null): [number, number, number, number] {
  const weeks = WEEKS_PER_PERIOD[payFrequency];
  const share = shareDone(tasks, payFrequency, perDay);
  // Tasks with their own price keep it, and what they earn comes off the goal first
  const fixed = share * tasks.reduce((sum, t) => sum + (t.priceCents ?? 0) * TIMES_PER_WEEK[t.frequency] * weeks, 0);
  const units = share * tasks.filter((t) => t.priceCents == null).reduce((sum, t) => sum + LEVEL_WEIGHT[t.level] * TIMES_PER_WEEK[t.frequency] * weeks, 0);
  const left = goalCents - fixed;
  if (!units || left <= 0) return STARTING_PRICES;
  return ([0, 1, 2, 3] as Level[]).map((l) => Math.max(50, roundToFiftyCents((left / units) * LEVEL_WEIGHT[l]))) as [number, number, number, number];
}

/** Roughly what a pay period earns at these prices, doing your usual number of household tasks a day (or all of them). A task's own price wins */
export function likelyEarnings(tasks: PricedTask[], prices: readonly number[], payFrequency: PayFrequency, perDay?: number | null): number {
  const weeks = WEEKS_PER_PERIOD[payFrequency];
  const share = shareDone(tasks, payFrequency, perDay);
  return Math.round((share * tasks.reduce((sum, t) => sum + (t.priceCents ?? prices[t.level]) * TIMES_PER_WEEK[t.frequency] * weeks, 0)) / 50) * 50;
}

/** A starting goal for accounts that don't have one: about two-thirds of the cap, to the dollar */
export const suggestedGoal = (payCapCents: number) => Math.max(500, Math.round((payCapCents * 2) / 3 / 100) * 100);
