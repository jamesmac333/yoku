// The rules of Yoku as pure functions, so they can be tested and shared by server and app.
import type { Frequency, Level, PayFrequency, Settings, Task, Weekday } from "./model.ts";

/** Points per level: Easy, Medium, Hard, Extreme */
export const POINTS: Record<Level, number> = { 0: 10, 1: 20, 2: 35, 3: 50 };
/** Household habits earn 1.5× (rounded to 5): they help everyone, and they're the ones we put off */
export const HOUSEHOLD_BONUS = 1.5;
export const HOUSEHOLD_POINTS: Record<Level, number> = { 0: 15, 1: 30, 2: 55, 3: 75 };
/**
 * Where your points come from: you pick a split (say 30% personal, 70% household) and each side gets a multiplier
 * that makes your usual mix of pops earn that split. With no split set, the standard is personal 1×, household 1.5×.
 */
export interface Weights { personalX?: number | null; householdX?: number | null }
export const STANDARD = { personal: 1, household: 1.5 } as const;
/** A side's multiplier, standard if none is set */
export const multiplierOf = (side: "personal" | "household", w?: Weights | null) =>
  (side === "household" ? w?.householdX : w?.personalX) ?? STANDARD[side];

/** Points a task earns when popped. One-offs earn plain points whatever the split */
export const pointsFor = (t: { side: "personal" | "household"; level: Level; oneOff?: boolean }, w?: Weights | null) => {
  if (t.oneOff) return POINTS[t.level];
  const m = t.side === "household" ? w?.householdX : w?.personalX;
  if (m == null) return t.side === "household" ? HOUSEHOLD_POINTS[t.level] : POINTS[t.level];
  return Math.max(5, Math.round((POINTS[t.level] * m) / 5) * 5);
};

/**
 * Multipliers that make a mix of pops earn the split. The mix is each side's points before any multiplier.
 * The day's total stays what it would be at the standard, so only the split moves.
 * Kept between 0.2× and 5×, to the nearest 0.05. Null if either side has nothing to go on.
 */
export function weightsForSplit(split: number, mix: { personal: number; household: number }): { personalX: number; householdX: number } | null {
  if (!(mix.personal > 0) || !(mix.household > 0)) return null;
  const total = mix.personal * STANDARD.personal + mix.household * STANDARD.household;
  const tidy = (x: number) => Math.round(Math.min(5, Math.max(0.2, x)) * 20) / 20;
  let personalX = ((split / 100) * total) / mix.personal, householdX = (((100 - split) / 100) * total) / mix.household;
  // The side you put first never earns less per task than the other. If you already do so much of it that
  // the split would make it cheaper, both sides earn the same and you simply get more than your split from it.
  const first = split > 50 ? "personal" : split < 50 ? "household" : null;
  if ((first === "personal" && personalX < householdX) || (first === "household" && householdX < personalX)) {
    personalX = householdX = total / (mix.personal + mix.household);
  }
  return { personalX: tidy(personalX), householdX: tidy(householdX) };
}
/** The personal share (%) a mix earns with these weights */
export const shareOf = (mix: { personal: number; household: number }, w?: Weights | null) => {
  const p = mix.personal * multiplierOf("personal", w), h = mix.household * multiplierOf("household", w);
  return p + h > 0 ? Math.round((p / (p + h)) * 100) : 50;
};
/** How a side earns, for labels: "70% of your points" with a split, otherwise the standard multiplier */
export const earnsText = (side: "personal" | "household", s: Weights & { split?: number | null }) =>
  s.split ? `${side === "personal" ? s.split : 100 - s.split}% of your points` : `${STANDARD[side]}× points`;
/** A task list's mix: each task's points times how often it comes round */
export const mixOfTasks = (tasks: { side: "personal" | "household"; level: Level; frequency: Frequency }[]) => {
  const mix = { personal: 0, household: 0 };
  for (const t of tasks) mix[t.side] += POINTS[t.level] * TIMES_PER_WEEK[t.frequency];
  return mix;
};
/** Rounded to the nearest 10%, between 10% and 90% */
export const tidySplit = (n: number) => Math.min(90, Math.max(10, Math.round(n / 10) * 10));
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
/** Morning recommendations shown before "see all", by energy */
/** How many suggestions the morning screen shows, personal and household together, by mood. The rest are a tap away, grouped by habit */
export const ENERGY_COUNT = { low: 3, steady: 5, bright: 7 } as const;

/** A treat's price: your usual day × the tier's days × the nudge, rounded to a tidy number */
export function treatPrice(day: number, tier: "little" | "treat" | "big", nudge: number): number {
  const days = tier === "little" ? 2 : tier === "treat" ? 7 : 21;
  const n = day * days * (1 + Math.max(-0.25, Math.min(0.25, nudge)));
  return n < 500 ? Math.round(n / 10) * 10 : n < 2000 ? Math.round(n / 50) * 50 : Math.round(n / 100) * 100;
}

/** What a pop earns, saved on the completion at pop time */
export function rewardFor(
  item: { side: "personal" | "household"; level: Level; oneOff: boolean },
  settings: Weights,
  taskPriceCents: number | null = null,
): { points: number; cents: number } {
  // Pocket money is retired: every pop earns points, weighted by your split. (Old pops keep the cents they earned.)
  void taskPriceCents;
  return { points: pointsFor(item, settings), cents: 0 };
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
