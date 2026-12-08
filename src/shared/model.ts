// Yoku data model, shared by the server and the app.
// Money is always whole cents and points are whole numbers, so nothing drifts with rounding.

export type Side = "personal" | "household";
/** 0 Easy, 1 Medium, 2 Hard, 3 Extreme */
export type Level = 0 | 1 | 2 | 3;
/** How often a task is meant to happen. "x2"–"x6" are that many times a week; "adhoc" shows as Random */
export type Frequency = "daily" | "x6" | "x5" | "x4" | "x3" | "x2" | "weekly" | "fortnightly" | "monthly" | "adhoc";
export type PayFrequency = "weekly" | "fortnightly" | "monthly";
/** 0 Sunday … 6 Saturday */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const LEVELS = ["Easy", "Medium", "Hard", "Extreme"] as const;
export const FREQUENCIES: Frequency[] = ["daily", "x6", "x5", "x4", "x3", "x2", "weekly", "fortnightly", "monthly", "adhoc"];
export const PAY_FREQUENCIES: PayFrequency[] = ["weekly", "fortnightly", "monthly"];

/** Category colour keys from the design system */
export const COLOURS = [
  "fitness", "creative", "health", "hobby", "learning", "social",
  "garden", "cleaning", "cooking", "laundry", "organising", "pets",
] as const;
export type ColourKey = (typeof COLOURS)[number];

export interface User {
  id: string; // Google account subject id
  name: string;
  email: string;
  createdAt: string; // ISO time
}

/** A theme (personal) or category (household) that tasks are grouped under */
export interface Group {
  id: string;
  side: Side;
  name: string;
  colour: ColourKey;
  archived: boolean;
  createdAt: string;
}

export interface Task {
  id: string;
  side: Side;
  groupId: string;
  name: string;
  level: Level;
  frequency: Frequency;
  preferredDay: Weekday | null;
  repeatable: boolean;
  archived: boolean;
  /** Household only: a price for this chore that overrides the level price */
  priceCents: number | null;
  /** Who in a household does it. Always the owner for now. */
  memberId: string;
  /** App date it was last popped, for the due score */
  lastDone: string | null;
  /** Usuals: days (0 Sunday … 6 Saturday) it's put in your morning pick for you. Empty when it isn't a usual */
  usualDays?: Weekday[];
  /** Stays in the morning pick even when you're feeling low */
  usualTough?: boolean;
  /** Said "not now" to making it a usual: never asked again */
  usualDeclined?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** One pocket in a day's pack */
export interface PackItem {
  id: string;
  taskId: string | null; // null for one-offs
  name: string;
  side: Side;
  groupId: string | null;
  level: Level;
  oneOff: boolean;
  completionId: string | null; // set once popped
  /** For repeatable tasks: which go at it this is today (1, 2, 3…) */
  round: number;
  /** A one-off that was scheduled ahead for this day */
  scheduled?: boolean;
  /** Put in the morning pick for you, as one of your usuals */
  usual?: boolean;
}

/** A one-off waiting for its day. On that day it's already in the pack */
export interface ScheduledOneOff { id: string; itemId: string; name: string; level: Level; date: string }

/** The pack for one app day (days start at the reset hour, 3am by default) */
export interface DayPack {
  date: string; // YYYY-MM-DD in the user's time zone, shifted by the reset hour
  items: PackItem[];
  confirmed: boolean;
  goalBonusCents: number; // bonus earned that day, 0 if the goal wasn't reached
  /** How you said you felt that day, if you picked */
  energy?: Energy;
  /** Your usuals have been put in this morning's pick */
  usualsSeeded?: boolean;
  /** Usuals you took out of today's pick, so they don't come back when your energy changes */
  usualsDropped?: string[];
}

export type Energy = "low" | "steady" | "bright";

/** Sunday's look back at the week (Monday to Sunday) */
export interface WeekWrap {
  start: string; // Monday
  end: string; // Sunday
  pops: number;
  points: number;
  cents: number;
  days: { date: string; points: number; cents: number; pops: number; energy: Energy | null }[];
  /** The day with the most points (or pops), null if nothing was popped */
  bestDay: string | null;
  topHabit: { name: string; colour: ColourKey; pops: number; topTask: string; topTaskPops: number } | null;
  /** Tasks popped for the very first time this week */
  firsts: { name: string; date: string }[];
  moods: Record<Energy, number>;
  /** Low days where something still got popped */
  lowDaysWithPops: number;
  activeDays: number;
  /** Up to 12 of the week's pills, for the picture */
  pills: { colour: ColourKey | "goal"; level: Level }[];
}

/** A pop. The reward is saved at pop time, so later edits never change history. */
export interface Completion {
  id: string;
  date: string;
  poppedAt: string; // ISO time
  taskId: string | null;
  name: string;
  side: Side;
  level: Level;
  oneOff: boolean;
  points: number;
  cents: number;
  memberId: string;
  /** The task's lastDone before this pop, so undo can put it back */
  prevLastDone: string | null;
}

export interface PayPeriod {
  id: string; // the payday date, YYYY-MM-DD
  start: string; // first day of the period
  payday: string;
  earnedCents: number; // chores plus goal bonuses, before the cap
  payoutCents: number; // the lower of earned and the cap, worked out on payday
  paidAt: string | null; // when "I've paid myself" was ticked
  /** Closed off when pocket money was turned into points, instead of being paid */
  converted?: boolean;
}

export type ChoreRewards = "money" | "points";

export interface Settings {
  onboarded: boolean;
  personalOn: boolean;
  householdOn: boolean;
  /** What chores earn: pocket money paid on payday, or points like personal habits */
  choreRewards: ChoreRewards;
  timeZone: string;
  dayStartHour: number; // 3 = the day resets at 3am
  payFrequency: PayFrequency;
  nextPayday: string | null; // YYYY-MM-DD
  /** First day of the current pay period; set by the server */
  periodStart: string | null;
  payCapCents: number;
  /** What you'd like to earn from household habits each pay period; prices are worked out from it. null until set */
  earnGoalCents: number | null;
  /** Re-balance prices toward the goal whenever household tasks change. Turned off by setting a price by hand */
  autoPrices: boolean;
  /** How many household tasks you do on a typical day. Prices assume this many, not every task you keep as an option */
  choresPerDay: number;
  goalEnabled: boolean;
  /** Share of points (%) you want from personal habits, 10–90 in tens; null for the standard (household 1.5×) */
  split?: number | null;
  /** What a pop is multiplied by on each side, worked out from your mix when the split is set, then fixed */
  personalX?: number | null;
  householdX?: number | null;
  /** When the split's values were last worked out, and whether from a guess (your task list) rather than real pops */
  splitSetOn?: string | null;
  splitEstimate?: boolean;
  /** Last day the monthly re-check looked */
  splitCheckedOn?: string | null;
  /** The weights the shop's usual day was last worked out at */
  shopDayWeights?: string;
  goalPoints: number | null; // null until calibrated after 14 days
  goalBonusCents: number;
  /** Price of a chore at each level, in cents */
  pricesCents: [number, number, number, number];
  sound: boolean;
  haptics: boolean;
  reducedMotion: boolean;
  /** The shop's "usual day" in points, which treat prices are built from; moves gently once a week */
  shopDay?: number | null;
  shopDaySetOn?: string | null;
  /** The stored usual day was a guess (no history yet), so real history replaces it straight away */
  shopDayGuess?: boolean;
  /** Pocket money was switched off for the shop, and every pop that earned money was turned into points */
  moneyRetired?: boolean;
  /** What that change-over converted, for a one-off note in the shop */
  moneyConverted?: { cents: number; points: number; pops: number } | null;
}

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  personalOn: true,
  householdOn: true,
  choreRewards: "points",
  timeZone: "Pacific/Auckland",
  dayStartHour: 3,
  payFrequency: "fortnightly",
  nextPayday: null,
  periodStart: null,
  payCapCents: 10000,
  earnGoalCents: null,
  autoPrices: true,
  choresPerDay: 3,
  goalEnabled: true,
  goalPoints: null,
  goalBonusCents: 100,
  pricesCents: [150, 300, 450, 750],
  sound: true,
  haptics: true,
  reducedMotion: false,
};

export interface Me {
  user: User;
  settings: Settings;
}

/** Everything the Today screen needs in one response */
export interface TodayView {
  date: string;
  pack: DayPack;
  pointsToday: number;
  /** Points to spend in the shop right now: everything earned, less what's been bought */
  balance: number;
  /** Goal in force today, or null when it's off or not set yet */
  goalPoints: number | null;
  goalReached: boolean;
  /** Offered once, after 14 days, when the goal is on but not set yet */
  goalProposal: number | null;
  /** Picked 5 days running and not a usual yet: ask if it should be one */
  usualSuggestion?: { taskId: string; name: string } | null;
  /** Time to check your points split: after the first week from a guess, then monthly if your habits moved it */
  splitCheck?: SplitCheck | null;
}

/** A re-check of the points split: what you asked for, what you've been earning, and the values that would fix it */
export interface SplitCheck {
  reason: "first-week" | "monthly";
  split: number;
  /** Personal share (%) actually earned since the values were set */
  actual: number;
  personalX: number;
  householdX: number;
}

/** The points split as Settings shows it */
export interface SplitView {
  /** The split you set, or the one you're earning now if none is set */
  split: number;
  set: boolean;
  personalX: number;
  householdX: number;
  /** Where the values came from: your pops, or a guess from your tasks */
  estimate: boolean;
  /** Your usual mix (each side's points before multipliers), so the pie can preview values as it moves */
  mix: { personal: number; household: number };
}

export interface PopResult {
  today: TodayView;
  completion: Completion;
  /** True when this pop crossed the daily goal */
  goalJustReached: boolean;
}

export interface Recommendation {
  task: Task;
  score: number | null; // null for ad hoc
  due: boolean;
  inPack: boolean;
  /** Pops in the last 30 days, so often-used tasks rise */
  popsLast30Days: number;
  /** Sort key: higher first */
  rank: number;
}

/** Last 30 days for one theme or category */
export interface GroupStats { pops: number; points: number; cents: number }

/** One day's totals */
export interface DayTotals { points: number; cents: number; pops: number }

/** Running totals for one month, kept up to date as you pop, so stats never re-read every pop */
export interface MonthTotals { month: string; days: Record<string, DayTotals> }

/** Everything the Profile screen shows */
export interface ProfileStats {
  memberSince: string; // YYYY-MM-DD
  totalPops: number;
  totalPoints: number;
  activeDays: number; // days with at least one pop
  bestDayPoints: number;
  /** The last 7 days, oldest first */
  week: { date: string; points: number; cents: number; pops: number }[];
  /** Days with a pop in the last 30 */
  activeDaysLast30: number;
  /** Most popped in the last 30 days */
  top: { name: string; side: Side; level: Level; colour: ColourKey | null; pops: number }[];
}

/* ---------------- Treat shop ---------------- */

export type TreatTier = "little" | "treat" | "big";
export const TREAT_TIERS: { key: TreatTier; title: string; days: number; about: string }[] = [
  { key: "little", title: "Little treats", days: 2, about: "about 2 days" },
  { key: "treat", title: "Treats", days: 7, about: "about a week" },
  { key: "big", title: "Big treats", days: 21, about: "about 3 weeks" },
];
export const TREATS_PER_TIER = 4;
export const TREAT_ICONS = ["coffee", "bath", "moon", "takeaway", "book", "tree", "palette", "film", "bag", "gift", "music", "game", "sweet", "shirt", "plant"] as const;
export type TreatIcon = (typeof TREAT_ICONS)[number];

/** Something on your shelf. Its price is worked out from your usual day, its size and a small nudge */
export interface Treat {
  id: string;
  name: string;
  tier: TreatTier;
  /** -0.25 to 0.25: "a bit less" to "a bit more" */
  nudge: number;
  icon: TreatIcon;
  colour: ColourKey;
  createdAt: string;
  archived?: boolean;
  bought: number;
}

/** A treat you've bought, waiting to be enjoyed */
export interface TreatTicket {
  id: string;
  treatId: string;
  name: string;
  icon: TreatIcon;
  colour: ColourKey;
  tier: TreatTier;
  cost: number;
  boughtAt: string;
  usedAt: string | null;
}

export interface ShopView {
  /** Your usual day, in points */
  day: number;
  /** True while there isn't a week of history yet, so the usual day is a guess from your tasks */
  dayIsEstimate: boolean;
  balance: number;
  treats: (Treat & { price: number })[];
  /** Unused tickets first, then the last few enjoyed */
  tickets: TreatTicket[];
  /** Pocket money turned into points when the shop arrived, if there was any */
  converted: { cents: number; points: number; pops: number } | null;
}
