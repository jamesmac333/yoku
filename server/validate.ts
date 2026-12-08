import { COLOURS, FREQUENCIES, PAY_FREQUENCIES, TREAT_ICONS, type Settings, type TreatIcon, type TreatTier, type Weekday } from "../src/shared/model.ts";

// Input checks for everything the app can send. Anything unexpected is rejected, not stored.

export class BadInput extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const isDate = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isCents = (v: unknown, max = 1_000_000) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;

export function text(v: unknown, field: string, max = 80): string {
  if (typeof v !== "string") throw new BadInput(`${field} is missing.`);
  const s = v.trim().replace(/\s+/g, " ");
  if (!s) throw new BadInput(`${field} can't be empty.`);
  if (s.length > max) throw new BadInput(`${field} is too long.`);
  return s;
}

export const level = (v: unknown): 0 | 1 | 2 | 3 => {
  if (v === 0 || v === 1 || v === 2 || v === 3) return v;
  throw new BadInput("Difficulty must be Easy, Medium, Hard or Extreme.");
};
export const frequency = (v: unknown) => {
  if (FREQUENCIES.includes(v as never)) return v as (typeof FREQUENCIES)[number];
  throw new BadInput("How often isn't one of the options.");
};
export const side = (v: unknown) => {
  if (v === "personal" || v === "household") return v;
  throw new BadInput("Side must be personal or household.");
};
export const weekday = (v: unknown) => {
  if (v === null || v === undefined) return null;
  if (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 6) return v as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  throw new BadInput("Preferred day isn't valid.");
};
export const tier = (v: unknown): TreatTier => {
  if (v === "little" || v === "treat" || v === "big") return v;
  throw new BadInput("Pick Little, Treat or Big.");
};
export const nudge = (v: unknown): number => {
  if (typeof v === "number" && Number.isFinite(v) && v >= -0.25 && v <= 0.25) return Math.round(v * 100) / 100;
  throw new BadInput("The price can only move a quarter either way.");
};
export const treatIcon = (v: unknown): TreatIcon => {
  if (TREAT_ICONS.includes(v as never)) return v as TreatIcon;
  throw new BadInput("Pick a label from the list.");
};
export function basket(v: unknown): { treatId: string; qty: number }[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > 12) throw new BadInput("Your basket is empty.");
  return v.map((it) => {
    if (!isObj(it) || typeof it.treatId !== "string" || !/^[A-Za-z0-9_-]{6,40}$/.test(it.treatId)) throw new BadInput("That treat isn't valid.");
    if (!Number.isInteger(it.qty) || (it.qty as number) < 1 || (it.qty as number) > 20) throw new BadInput("You can have 1 to 20 of a treat.");
    return { treatId: it.treatId, qty: it.qty as number };
  });
}
export const colour = (v: unknown) => {
  if (COLOURS.includes(v as never)) return v as (typeof COLOURS)[number];
  throw new BadInput("Colour isn't valid.");
};

/** A points split: the personal share, 10% to 90% in steps of 10 */
export function splitValue(v: unknown): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 10 || v > 90 || v % 10 !== 0) throw new BadInput("Pick a split between 10% and 90%, in steps of 10.");
  return v;
}

/** Only known settings, each checked; unknown keys are refused */
export function settingsPatch(body: unknown): Partial<Settings> {
  if (!isObj(body)) throw new BadInput("Expected an object.");
  const out: Partial<Settings> = {};
  for (const [k, v] of Object.entries(body)) {
    switch (k) {
      case "onboarded": case "personalOn": case "householdOn": case "goalEnabled":
      case "sound": case "haptics": case "reducedMotion":
        if (typeof v !== "boolean") throw new BadInput(`${k} must be true or false.`);
        out[k] = v;
        break;
      case "choreRewards":
        if (v !== "points") throw new BadInput("Pocket money has been replaced by the treat shop. Household habits earn points.");
        out.choreRewards = v;
        break;
      case "timeZone":
        if (typeof v !== "string") throw new BadInput("Time zone isn't valid.");
        try { new Intl.DateTimeFormat("en", { timeZone: v }); } catch { throw new BadInput("Time zone isn't valid."); }
        out.timeZone = v;
        break;
      case "dayStartHour":
        if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 6) throw new BadInput("The day can reset between midnight and 6am.");
        out.dayStartHour = v as number;
        break;
      case "payFrequency":
        if (!PAY_FREQUENCIES.includes(v as never)) throw new BadInput("Pay frequency isn't valid.");
        out.payFrequency = v as Settings["payFrequency"];
        break;
      case "nextPayday":
        if (v !== null && !isDate(v)) throw new BadInput("Next payday isn't a valid date.");
        out.nextPayday = v as string | null;
        break;
      case "payCapCents":
        if (!isCents(v)) throw new BadInput("Pay cap isn't valid.");
        out.payCapCents = v as number;
        break;
      case "choresPerDay":
        if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 20) throw new BadInput("Pick between 1 and 20 tasks a day.");
        out.choresPerDay = v;
        break;
      case "autoPrices":
        if (typeof v !== "boolean") throw new BadInput("Auto prices must be on or off.");
        out.autoPrices = v;
        break;
      case "earnGoalCents":
        if (v !== null && !isCents(v)) throw new BadInput("Earnings goal isn't valid.");
        out.earnGoalCents = v as number | null;
        break;
      case "goalPoints":
        if (v !== null && (!Number.isInteger(v) || (v as number) < 5 || (v as number) > 2000)) throw new BadInput("Daily goal isn't valid.");
        out.goalPoints = v as number | null;
        break;
      case "goalBonusCents":
        if (!isCents(v, 10_000)) throw new BadInput("Goal bonus isn't valid.");
        out.goalBonusCents = v as number;
        break;
      case "pricesCents":
        if (!Array.isArray(v) || v.length !== 4 || !v.every((c) => isCents(c, 100_000))) throw new BadInput("Prices aren't valid.");
        out.pricesCents = v as Settings["pricesCents"];
        break;
      default:
        throw new BadInput(`Unknown setting: ${k}`);
    }
  }
  return out;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Usual days: whole days of the week, 0–6, no repeats, sorted */
export function usualDays(v: unknown): Weekday[] {
  if (!Array.isArray(v) || v.length > 7 || !v.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) || new Set(v).size !== v.length) throw new BadInput("Usual days aren't valid.");
  return [...v].sort() as Weekday[];
}

function taskInput(v: unknown) {
  if (!isObject(v)) throw new BadInput("A task is missing.");
  return { name: text(v.name, "Task"), level: level(v.level), frequency: frequency(v.frequency), preferredDay: weekday(v.preferredDay) };
}

/** First-time setup: personal themes and their tasks, chores, and how chores are rewarded */
export function onboarding(body: unknown) {
  if (!isObject(body)) throw new BadInput("Expected an object.");
  const personalOn = body.personalOn === true;
  const householdOn = body.householdOn === true;
  if (!personalOn && !householdOn) throw new BadInput("Pick personal habits, household habits, or both.");
  const themes = Array.isArray(body.themes) ? body.themes : [];
  const chores = Array.isArray(body.chores) ? body.chores : [];
  if (themes.length > 20) throw new BadInput("That's a lot of habits. Start with up to 20.");
  if (chores.length > 150) throw new BadInput("That's a lot of household tasks. Start with up to 150.");
  const money = settingsPatch(isObject(body.money) ? body.money : {});
  for (const k of Object.keys(money)) {
    if (!["payFrequency", "nextPayday", "payCapCents", "earnGoalCents", "choresPerDay", "goalBonusCents", "pricesCents"].includes(k)) throw new BadInput(`Unexpected setting: ${k}`);
  }
  // Pocket money is retired: household habits always earn points to spend in the treat shop
  const choreRewards = "points" as const;
  const split = body.split === undefined || body.split === null ? null : splitValue(body.split);
  return {
    personalOn,
    householdOn,
    choreRewards,
    themes: themes.map((t) => {
      if (!isObject(t)) throw new BadInput("A habit is missing.");
      const steps = Array.isArray(t.steps) ? t.steps : [];
      if (steps.length > 40) throw new BadInput("Too many tasks in one habit.");
      return { name: text(t.name, "Habit", 40), colour: colour(t.colour), steps: steps.map(taskInput) };
    }),
    chores: chores.map((c) => {
      if (!isObject(c)) throw new BadInput("A household task is missing.");
      return { ...taskInput(c), category: text(c.category, "Category", 40), colour: colour(c.colour) };
    }),
    money,
    split,
  };
}
