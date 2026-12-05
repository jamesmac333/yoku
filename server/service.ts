import crypto from "crypto";
import {
  DEFAULT_SETTINGS, type BankView, type Completion, type DayPack, type Level, type PackItem, type PayPeriod,
  type PopResult, type Recommendation, type ScheduledOneOff, type Settings, type Task, type TodayView, type User,
} from "../src/shared/model.ts";
import { addDays, appDate, calibrateGoal, daysBetween, dueScore, goalReview, isDue, nextPaydayAfter, paysMoney, payout, pointsFor, pricesForGoal, recommendRank, rewardFor, treatPrice } from "../src/shared/rules.ts";
import type { Store } from "./store.ts";
import { BadInput } from "./validate.ts";
import type { DayTotals, Energy, MonthTotals, ShopView, Treat, TreatIcon, TreatTicket, TreatTier } from "../src/shared/model.ts";
import { TREAT_TIERS, TREATS_PER_TIER } from "../src/shared/model.ts";

// Yoku's behaviour on the server: the day's pack, pops, undo, pay periods and the bank.
// Every function works inside one user's space, users/{uid}/…

export class NotFound extends Error {}
export class Conflict extends Error {}

/** How long after a pop the server still accepts undo (the app shows Undo for 5 seconds) */
export const UNDO_GRACE_MS = 2 * 60_000;
const MAX_POCKETS = 60;

export const newId = () => crypto.randomBytes(12).toString("base64url");

/** How late a pop saved while offline can still be sent */
const OFFLINE_GRACE_MS = 48 * 3600_000;

const P = {
  user: (u: string) => `users/${u}`,
  settings: (u: string) => `users/${u}/meta/settings`,
  tasks: (u: string) => `users/${u}/tasks`,
  task: (u: string, id: string) => `users/${u}/tasks/${id}`,
  groups: (u: string) => `users/${u}/groups`,
  group: (u: string, id: string) => `users/${u}/groups/${id}`,
  days: (u: string) => `users/${u}/days`,
  day: (u: string, date: string) => `users/${u}/days/${date}`,
  scheduled: (u: string) => `users/${u}/meta/scheduled`,
  completions: (u: string) => `users/${u}/completions`,
  completion: (u: string, id: string) => `users/${u}/completions/${id}`,
  months: (u: string) => `users/${u}/months`,
  month: (u: string, ym: string) => `users/${u}/months/${ym}`,
  stats: (u: string) => `users/${u}/meta/stats`,
  periods: (u: string) => `users/${u}/periods`,
  period: (u: string, id: string) => `users/${u}/periods/${id}`,
  treats: (u: string) => `users/${u}/treats`,
  treat: (u: string, id: string) => `users/${u}/treats/${id}`,
  tickets: (u: string) => `users/${u}/tickets`,
  ticket: (u: string, id: string) => `users/${u}/tickets/${id}`,
  /** Running total spent in the shop, changed only inside a transaction so two checkouts can't both spend the same points */
  wallet: (u: string) => `users/${u}/meta/wallet`,
};
export const paths = P;

export type AddInput = { taskId: string } | { oneOff: { name: string; level: Level } };

const emptyPack = (date: string): DayPack => ({ date, items: [], confirmed: false, goalBonusCents: 0 });

export class Yoku {
  constructor(private store: Store, private uid: string, private now: () => Date = () => new Date()) {}

  // ---------- basics

  async settings(): Promise<Settings> {
    return { ...DEFAULT_SETTINGS, ...((await this.store.get<Settings>(P.settings(this.uid))) || {}) };
  }

  async saveSettings(patch: Partial<Settings>): Promise<Settings> {
    const current = await this.settings();
    const next = { ...current, ...patch };
    if (("personalOn" in patch || "householdOn" in patch) && !next.personalOn && !next.householdOn) throw new Conflict("Keep personal or household habits switched on.");
    // Earning money needs a payday; switching from points to money starts a fresh pay period today
    const startsPaying = paysMoney(next) && !paysMoney(current);
    if (startsPaying && (!next.nextPayday || next.nextPayday <= this.today(next))) throw new Conflict("Pick your next payday to earn money for household habits.");
    if (startsPaying) next.periodStart = this.today(next);
    // The first payday set starts the first pay period today. It gets the full cap.
    if (next.nextPayday && !next.periodStart) next.periodStart = this.today(next);
    if (next.periodStart && next.nextPayday && next.nextPayday <= next.periodStart) {
      next.periodStart = this.today(next);
    }
    // Setting a price by hand means you're choosing prices yourself, so they stop re-balancing
    if ("pricesCents" in patch && !("autoPrices" in patch)) next.autoPrices = false;
    await this.store.set(P.settings(this.uid), next);
    const affectsPrices = ["earnGoalCents", "payFrequency", "autoPrices", "householdOn", "choreRewards", "choresPerDay"].some((k) => k in patch);
    if (affectsPrices) return (await this.reprice()) ?? next;
    return next;
  }

  /**
   * Re-balance household prices so doing every household task as planned earns about the goal.
   * Runs whenever household tasks or the goal change, if prices are on auto. Past pops keep what they earned.
   * Returns the saved settings if prices changed, else null.
   */
  async reprice(): Promise<Settings | null> {
    const s = await this.settings();
    if (!s.autoPrices || !s.earnGoalCents || !paysMoney(s)) return null;
    const archivedGroups = new Set((await this.store.list<import("../src/shared/model.ts").Group>(P.groups(this.uid))).filter((g) => g.archived).map((g) => g.id));
    const tasks = (await this.store.list<Task>(P.tasks(this.uid))).filter((t) => t.side === "household" && !t.archived && !archivedGroups.has(t.groupId));
    if (!tasks.length) return null;
    const prices = pricesForGoal(tasks, s.earnGoalCents, s.payFrequency, s.choresPerDay);
    if (prices.every((c, i) => c === s.pricesCents[i])) return null;
    const next = { ...s, pricesCents: prices };
    await this.store.set(P.settings(this.uid), next);
    return next;
  }

  today(s: Pick<Settings, "timeZone" | "dayStartHour">): string {
    return appDate(this.now(), s.timeZone, s.dayStartHour);
  }

  private async user(): Promise<User> {
    const u = await this.store.get<User>(P.user(this.uid));
    if (!u) throw new NotFound("Account not found.");
    return u;
  }

  private async task(id: string): Promise<Task> {
    const t = await this.store.get<Task>(P.task(this.uid, id));
    if (!t) throw new NotFound("That task doesn't exist.");
    return t;
  }

  private async completionsOn(date: string): Promise<Completion[]> {
    return this.store.query<Completion>(P.completions(this.uid), "date", "==", date);
  }

  private async completionsFrom(date: string): Promise<Completion[]> {
    return this.store.query<Completion>(P.completions(this.uid), "date", ">=", date);
  }

  // ---------- pay periods

  /**
   * Close any pay periods whose payday has arrived. The period closes at the start of payday
   * (the reset hour), and pays the lower of what was earned and the cap.
   */
  async closeDuePeriods(): Promise<Settings> {
    let s = await this.settings();
    const today = this.today(s);
    let guard = 0;
    while (paysMoney(s) && s.nextPayday && today >= s.nextPayday && guard++ < 60) {
      const start = s.periodStart ?? (await this.user()).createdAt.slice(0, 10);
      const payday = s.nextPayday;
      const earned = await this.earnedBetween(start, payday);
      const existing = await this.store.get<PayPeriod>(P.period(this.uid, payday));
      if (!existing) {
        const period: PayPeriod = { id: payday, start, payday, earnedCents: earned.cents, payoutCents: payout(earned.cents, s.payCapCents), paidAt: null };
        await this.store.set(P.period(this.uid, payday), period);
      }
      s = { ...s, periodStart: payday, nextPayday: nextPaydayAfter(payday, s.payFrequency) };
      await this.store.set(P.settings(this.uid), s);
    }
    return s;
  }

  /** Chore money and goal bonuses for app dates from start (inclusive) to end (exclusive) */
  private async earnedBetween(start: string, end: string) {
    const comps = (await this.completionsFrom(start)).filter((c) => c.date < end);
    const days = (await this.store.query<DayPack>(P.days(this.uid), "date", ">=", start)).filter((d) => d.date < end);
    const bonus = days.reduce((s, d) => s + (d.goalBonusCents || 0), 0);
    return {
      cents: comps.reduce((s, c) => s + c.cents, 0) + bonus,
      chores: comps.filter((c) => c.side === "household" && c.cents > 0).length,
      goalDays: days.filter((d) => d.goalBonusCents > 0).length,
      comps,
    };
  }

  async markPaid(periodId: string): Promise<PayPeriod> {
    const next = await this.store.update<PayPeriod>(P.period(this.uid, periodId), (p) => {
      if (!p) throw new NotFound("That payday doesn't exist.");
      return p.paidAt ? p : { ...p, paidAt: this.now().toISOString() };
    });
    return next!;
  }

  async bank(): Promise<BankView> {
    const s = await this.closeDuePeriods();
    const today = this.today(s);
    const start = s.periodStart ?? (await this.user()).createdAt.slice(0, 10);
    const current = await this.earnedBetween(start, addDays(today, 1));
    const periods = (await this.store.list<PayPeriod>(P.periods(this.uid))).sort((a, b) => b.payday.localeCompare(a.payday));
    const recent = (await this.completionsFrom(addDays(today, -30)))
      .filter((c) => c.cents > 0)
      .sort((a, b) => b.poppedAt.localeCompare(a.poppedAt))
      .slice(0, 20);

    let review: BankView["goalReview"] = null;
    const last = periods[0];
    if (last && last.payday === today && s.goalEnabled && s.goalPoints) {
      review = goalReview(await this.dailyPoints(last.start, last.payday), s.goalPoints);
    }
    return {
      earnedThisPeriodCents: current.cents,
      choresThisPeriod: current.chores,
      goalDaysThisPeriod: current.goalDays,
      periodStart: s.periodStart,
      nextPayday: s.nextPayday,
      lifetimeCents: periods.filter((p) => p.paidAt).reduce((sum, p) => sum + p.payoutCents, 0),
      readyToPay: periods.filter((p) => !p.paidAt),
      recent,
      goalReview: review,
    };
  }

  /** Personal points for each app date from start (inclusive) to end (exclusive) */
  private async dailyPoints(start: string, end: string): Promise<number[]> {
    const comps = (await this.completionsFrom(start)).filter((c) => c.date < end);
    const byDay = new Map<string, number>();
    for (let d = start; d < end; d = addDays(d, 1)) byDay.set(d, 0);
    for (const c of comps) byDay.set(c.date, (byDay.get(c.date) || 0) + c.points);
    return [...byDay.values()];
  }

  // ---------- today

  async todayView(): Promise<TodayView> {
    const s = await this.closeDuePeriods();
    const date = this.today(s);
    const pack = (await this.store.get<DayPack>(P.day(this.uid, date))) || emptyPack(date);
    const todays = await this.completionsOn(date);
    const pointsToday = todays.reduce((sum, c) => sum + c.points, 0);
    const centsToday = todays.reduce((sum, c) => sum + c.cents, 0) + (pack.goalBonusCents || 0);
    const goalPoints = s.goalEnabled ? s.goalPoints : null;

    let goalProposal: number | null = null;
    if (s.goalEnabled && s.goalPoints === null) {
      const since = (await this.user()).createdAt.slice(0, 10);
      if (daysBetween(since, date) >= 14) goalProposal = calibrateGoal(await this.dailyPoints(addDays(date, -14), date));
    }
    const todaysPayday = await this.store.get<PayPeriod>(P.period(this.uid, date));
    const paydayDue = !!todaysPayday && !todaysPayday.paidAt;

    const start = s.periodStart ?? (await this.user()).createdAt.slice(0, 10);
    const earnedThisPeriodCents = (await this.earnedBetween(start, addDays(date, 1))).cents;
    const balance = await this.balance();
    return { date, pack, pointsToday, balance, goalPoints, goalReached: goalPoints !== null && pointsToday >= goalPoints, goalProposal, paydayDue, earnedThisPeriodCents, centsToday };
  }

  private async packItemFor(input: AddInput): Promise<PackItem> {
    if ("taskId" in input) {
      const t = await this.task(input.taskId);
      if (t.archived) throw new Conflict("That task is archived. Restore it in the Library first.");
      return { id: newId(), taskId: t.id, name: t.name, side: t.side, groupId: t.groupId, level: t.level, oneOff: false, completionId: null, round: 1 };
    }
    // One-offs always earn points, so they sit on the personal side
    return { id: newId(), taskId: null, name: input.oneOff.name, side: "personal", groupId: null, level: input.oneOff.level, oneOff: true, completionId: null, round: 1 };
  }

  /** Add tasks or a one-off to today's pack. Works any time of day, with no confirm step. */
  async add(inputs: AddInput[]): Promise<TodayView> {
    const s = await this.settings();
    const date = this.today(s);
    const items = await Promise.all(inputs.map((i) => this.packItemFor(i)));
    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => {
      const pack = cur || emptyPack(date);
      const fresh = items.filter((i) => i.oneOff || !pack.items.some((p) => p.taskId === i.taskId && !p.completionId));
      if (pack.items.length + fresh.length > MAX_POCKETS) throw new Conflict("That's a very full pack. Pop or remove a few first.");
      return { ...pack, items: [...pack.items, ...fresh] };
    });
    return this.todayView();
  }

  // ---------- one-offs scheduled for a later day

  /**
   * Put a one-off into a later day's pack, so it's there when that morning comes.
   * A small list keeps track of what's coming up, for showing and cancelling.
   */
  async scheduleOneOff(name: string, level: Level, date: string): Promise<ScheduledOneOff[]> {
    const today = this.today(await this.settings());
    if (date <= today) throw new BadInput("Pick a day after today, or add it to today's pack.");
    if (daysBetween(today, date) > 366) throw new BadInput("Pick a day within the next year.");
    const item: PackItem = { id: newId(), taskId: null, name, side: "personal", groupId: null, level, oneOff: true, completionId: null, round: 1, scheduled: true };
    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => {
      const pack = cur || emptyPack(date);
      if (pack.items.length + 1 > MAX_POCKETS) throw new Conflict("That day's pack is already full.");
      return { ...pack, items: [...pack.items, item] };
    });
    await this.store.update<{ items: ScheduledOneOff[] }>(P.scheduled(this.uid), (cur) => ({
      items: [...(cur?.items || []), { id: newId(), itemId: item.id, name, level, date }],
    }));
    return this.scheduledOneOffs();
  }

  /** One-offs still to come, soonest first */
  async scheduledOneOffs(): Promise<ScheduledOneOff[]> {
    const today = this.today(await this.settings());
    const all = (await this.store.get<{ items: ScheduledOneOff[] }>(P.scheduled(this.uid)))?.items || [];
    return all.filter((x) => x.date > today).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  }

  /** Cancel a scheduled one-off before its day */
  async cancelScheduled(id: string): Promise<ScheduledOneOff[]> {
    const today = this.today(await this.settings());
    const all = (await this.store.get<{ items: ScheduledOneOff[] }>(P.scheduled(this.uid)))?.items || [];
    const x = all.find((s) => s.id === id);
    if (!x) throw new NotFound("That scheduled one-off isn't there any more.");
    if (x.date > today) {
      await this.store.update<DayPack>(P.day(this.uid, x.date), (cur) => (cur ? { ...cur, items: cur.items.filter((i) => i.id !== x.itemId) } : emptyPack(x.date)));
    }
    // Drop it, and anything whose day has passed
    await this.store.set(P.scheduled(this.uid), { items: all.filter((s) => s.id !== id && s.date > today) });
    return this.scheduledOneOffs();
  }

  /** Take an unpopped pocket off today. Nothing is recorded. */
  async remove(itemId: string): Promise<TodayView> {
    const date = this.today(await this.settings());
    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => {
      const item = cur?.items.find((i) => i.id === itemId);
      if (!cur || !item) throw new NotFound("That pill isn't in today's pack.");
      if (item.completionId) throw new Conflict("Popped pills can't be removed. Use undo instead.");
      return { ...cur, items: cur.items.filter((i) => i.id !== itemId) };
    });
    return this.todayView();
  }

  /** Replace an unpopped pocket with another task or a one-off, in the same spot */
  async swap(itemId: string, input: AddInput): Promise<TodayView> {
    const date = this.today(await this.settings());
    const replacement = await this.packItemFor(input);
    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => {
      const idx = cur?.items.findIndex((i) => i.id === itemId) ?? -1;
      if (!cur || idx < 0) throw new NotFound("That pill isn't in today's pack.");
      if (cur.items[idx].completionId) throw new Conflict("Popped pills can't be swapped.");
      const items = [...cur.items];
      items[idx] = replacement;
      return { ...cur, items };
    });
    return this.todayView();
  }

  async confirm(): Promise<TodayView> {
    const date = this.today(await this.settings());
    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => ({ ...(cur || emptyPack(date)), confirmed: true }));
    return this.todayView();
  }

  /** Pop a pocket. The reward is worked out now and saved with the pop, so later edits never change it. */
  /** Pops a pocket. `at` is when it was really popped, for pops saved on the phone while offline (up to 2 days late). */
  async pop(itemId: string, at?: string): Promise<PopResult> {
    const s = await this.settings();
    let when = this.now();
    if (at !== undefined) {
      const t = new Date(at);
      if (Number.isNaN(t.getTime()) || t.getTime() > when.getTime() + 60_000) throw new Conflict("That pop has a time in the future.");
      if (when.getTime() - t.getTime() > OFFLINE_GRACE_MS) throw new Conflict("That pop is too old to add now.");
      when = t;
    }
    const date = appDate(when, s.timeZone, s.dayStartHour);
    const before = (await this.store.get<DayPack>(P.day(this.uid, date)))?.items.find((i) => i.id === itemId);
    if (!before) throw new NotFound("That pill isn't in today's pack.");
    if (before.completionId) throw new Conflict("Already popped.");
    const task = before.taskId ? await this.store.get<Task>(P.task(this.uid, before.taskId)) : null;
    const { points, cents } = rewardFor(before, s, task?.priceCents ?? null);
    const completionId = newId();

    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => {
      const idx = cur?.items.findIndex((i) => i.id === itemId) ?? -1;
      if (!cur || idx < 0) throw new NotFound("That pill isn't in today's pack.");
      if (cur.items[idx].completionId) throw new Conflict("Already popped.");
      const items = [...cur.items];
      items[idx] = { ...items[idx], completionId };
      // A repeatable task puffs straight back up in the next pocket
      if (task?.repeatable && !task.archived) items.splice(idx + 1, 0, { ...items[idx], id: newId(), completionId: null, round: items[idx].round + 1 });
      return { ...cur, items };
    });

    const completion: Completion = {
      id: completionId, date, poppedAt: when.toISOString(), taskId: before.taskId, name: before.name, side: before.side,
      level: before.level, oneOff: before.oneOff, points, cents, memberId: this.uid, prevLastDone: task?.lastDone ?? null,
    };
    await this.store.set(P.completion(this.uid, completionId), completion);
    await this.bumpMonth(date, points, cents, 1);
    if (task) await this.store.update<Task>(P.task(this.uid, task.id), (t) => (t ? { ...t, lastDone: date } : t));

    const wasReached = await this.goalState(date, s, -points);
    const nowReached = await this.syncGoalBonus(date, s);
    return { today: await this.todayView(), completion, goalJustReached: nowReached && !wasReached };
  }

  /** Un-pop a pocket shortly after popping it */
  async undo(itemId: string): Promise<TodayView> {
    const s = await this.settings();
    const date = this.today(s);
    const pack = await this.store.get<DayPack>(P.day(this.uid, date));
    const item = pack?.items.find((i) => i.id === itemId);
    if (!pack || !item) throw new NotFound("That pill isn't in today's pack.");
    if (!item.completionId) throw new Conflict("That pill isn't popped.");
    const completion = await this.store.get<Completion>(P.completion(this.uid, item.completionId));
    if (completion && this.now().getTime() - Date.parse(completion.poppedAt) > UNDO_GRACE_MS) {
      throw new Conflict("It's too late to undo that pop.");
    }
    // Points already spent in the shop can't be taken back
    if (completion && completion.points > 0 && (await this.lifetimePoints()).total - (await this.spent()) < completion.points) {
      throw new Conflict("You've already spent these points in the shop, so this pop can't be undone.");
    }
    const completionId = item.completionId;

    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => {
      if (!cur) throw new NotFound("That pill isn't in today's pack.");
      const idx = cur.items.findIndex((i) => i.id === itemId);
      if (idx < 0 || cur.items[idx].completionId !== completionId) throw new Conflict("That pill isn't popped.");
      const items = [...cur.items];
      items[idx] = { ...items[idx], completionId: null };
      // Let the repeat that puffed up after it back down, if it hasn't been popped
      const next = items[idx + 1];
      if (next && next.taskId && next.taskId === items[idx].taskId && next.round === items[idx].round + 1 && !next.completionId) items.splice(idx + 1, 1);
      return { ...cur, items };
    });
    await this.store.remove(P.completion(this.uid, completionId));
    if (completion) await this.bumpMonth(completion.date, -completion.points, -completion.cents, -1);
    if (completion?.taskId) {
      await this.store.update<Task>(P.task(this.uid, completion.taskId), (t) =>
        t && t.lastDone === completion.date ? { ...t, lastDone: completion.prevLastDone } : t);
    }
    await this.syncGoalBonus(date, s);
    return this.todayView();
  }

  /** Whether the goal is reached today, with an optional points adjustment */
  private async goalState(date: string, s: Settings, adjust = 0): Promise<boolean> {
    if (!s.goalEnabled || !s.goalPoints) return false;
    const points = (await this.completionsOn(date)).reduce((sum, c) => sum + c.points, 0) + adjust;
    return points >= s.goalPoints;
  }

  /** Give or take back the day's goal bonus so it always matches today's points */
  private async syncGoalBonus(date: string, s: Settings): Promise<boolean> {
    const reached = await this.goalState(date, s);
    const bonus = reached && paysMoney(s) ? s.goalBonusCents : 0;
    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => {
      const pack = cur || emptyPack(date);
      return pack.goalBonusCents === bonus ? pack : { ...pack, goalBonusCents: bonus };
    });
    return reached;
  }

  /** After a task is edited, unpopped pills for it in today's pack update straight away */
  async syncTaskInPack(task: Task): Promise<void> {
    const date = this.today(await this.settings());
    const pack = await this.store.get<DayPack>(P.day(this.uid, date));
    if (!pack?.items.some((i) => i.taskId === task.id && !i.completionId)) return;
    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => cur && {
      ...cur,
      items: task.archived
        ? cur.items.filter((i) => !(i.taskId === task.id && !i.completionId))
        : cur.items.map((i) => (i.taskId === task.id && !i.completionId ? { ...i, name: task.name, level: task.level, side: task.side, groupId: task.groupId } : i)),
    });
  }

  /** Pops, points and money per theme or category over the last 30 days */
  async groupStats(): Promise<Record<string, import("../src/shared/model.ts").GroupStats>> {
    const date = this.today(await this.settings());
    const tasks = new Map((await this.store.list<Task>(P.tasks(this.uid))).map((t) => [t.id, t]));
    const out: Record<string, import("../src/shared/model.ts").GroupStats> = {};
    for (const c of await this.completionsFrom(addDays(date, -29))) {
      const gid = c.taskId ? tasks.get(c.taskId)?.groupId : undefined;
      if (!gid) continue;
      const g = (out[gid] ||= { pops: 0, points: 0, cents: 0 });
      g.pops++; g.points += c.points; g.cents += c.cents;
    }
    return out;
  }

  /** Adds (or with negatives, takes away) one pop from that day's running totals */
  private async bumpMonth(date: string, points: number, cents: number, pops: number) {
    await this.store.update<MonthTotals>(P.month(this.uid, date.slice(0, 7)), (cur) => {
      const m = cur ?? { month: date.slice(0, 7), days: {} };
      const d = m.days[date] ?? { points: 0, cents: 0, pops: 0 };
      const next = { points: d.points + points, cents: d.cents + cents, pops: d.pops + pops };
      const days = { ...m.days };
      if (next.pops <= 0) delete days[date]; else days[date] = next;
      return { ...m, days };
    });
  }

  /** Every day with a pop, from the monthly totals (built once from older pops the first time) */
  private async allDays(): Promise<Map<string, DayTotals>> {
    const meta = await this.store.get<{ monthsBuilt?: boolean }>(P.stats(this.uid));
    if (!meta?.monthsBuilt) {
      const months = new Map<string, MonthTotals>();
      for (const c of await this.completionsFrom("2000-01-01")) {
        const ym = c.date.slice(0, 7);
        const m = months.get(ym) ?? { month: ym, days: {} };
        const d = m.days[c.date] ?? { points: 0, cents: 0, pops: 0 };
        m.days[c.date] = { points: d.points + c.points, cents: d.cents + c.cents, pops: d.pops + 1 };
        months.set(ym, m);
      }
      for (const old of await this.store.list<MonthTotals>(P.months(this.uid))) await this.store.remove(P.month(this.uid, old.month));
      for (const m of months.values()) await this.store.set(P.month(this.uid, m.month), m);
      await this.store.set(P.stats(this.uid), { monthsBuilt: true });
    }
    const out = new Map<string, DayTotals>();
    for (const m of await this.store.list<MonthTotals>(P.months(this.uid))) for (const [d, t] of Object.entries(m.days)) out.set(d, t);
    return out;
  }

  /** One month of daily totals, for the calendar */
  async month(ym: string): Promise<MonthTotals> {
    await this.allDays(); // makes sure older pops have been counted
    return (await this.store.get<MonthTotals>(P.month(this.uid, ym))) ?? { month: ym, days: {} };
  }

  /** Lifetime and recent stats for the Profile screen */
  async profile(): Promise<import("../src/shared/model.ts").ProfileStats> {
    const s = await this.settings();
    const today = this.today(s);
    const user = await this.user();
    const byDay = await this.allDays();
    const from30 = addDays(today, -29);
    const recent = await this.completionsFrom(from30);
    const tasks = new Map((await this.store.list<Task>(P.tasks(this.uid))).map((t) => [t.id, t]));
    const groups = new Map((await this.store.list<import("../src/shared/model.ts").Group>(P.groups(this.uid))).map((g) => [g.id, g]));
    const periods = await this.store.list<PayPeriod>(P.periods(this.uid));

    const week = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      return { date, ...(byDay.get(date) ?? { points: 0, cents: 0, pops: 0 }) };
    });
    const counts = new Map<string, import("../src/shared/model.ts").ProfileStats["top"][number]>();
    for (const c of recent) {
      const key = c.taskId ?? `one-off:${c.name.toLowerCase()}`;
      const task = c.taskId ? tasks.get(c.taskId) : undefined;
      const row = counts.get(key) ?? { name: task?.name ?? c.name, side: c.side, level: c.level, colour: groups.get(task?.groupId ?? "")?.colour ?? null, pops: 0 };
      row.pops++;
      counts.set(key, row);
    }
    return {
      memberSince: user.createdAt.slice(0, 10),
      totalPops: [...byDay.values()].reduce((n, d) => n + d.pops, 0),
      totalPoints: [...byDay.values()].reduce((n, d) => n + d.points, 0),
      activeDays: byDay.size,
      bestDayPoints: Math.max(0, ...[...byDay.values()].map((d) => d.points)),
      lifetimeCents: periods.filter((p) => p.paidAt).reduce((n, p) => n + p.payoutCents, 0),
      week,
      activeDaysLast30: [...byDay.keys()].filter((d) => d >= from30 && d <= today).length,
      top: [...counts.values()].sort((a, b) => b.pops - a.pops || a.name.localeCompare(b.name)).slice(0, 5),
    };
  }

  // ---------- treat shop

  /**
   * Pocket money is retired for the shop. Runs once per person: every pop that earned money is given the points it
   * would earn now (household habits 1.5×), as if it had always been points, and any unpaid payday is closed off.
   * The cents stay on each pop as history.
   */
  async retireMoney(): Promise<Settings> {
    let s = await this.settings();
    if (s.moneyRetired) return s;
    let cents = 0, points = 0, pops = 0;
    for (const c of await this.completionsFrom("2000-01-01")) {
      if (c.cents > 0 && c.points === 0) {
        const p = pointsFor(c);
        await this.store.set(P.completion(this.uid, c.id), { ...c, points: p });
        cents += c.cents; points += p; pops++;
      }
    }
    if (pops) await this.store.set(P.stats(this.uid), { monthsBuilt: false }); // rebuild the running totals with the new points
    const now = this.now().toISOString();
    for (const p of await this.store.list<PayPeriod>(P.periods(this.uid))) {
      if (!p.paidAt) await this.store.set(P.period(this.uid, p.id), { ...p, paidAt: now, converted: true });
    }
    s = { ...s, choreRewards: "points", moneyRetired: true, autoPrices: false, moneyConverted: pops ? { cents, points, pops } : null };
    await this.store.set(P.settings(this.uid), s);
    return s;
  }

  /** Points from every pop, from the monthly running totals */
  private async lifetimePoints(): Promise<{ total: number; byDay: Map<string, DayTotals> }> {
    const byDay = await this.allDays();
    let total = 0;
    for (const d of byDay.values()) total += d.points;
    return { total, byDay };
  }

  /**
   * Your usual day: points over the last 28 days (missed days count, so prices stay realistic).
   * With less than a week of history it's a guess from your tasks: about four typical tasks a day.
   */
  private async usualDay(s: Settings, byDay: Map<string, DayTotals>): Promise<{ day: number; estimate: boolean }> {
    const today = this.today(s);
    const joined = appDate(new Date((await this.user()).createdAt), s.timeZone, s.dayStartHour);
    const span = Math.min(28, daysBetween(joined, today) + 1);
    if (span >= 7) {
      let sum = 0;
      for (let i = 0; i < span; i++) sum += byDay.get(addDays(today, -i))?.points ?? 0;
      if (sum > 0) return { day: Math.max(20, Math.round(sum / span)), estimate: false };
    }
    const tasks = (await this.store.list<Task>(P.tasks(this.uid))).filter((t) => !t.archived);
    const avg = tasks.length ? tasks.reduce((n, t) => n + pointsFor(t), 0) / tasks.length : 15;
    return { day: Math.max(40, Math.round((s.goalPoints ?? avg * 4))), estimate: true };
  }

  /** Prices follow your pace gently: once a week, and only if it moved more than 15%, by at most 20% */
  private async shopDay(s: Settings, byDay: Map<string, DayTotals>): Promise<{ day: number; estimate: boolean }> {
    const today = this.today(s);
    const fresh = await this.usualDay(s, byDay);
    // First time, or still guessing, or real history has just replaced a guess: take the fresh value as it is
    if (!s.shopDay || !s.shopDaySetOn || fresh.estimate || s.shopDayGuess) {
      if (fresh.day !== s.shopDay || s.shopDayGuess !== fresh.estimate) {
        await this.store.update<Settings>(P.settings(this.uid), (cur) => ({ ...DEFAULT_SETTINGS, ...cur, shopDay: fresh.day, shopDaySetOn: today, shopDayGuess: fresh.estimate }));
      }
      return fresh;
    }
    if (daysBetween(s.shopDaySetOn, today) < 7) return { day: s.shopDay, estimate: false };
    const change = (fresh.day - s.shopDay) / s.shopDay;
    const day = Math.abs(change) > 0.15 ? Math.round(s.shopDay * (1 + Math.sign(change) * Math.min(0.2, Math.abs(change)))) : s.shopDay;
    await this.store.update<Settings>(P.settings(this.uid), (cur) => ({ ...DEFAULT_SETTINGS, ...cur, shopDay: day, shopDaySetOn: today, shopDayGuess: false }));
    return { day, estimate: false };
  }

  /** Points spent so far: the wallet's running total, or the tickets added up for anyone who bought before it existed */
  private async spent(): Promise<number> {
    const w = await this.store.get<{ spent: number }>(P.wallet(this.uid));
    if (w) return w.spent;
    return (await this.store.list<TreatTicket>(P.tickets(this.uid))).reduce((n, t) => n + t.cost, 0);
  }

  /** Points to spend: everything earned, less what's been bought */
  private async balance(): Promise<number> {
    const { total } = await this.lifetimePoints();
    return Math.max(0, total - (await this.spent()));
  }

  async shop(): Promise<ShopView> {
    const s = await this.retireMoney();
    const { total, byDay } = await this.lifetimePoints();
    const { day, estimate } = await this.shopDay(s, byDay);
    const treats = (await this.store.list<Treat>(P.treats(this.uid))).filter((t) => !t.archived).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const tickets = await this.store.list<TreatTicket>(P.tickets(this.uid));
    const spent = await this.spent();
    const unused = tickets.filter((t) => !t.usedAt).sort((a, b) => b.boughtAt.localeCompare(a.boughtAt));
    const used = tickets.filter((t) => t.usedAt).sort((a, b) => b.usedAt!.localeCompare(a.usedAt!)).slice(0, 10);
    return {
      day, dayIsEstimate: estimate,
      balance: Math.max(0, total - spent),
      treats: treats.map((t) => ({ ...t, price: treatPrice(day, t.tier, t.nudge) })),
      tickets: [...unused, ...used],
      converted: s.moneyConverted ?? null,
    };
  }

  async stockTreat(input: { name: string; tier: TreatTier; nudge: number; icon: TreatIcon; colour: import("../src/shared/model.ts").ColourKey }): Promise<ShopView> {
    const onShelf = (await this.store.list<Treat>(P.treats(this.uid))).filter((t) => !t.archived && t.tier === input.tier);
    if (onShelf.length >= TREATS_PER_TIER) throw new Conflict(`That shelf is full. Take a treat off it to make space.`);
    const t: Treat = { id: newId(), ...input, createdAt: this.now().toISOString(), bought: 0 };
    await this.store.set(P.treat(this.uid, t.id), t);
    return this.shop();
  }

  async updateTreat(id: string, patch: Partial<Pick<Treat, "name" | "tier" | "nudge" | "icon" | "colour">>): Promise<ShopView> {
    const cur = await this.store.get<Treat>(P.treat(this.uid, id));
    if (!cur || cur.archived) throw new NotFound("That treat isn't on the shelf.");
    if (patch.tier && patch.tier !== cur.tier) {
      const onShelf = (await this.store.list<Treat>(P.treats(this.uid))).filter((t) => !t.archived && t.tier === patch.tier);
      if (onShelf.length >= TREATS_PER_TIER) throw new Conflict(`That shelf is full. Take a treat off it to make space.`);
    }
    await this.store.set(P.treat(this.uid, id), { ...cur, ...patch });
    return this.shop();
  }

  /** Take a treat off the shelf. Tickets already bought stay */
  async removeTreat(id: string): Promise<ShopView> {
    await this.store.update<Treat>(P.treat(this.uid, id), (cur) => {
      if (!cur) throw new NotFound("That treat isn't on the shelf.");
      return { ...cur, archived: true };
    });
    return this.shop();
  }

  /** Pay for a basket. Prices are checked against the shelf now, so a stale basket can't pay an old price */
  async checkout(items: { treatId: string; qty: number }[], expectedTotal: number): Promise<{ shop: ShopView; tickets: TreatTicket[] }> {
    const view = await this.shop();
    const byId = new Map(view.treats.map((t) => [t.id, t]));
    let total = 0;
    for (const it of items) {
      const t = byId.get(it.treatId);
      if (!t) throw new NotFound("One of those treats isn't on the shelf any more.");
      total += t.price * it.qty;
    }
    if (total !== expectedTotal) throw new Conflict("Prices have just changed. Have another look at your basket.");
    if (total > view.balance) throw new Conflict(`That's ${total - view.balance} points more than you have.`);
    // Take the points in one transaction: a second checkout at the same moment sees this one's spending
    const { total: earned } = await this.lifetimePoints();
    const spentBefore = await this.spent();
    await this.store.update<{ spent: number }>(P.wallet(this.uid), (cur) => {
      const spent = cur?.spent ?? spentBefore;
      if (spent + total > earned) throw new Conflict(`That's ${spent + total - earned} points more than you have.`);
      return { spent: spent + total };
    });
    const now = this.now().toISOString();
    const made: TreatTicket[] = [];
    for (const it of items) {
      const t = byId.get(it.treatId)!;
      for (let i = 0; i < it.qty; i++) {
        const ticket: TreatTicket = { id: newId(), treatId: t.id, name: t.name, icon: t.icon, colour: t.colour, tier: t.tier, cost: t.price, boughtAt: now, usedAt: null };
        await this.store.set(P.ticket(this.uid, ticket.id), ticket);
        made.push(ticket);
      }
      await this.store.update<Treat>(P.treat(this.uid, t.id), (cur) => (cur ? { ...cur, bought: (cur.bought ?? 0) + it.qty } : cur!));
    }
    return { shop: await this.shop(), tickets: made };
  }

  /** Enjoyed it: the ticket is used */
  async useTicket(id: string): Promise<ShopView> {
    await this.store.update<TreatTicket>(P.ticket(this.uid, id), (cur) => {
      if (!cur) throw new NotFound("That treat isn't in My treats.");
      return cur.usedAt ? cur : { ...cur, usedAt: this.now().toISOString() };
    });
    return this.shop();
  }

  /** Save how you feel today (picked on the morning screen or in Add) */
  async setEnergy(energy: Energy): Promise<void> {
    const date = this.today(await this.settings());
    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => ({ ...(cur || emptyPack(date)), energy }));
  }

  /** The week to look back on: this one on Sunday, last one on the other days */
  async weekWrap(): Promise<import("../src/shared/model.ts").WeekWrap> {
    const s = await this.settings();
    const today = this.today(s);
    const dow = new Date(today + "T12:00:00Z").getUTCDay(); // 0 = Sunday
    const end = dow === 0 ? today : addDays(today, -dow);
    const start = addDays(end, -6);
    const comps = (await this.completionsFrom(start)).filter((c) => c.date <= end);
    const tasks = new Map((await this.store.list<Task>(P.tasks(this.uid))).map((t) => [t.id, t]));
    const groups = new Map((await this.store.list<import("../src/shared/model.ts").Group>(P.groups(this.uid))).map((g) => [g.id, g]));
    const days = await Promise.all(Array.from({ length: 7 }, async (_, i) => {
      const date = addDays(start, i);
      const mine = comps.filter((c) => c.date === date);
      const pack = await this.store.get<DayPack>(P.day(this.uid, date));
      return {
        date, pops: mine.length, points: mine.reduce((n, c) => n + c.points, 0),
        cents: mine.reduce((n, c) => n + c.cents, 0) + (pack?.goalBonusCents ?? 0), energy: pack?.energy ?? null,
      };
    }));
    const best = [...days].sort((a, b) => b.points - a.points || b.pops - a.pops)[0];
    // Most popped habit, and its most popped task
    const byHabit = new Map<string, { pops: number; tasks: Map<string, number> }>();
    for (const c of comps) {
      const g = c.taskId ? tasks.get(c.taskId)?.groupId : undefined;
      if (!g || !groups.has(g)) continue;
      const h = byHabit.get(g) ?? { pops: 0, tasks: new Map() };
      h.pops++;
      h.tasks.set(c.name, (h.tasks.get(c.name) ?? 0) + 1);
      byHabit.set(g, h);
    }
    const topEntry = [...byHabit.entries()].sort((a, b) => b[1].pops - a[1].pops)[0];
    let topHabit = null;
    if (topEntry) {
      const g = groups.get(topEntry[0])!;
      const [topTask, topTaskPops] = [...topEntry[1].tasks.entries()].sort((a, b) => b[1] - a[1])[0];
      topHabit = { name: g.name, colour: g.colour, pops: topEntry[1].pops, topTask, topTaskPops };
    }
    const seen = new Set<string>();
    const firsts = comps
      .filter((c) => c.taskId && c.prevLastDone === null)
      .sort((a, b) => a.poppedAt.localeCompare(b.poppedAt))
      .filter((c) => !seen.has(c.taskId!) && seen.add(c.taskId!))
      .map((c) => ({ name: c.name, date: c.date }));
    const moods = { low: 0, steady: 0, bright: 0 };
    for (const d of days) if (d.energy) moods[d.energy]++;
    return {
      start, end,
      pops: comps.length,
      points: comps.reduce((n, c) => n + c.points, 0),
      cents: days.reduce((n, d) => n + d.cents, 0),
      days,
      bestDay: best && (best.points || best.pops) ? best.date : null,
      topHabit, firsts, moods,
      lowDaysWithPops: days.filter((d) => d.energy === "low" && d.pops > 0).length,
      activeDays: days.filter((d) => d.pops > 0).length,
      pills: comps.slice(-12).map((c) => ({
        colour: c.oneOff ? "social" : groups.get(tasks.get(c.taskId ?? "")?.groupId ?? "")?.colour ?? "goal", level: c.level,
      })),
    };
  }

  /** Delete everything except the account itself, so the next load starts onboarding again */
  async startOver(): Promise<void> {
    const s = await this.settings();
    const col = async <T,>(path: string, key: (d: T) => string) => {
      for (const d of await this.store.list<T>(path)) await this.store.remove(`${path}/${key(d)}`);
    };
    await col<{ id: string }>(P.completions(this.uid), (d) => d.id);
    await col<DayPack>(P.days(this.uid), (d) => d.date);
    await col<PayPeriod>(P.periods(this.uid), (d) => d.id);
    await col<Task>(P.tasks(this.uid), (d) => d.id);
    await col<{ id: string }>(P.groups(this.uid), (d) => d.id);
    await col<MonthTotals>(P.months(this.uid), (d) => d.month);
    await col<Treat>(P.treats(this.uid), (d) => d.id);
    await col<TreatTicket>(P.tickets(this.uid), (d) => d.id);
    await this.store.remove(P.wallet(this.uid));
    await this.store.remove(P.stats(this.uid));
    await this.store.set(P.settings(this.uid), { ...DEFAULT_SETTINGS, timeZone: s.timeZone });
  }

  /** Delete the account and everything in it, for good (backups age out within 14 days) */
  async deleteAccount(): Promise<void> {
    await this.startOver();
    await this.store.remove(P.settings(this.uid));
    await this.store.remove(P.user(this.uid));
  }

  /** Everything stored for this person, for "Download my data" */
  async exportAll(): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {
      user: await this.store.get(P.user(this.uid)),
      settings: await this.store.get(P.settings(this.uid)),
    };
    for (const [k, path] of [["groups", P.groups], ["tasks", P.tasks], ["days", P.days], ["completions", P.completions], ["payPeriods", P.periods], ["months", P.months], ["treats", P.treats], ["treatTickets", P.tickets]] as const) {
      out[k] = await this.store.list(path(this.uid));
    }
    return out;
  }

  /** A closed pay period, with chore money broken down by category */
  async periodDetail(id: string): Promise<import("../src/shared/model.ts").PeriodDetail> {
    await this.closeDuePeriods();
    const period = await this.store.get<PayPeriod>(P.period(this.uid, id));
    if (!period) throw new NotFound("That payday doesn't exist.");
    const earned = await this.earnedBetween(period.start, period.payday);
    const tasks = new Map((await this.store.list<Task>(P.tasks(this.uid))).map((t) => [t.id, t]));
    const groups = new Map((await this.store.list<import("../src/shared/model.ts").Group>(P.groups(this.uid))).map((g) => [g.id, g]));
    const by = new Map<string, { groupId: string | null; name: string; colour: import("../src/shared/model.ts").ColourKey; cents: number }>();
    for (const c of earned.comps) {
      if (c.cents <= 0) continue;
      const g = c.taskId ? groups.get(tasks.get(c.taskId)?.groupId ?? "") : undefined;
      const key = g?.id ?? "other";
      const row = by.get(key) ?? { groupId: g?.id ?? null, name: g?.name ?? "Other household", colour: g?.colour ?? "organising", cents: 0 };
      row.cents += c.cents;
      by.set(key, row);
    }
    const bonusCents = earned.cents - earned.comps.reduce((s, c) => s + c.cents, 0);
    const lifetimeCents = (await this.store.list<PayPeriod>(P.periods(this.uid))).filter((p) => p.paidAt).reduce((s, p) => s + p.payoutCents, 0);
    return { period, byGroup: [...by.values()].sort((a, b) => b.cents - a.cents), bonusCents, chores: earned.chores, goalDays: earned.goalDays, lifetimeCents };
  }

  // ---------- recommendations

  /** Tasks to suggest, most due first. Ad hoc tasks have no score and come last. */
  async recommendations(): Promise<Recommendation[]> {
    const s = await this.settings();
    const date = this.today(s);
    const pack = (await this.store.get<DayPack>(P.day(this.uid, date))) || emptyPack(date);
    const inPack = new Set(pack.items.filter((i) => !i.completionId).map((i) => i.taskId));
    const archivedGroups = new Set((await this.store.list<import("../src/shared/model.ts").Group>(P.groups(this.uid))).filter((g) => g.archived).map((g) => g.id));
    const tasks = (await this.store.list<Task>(P.tasks(this.uid))).filter(
      (t) => !t.archived && !archivedGroups.has(t.groupId) && (t.side === "personal" ? s.personalOn : s.householdOn),
    );
    const pops = new Map<string, number>();
    for (const c of await this.completionsFrom(addDays(date, -30))) if (c.taskId) pops.set(c.taskId, (pops.get(c.taskId) || 0) + 1);
    return tasks
      .map((task) => {
        const score = dueScore(task, task.lastDone, date);
        const popsLast30Days = pops.get(task.id) || 0;
        return { task, score, due: isDue(score), inPack: inPack.has(task.id), popsLast30Days, rank: recommendRank(task.frequency, score, popsLast30Days) };
      })
      .sort((a, b) => b.rank - a.rank || a.task.name.localeCompare(b.task.name));
  }
}

// ---------- onboarding

export interface OnboardingInput {
  personalOn: boolean;
  householdOn: boolean;
  choreRewards: import("../src/shared/model.ts").ChoreRewards;
  themes: { name: string; colour: import("../src/shared/model.ts").ColourKey; steps: TaskInput[] }[];
  chores: (TaskInput & { category: string; colour: import("../src/shared/model.ts").ColourKey })[];
  money: Partial<Pick<Settings, "payFrequency" | "nextPayday" | "payCapCents" | "earnGoalCents" | "choresPerDay" | "goalBonusCents" | "pricesCents">>;
}
export interface TaskInput {
  name: string;
  level: Level;
  frequency: import("../src/shared/model.ts").Frequency;
  preferredDay: import("../src/shared/model.ts").Weekday | null;
}

/** Save everything from first-time setup in one go: themes and their tasks (personal and household), and how chores are rewarded */
export async function completeOnboarding(store: Store, uid: string, input: OnboardingInput, now: () => Date = () => new Date()): Promise<Settings> {
  const y = new Yoku(store, uid, now);
  const current = await y.settings();
  if (current.onboarded) throw new Conflict("Setup is already done.");
  const stamp = now().toISOString();

  const makeGroup = async (side: "personal" | "household", name: string, colour: import("../src/shared/model.ts").ColourKey) => {
    const id = newId();
    await store.set(P.group(uid, id), { id, side, name, colour, archived: false, createdAt: stamp });
    return id;
  };
  const makeTask = async (side: "personal" | "household", groupId: string, t: TaskInput) => {
    const id = newId();
    const task: Task = {
      id, side, groupId, name: t.name, level: t.level, frequency: t.frequency, preferredDay: t.preferredDay, repeatable: false,
      archived: false, priceCents: null, memberId: uid, lastDone: null, createdAt: stamp, updatedAt: stamp,
    };
    await store.set(P.task(uid, id), task);
  };

  if (input.personalOn) {
    for (const theme of input.themes) {
      const gid = await makeGroup("personal", theme.name, theme.colour);
      for (const step of theme.steps) await makeTask("personal", gid, step);
    }
  }
  if (input.householdOn) {
    const groupIds = new Map<string, string>();
    for (const chore of input.chores) {
      let gid = groupIds.get(chore.category);
      if (!gid) {
        gid = await makeGroup("household", chore.category, chore.colour);
        groupIds.set(chore.category, gid);
      }
      await makeTask("household", gid, chore);
    }
  }
  // Everything earns points for the treat shop; there's no pocket money to set up
  return y.saveSettings({
    autoPrices: false,
    personalOn: input.personalOn,
    householdOn: input.householdOn,
    choreRewards: "points",
    moneyRetired: true,
    onboarded: true,
  });
}
