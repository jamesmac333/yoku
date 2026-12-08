import crypto from "crypto";
import {
  DEFAULT_SETTINGS, type Completion, type DayPack, type Level, type PackItem, type PayPeriod,
  type PopResult, type Recommendation, type ScheduledOneOff, type Settings, type Task, type TodayView, type User,
} from "../src/shared/model.ts";
import { addDays, appDate, weekdayOf, calibrateGoal, daysBetween, dueScore, isDue, pointsFor, POINTS, recommendRank, rewardFor, shareOf, tidySplit, TIMES_PER_WEEK, treatPrice, weightsForSplit } from "../src/shared/rules.ts";
import type { Store } from "./store.ts";
import { BadInput } from "./validate.ts";
import type { DayTotals, Energy, MonthTotals, ShopView, SplitCheck, SplitView, Treat, TreatIcon, TreatTicket, TreatTier } from "../src/shared/model.ts";
import { TREAT_TIERS, TREATS_PER_TIER } from "../src/shared/model.ts";

// Yoku's behaviour on the server: the day's pack, pops, undo, points and the treat shop.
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
    const s = await this.settings();
    const date = this.today(s);
    let pack = (await this.store.get<DayPack>(P.day(this.uid, date))) || emptyPack(date);
    // First look at a new day: your usuals are already in the morning pick, ready to keep or tap out
    if (!pack.confirmed && !pack.usualsSeeded) pack = await this.seedUsuals(date, pack.energy);
    const todays = await this.completionsOn(date);
    const pointsToday = todays.reduce((sum, c) => sum + c.points, 0);
    const goalPoints = s.goalEnabled ? s.goalPoints : null;

    let goalProposal: number | null = null;
    if (s.goalEnabled && s.goalPoints === null) {
      const since = (await this.user()).createdAt.slice(0, 10);
      if (daysBetween(since, date) >= 14) goalProposal = calibrateGoal(await this.dailyPoints(addDays(date, -14), date));
    }
    const balance = await this.balance();
    const splitCheck = s.personalOn && s.householdOn ? await this.splitCheck(s) : null;
    const usualSuggestion = pack.confirmed ? null : await this.usualSuggestion(date);
    return { date, pack, pointsToday, balance, goalPoints, goalReached: goalPoints !== null && pointsToday >= goalPoints, goalProposal, splitCheck, usualSuggestion };
  }

  // ---------- usuals: tasks put in your morning pick for you on chosen days

  /** Today's usuals: due on this weekday, not archived; on a low day only the ones marked for tough days */
  private async usualsFor(date: string, energy: Energy | undefined): Promise<Task[]> {
    const day = weekdayOf(date);
    const tasks = (await this.store.list<Task>(P.tasks(this.uid))).filter((t) => !t.archived && t.usualDays?.includes(day));
    return energy === "low" ? tasks.filter((t) => t.usualTough) : tasks;
  }

  /** Put today's usuals in the morning pick, once a day */
  private async seedUsuals(date: string, energy: Energy | undefined): Promise<DayPack> {
    const usuals = await this.usualsFor(date, energy);
    const saved = await this.store.update<DayPack>(P.day(this.uid, date), (cur) => {
      const pack = cur || emptyPack(date);
      if (pack.confirmed || pack.usualsSeeded) return pack;
      const items = usuals
        .filter((t) => !pack.items.some((i) => i.taskId === t.id))
        .slice(0, Math.max(0, MAX_POCKETS - pack.items.length))
        .map((t): PackItem => ({ id: newId(), taskId: t.id, name: t.name, side: t.side, groupId: t.groupId, level: t.level, oneOff: false, completionId: null, round: 1, usual: true }));
      return { ...pack, items: [...pack.items, ...items], usualsSeeded: true };
    });
    return saved || emptyPack(date);
  }

  /** A task in your pack each of the last 5 days that isn't a usual yet (and you haven't said no to): worth asking */
  private async usualSuggestion(date: string): Promise<{ taskId: string; name: string } | null> {
    const days = await Promise.all([1, 2, 3, 4, 5].map((n) => this.store.get<DayPack>(P.day(this.uid, addDays(date, -n)))));
    if (days.some((d) => !d)) return null;
    const ids = days.map((d) => new Set(d!.items.map((i) => i.taskId).filter(Boolean)));
    const every = [...ids[0]].filter((id) => ids.every((set) => set.has(id))) as string[];
    if (!every.length) return null;
    const tasks = await this.store.list<Task>(P.tasks(this.uid));
    const t = tasks.find((x) => every.includes(x.id) && !x.archived && !x.usualDays?.length && !x.usualDeclined);
    return t ? { taskId: t.id, name: t.name } : null;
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
      // A usual you take out stays out today, even if your energy changes
      const usualsDropped = item.usual && item.taskId ? [...(cur.usualsDropped || []), item.taskId] : cur.usualsDropped;
      return { ...cur, items: cur.items.filter((i) => i.id !== itemId), ...(usualsDropped ? { usualsDropped } : {}) };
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

  /** Whether today's daily goal is reached */
  private async syncGoalBonus(date: string, s: Settings): Promise<boolean> {
    return this.goalState(date, s);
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
   * Your usual day: points over the last 28 days (missed days count, so prices stay realistic),
   * each pop counted at what it would earn with today's split, so changing the split keeps prices fair straight away.
   * With less than a week of history it's a guess from your tasks: about four typical tasks a day.
   */
  private async usualDay(s: Settings, byDay: Map<string, DayTotals>): Promise<{ day: number; estimate: boolean }> {
    const today = this.today(s);
    const joined = appDate(new Date((await this.user()).createdAt), s.timeZone, s.dayStartHour);
    const span = Math.min(28, daysBetween(joined, today) + 1);
    if (span >= 7) {
      void byDay;
      const from = addDays(today, -(span - 1));
      const sum = (await this.completionsFrom(from)).filter((c) => c.date <= today).reduce((n, c) => n + pointsFor(c, s), 0);
      if (sum > 0) return { day: Math.max(20, Math.round(sum / span)), estimate: false };
    }
    const tasks = (await this.store.list<Task>(P.tasks(this.uid))).filter((t) => !t.archived);
    const avg = tasks.length ? tasks.reduce((n, t) => n + pointsFor(t, s), 0) / tasks.length : 15;
    return { day: Math.max(40, Math.round((s.goalPoints ?? avg * 4))), estimate: true };
  }

  /** Prices follow your pace gently: once a week, and only if it moved more than 15%, by at most 20% */
  private async shopDay(s: Settings, byDay: Map<string, DayTotals>): Promise<{ day: number; estimate: boolean }> {
    const today = this.today(s);
    const fresh = await this.usualDay(s, byDay);
    // First time, or still guessing, or real history has just replaced a guess: take the fresh value as it is
    // A new split resets prices straight away, rather than easing towards them week by week
    const weights = `${s.personalX ?? ""}|${s.householdX ?? ""}`;
    const newFocus = (s.shopDayWeights ?? "|") !== weights;
    if (!s.shopDay || !s.shopDaySetOn || fresh.estimate || s.shopDayGuess || newFocus) {
      if (fresh.day !== s.shopDay || s.shopDayGuess !== fresh.estimate || newFocus) {
        await this.store.update<Settings>(P.settings(this.uid), (cur) => ({ ...DEFAULT_SETTINGS, ...cur, shopDay: fresh.day, shopDaySetOn: today, shopDayGuess: fresh.estimate, shopDayWeights: weights }));
      }
      return fresh;
    }
    if (daysBetween(s.shopDaySetOn, today) < 7) return { day: s.shopDay, estimate: false };
    const change = (fresh.day - s.shopDay) / s.shopDay;
    const day = Math.abs(change) > 0.15 ? Math.round(s.shopDay * (1 + Math.sign(change) * Math.min(0.2, Math.abs(change)))) : s.shopDay;
    await this.store.update<Settings>(P.settings(this.uid), (cur) => ({ ...DEFAULT_SETTINGS, ...cur, shopDay: day, shopDaySetOn: today, shopDayGuess: false, shopDayWeights: weights }));
    return { day, estimate: false };
  }

  // ---------- the points split

  /** Each side's points before any multiplier, from pops since a date (one-offs left out: they earn plain points) */
  private async popMix(from: string): Promise<{ personal: number; household: number }> {
    const mix = { personal: 0, household: 0 };
    for (const c of await this.completionsFrom(from)) if (!c.oneOff) mix[c.side] += POINTS[c.level];
    return mix;
  }

  /** The same, guessed from your task list: each task's points times how often it comes round */
  private async taskMix(): Promise<{ personal: number; household: number }> {
    const mix = { personal: 0, household: 0 };
    for (const t of await this.store.list<Task>(P.tasks(this.uid))) if (!t.archived) mix[t.side] += POINTS[t.level] * TIMES_PER_WEEK[t.frequency];
    return mix;
  }

  /** Your usual mix: the last 4 weeks of pops once there's a week of them on both sides, otherwise a guess from your tasks */
  private async usualMix(s: Settings): Promise<{ mix: { personal: number; household: number }; estimate: boolean }> {
    const today = this.today(s);
    const joined = appDate(new Date((await this.user()).createdAt), s.timeZone, s.dayStartHour);
    if (daysBetween(joined, today) >= 7) {
      const mix = await this.popMix(addDays(today, -27));
      if (mix.personal > 0 && mix.household > 0) return { mix, estimate: false };
    }
    return { mix: await this.taskMix(), estimate: true };
  }

  /** The split as Settings shows it: the one you set, or what you're earning now at the standard */
  async splitView(): Promise<SplitView> {
    const s = await this.settings();
    const { mix, estimate } = await this.usualMix(s);
    if (s.split) return { split: s.split, set: true, personalX: s.personalX ?? 1, householdX: s.householdX ?? 1.5, estimate: !!s.splitEstimate, mix };
    return { split: tidySplit(shareOf(mix, null)), set: false, personalX: 1, householdX: 1.5, estimate, mix };
  }

  /** Set the split: work out each side's multiplier from your usual mix, then keep them until the split changes */
  async setSplit(split: number): Promise<SplitView> {
    const s = await this.settings();
    if (!s.personalOn || !s.householdOn) throw new Conflict("A split needs personal and household habits switched on.");
    const { mix, estimate } = await this.usualMix(s);
    const w = weightsForSplit(split, mix);
    if (!w) throw new Conflict("Add a task to both personal and household habits first.");
    const today = this.today(s);
    await this.saveSettings({ split, ...w, splitSetOn: today, splitEstimate: estimate, splitCheckedOn: today });
    return this.splitView();
  }

  /**
   * Is it time to check the split? After the first week when the values were a guess,
   * then monthly, but only if what you've been earning has moved 10% or more from what you asked for.
   */
  private async splitCheck(s: Settings): Promise<SplitCheck | null> {
    if (!s.split || !s.splitSetOn) return null;
    const today = this.today(s);
    const changes = (w: { personalX: number; householdX: number }) =>
      Math.abs(w.personalX - (s.personalX ?? 1)) >= 0.1 || Math.abs(w.householdX - (s.householdX ?? 1.5)) >= 0.1;
    const age = daysBetween(s.splitSetOn, today);
    if (s.splitEstimate) {
      if (age < 7) return null;
      const since = await this.popMix(s.splitSetOn);
      const w = weightsForSplit(s.split, since);
      if (!w) return null; // nothing on one side yet: wait
      if (!changes(w)) { await this.store.update<Settings>(P.settings(this.uid), (cur) => ({ ...DEFAULT_SETTINGS, ...cur, splitEstimate: false, splitSetOn: today, splitCheckedOn: today })); return null; }
      return { reason: "first-week", split: s.split, actual: shareOf(since, s), ...w };
    }
    if (age < 28 || daysBetween(s.splitCheckedOn ?? s.splitSetOn, today) < 7) return null;
    const recent = await this.popMix(addDays(today, -27));
    const actual = shareOf(recent, s);
    const w = weightsForSplit(s.split, recent);
    // Ask only if you're 10% or more off and new values would actually change something (the floor can hold them)
    if (!w || Math.abs(actual - s.split) < 10 || !changes(w)) {
      await this.store.update<Settings>(P.settings(this.uid), (cur) => ({ ...DEFAULT_SETTINGS, ...cur, splitCheckedOn: today }));
      return null;
    }
    return { reason: "monthly", split: s.split, actual, ...w };
  }

  /** Answer a re-check: take the new values, or keep yours and ask again in a month */
  async answerSplitCheck(accept: boolean): Promise<Settings> {
    const s = await this.settings();
    if (!s.split) throw new Conflict("There's no split to check.");
    const today = this.today(s);
    if (accept) {
      const check = await this.splitCheck(s);
      if (check) return this.saveSettings({ personalX: check.personalX, householdX: check.householdX, splitSetOn: today, splitEstimate: false, splitCheckedOn: today });
    }
    return this.saveSettings({ splitSetOn: today, splitEstimate: false, splitCheckedOn: today });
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

  /**
   * Save how you feel today (picked on the morning screen or in Add). Before the day is confirmed it also
   * changes which usuals are in the pick: a low day keeps only the tough-day ones; steady or bright brings the rest back
   * (apart from any you took out yourself).
   */
  async setEnergy(energy: Energy): Promise<TodayView> {
    const date = this.today(await this.settings());
    const all = await this.usualsFor(date, undefined);
    await this.store.update<DayPack>(P.day(this.uid, date), (cur) => {
      const pack = { ...(cur || emptyPack(date)), energy };
      if (pack.confirmed || !pack.usualsSeeded) return pack;
      if (energy === "low") {
        const tough = new Set(all.filter((t) => t.usualTough).map((t) => t.id));
        return { ...pack, items: pack.items.filter((i) => !i.usual || i.completionId || (i.taskId && tough.has(i.taskId))) };
      }
      const back = all
        .filter((t) => !pack.items.some((i) => i.taskId === t.id) && !pack.usualsDropped?.includes(t.id))
        .slice(0, Math.max(0, MAX_POCKETS - pack.items.length))
        .map((t): PackItem => ({ id: newId(), taskId: t.id, name: t.name, side: t.side, groupId: t.groupId, level: t.level, oneOff: false, completionId: null, round: 1, usual: true }));
      return { ...pack, items: [...pack.items, ...back] };
    });
    return this.todayView();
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
  /** Personal share of points (%), when both kinds of habit are on */
  split: number | null;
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
  const saved = await y.saveSettings({
    autoPrices: false,
    personalOn: input.personalOn,
    householdOn: input.householdOn,
    choreRewards: "points",
    moneyRetired: true,
    onboarded: true,
  });
  // Their split, worked out from their new task list for now; checked again after the first week
  if (input.personalOn && input.householdOn && input.split) {
    try { await y.setSplit(input.split); return y.settings(); } catch { /* no tasks on one side: keep the standard */ }
  }
  return saved;
}
