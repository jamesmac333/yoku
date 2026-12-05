import type { ScheduledOneOff, BankView, ColourKey, Frequency, Group, GroupStats, Level, Me, PayPeriod, PeriodDetail, PopResult, MonthTotals, ProfileStats, Recommendation, Settings, Side, Task, TodayView, User, Weekday, Energy, WeekWrap, ShopView, Treat, TreatTicket } from "../shared/model.ts";

export type AddItem = { taskId: string } | { oneOff: { name: string; level: Level } };
export interface NewTask { side: Side; groupId: string; name: string; level: Level; frequency: Frequency; preferredDay: Weekday | null; repeatable?: boolean }

export interface StepInput { name: string; level: Level; frequency: Frequency; preferredDay: Weekday | null }
export interface OnboardingPayload {
  personalOn: boolean;
  householdOn: boolean;
  choreRewards: "money" | "points";
  themes: { name: string; colour: ColourKey; steps: StepInput[] }[];
  chores: (StepInput & { category: string; colour: ColourKey })[];
  money: Partial<Pick<Settings, "payFrequency" | "nextPayday" | "payCapCents" | "earnGoalCents" | "choresPerDay" | "goalBonusCents" | "pricesCents">>;
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

/**
 * What each screen showed last, kept in memory, so switching tabs shows it straight away
 * while a fresh copy loads in the background. Cleared on sign out, start over and delete.
 */
const last = new Map<string, unknown>();
export const peek = <T,>(path: string): T | undefined => last.get(path) as T | undefined;
export const remember = (path: string, value: unknown) => { if (value !== null && value !== undefined) last.set(path, value); };
const forget = <T,>(p: Promise<T>) => p.finally(() => last.clear());

/**
 * Every Today view and shop view carries the points to spend. When either comes back, bring the other
 * screen's saved copy up to date, so switching tabs never shows an old figure, even for a moment.
 */
function syncBalance(data: unknown) {
  if (!data || typeof data !== "object") return;
  const d = data as { balance?: unknown; pack?: unknown; treats?: unknown; today?: { balance?: unknown } };
  const fromToday = d.today && typeof d.today.balance === "number" ? d.today.balance : typeof d.balance === "number" && d.pack ? d.balance : null;
  const fromShop = typeof d.balance === "number" && d.treats ? d.balance : null;
  if (fromToday !== null) { const shop = last.get("/shop") as { balance: number } | undefined; if (shop) last.set("/shop", { ...shop, balance: fromToday }); }
  if (fromShop !== null) { const today = last.get("/today") as { balance: number } | undefined; if (today) last.set("/today", { ...today, balance: fromShop }); }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: { "x-yoku": "1", ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || "Something went wrong.", res.status, data.code);
  if (method === "GET") last.set(path, data);
  syncBalance(data);
  return data as T;
}

/** Household task changes can re-balance prices on the server; let the app know to refresh */
function tasksChanged<T>(p: Promise<T>): Promise<T> {
  return p.then((r) => { window.dispatchEvent(new Event("yoku:tasks-changed")); return r; });
}

export const api = {
  config: () => call<{ googleClientId: string; devLogin: boolean }>("GET", "/config"),
  me: () => call<Me>("GET", "/me"),
  signInWithGoogle: (credential: string) => call<{ ok: true }>("POST", "/auth/google", { credential }),
  signInDev: () => call<{ ok: true }>("POST", "/auth/dev", {}),
  signOut: () => forget(call<{ ok: true }>("POST", "/auth/signout", {})),
  updateSettings: (patch: Partial<Settings>) => call<Settings>("PUT", "/settings", patch),
  groups: () => call<Group[]>("GET", "/groups"),
  tasks: () => call<Task[]>("GET", "/tasks"),
  createTask: (t: NewTask) => tasksChanged(call<Task>("POST", "/tasks", t)),
  updateTask: (id: string, patch: Partial<Task>) => tasksChanged(call<Task>("PUT", `/tasks/${id}`, patch)),
  today: () => call<TodayView>("GET", "/today"),
  addToToday: (items: AddItem[]) => call<TodayView>("POST", "/today/items", { items }),
  removeFromToday: (itemId: string) => call<TodayView>("DELETE", `/today/items/${itemId}`),
  scheduled: () => call<ScheduledOneOff[]>("GET", "/scheduled"),
  setEnergy: (energy: Energy) => call<void>("PUT", "/today/energy", { energy }),
  weekWrap: () => call<WeekWrap>("GET", "/stats/week"),
  shop: () => call<ShopView>("GET", "/shop"),
  stockTreat: (t: Pick<Treat, "name" | "tier" | "nudge" | "icon" | "colour">) => call<ShopView>("POST", "/shop/treats", t),
  updateTreat: (id: string, patch: Partial<Pick<Treat, "name" | "tier" | "nudge" | "icon" | "colour">>) => call<ShopView>("PUT", `/shop/treats/${id}`, patch),
  removeTreat: (id: string) => call<ShopView>("DELETE", `/shop/treats/${id}`),
  checkout: (items: { treatId: string; qty: number }[], total: number) => call<{ shop: ShopView; tickets: TreatTicket[] }>("POST", "/shop/checkout", { items, total }),
  useTicket: (id: string) => call<ShopView>("POST", `/shop/tickets/${id}/use`),
  scheduleOneOff: (name: string, level: Level, date: string) => call<ScheduledOneOff[]>("POST", "/scheduled", { name, level, date }),
  cancelScheduled: (id: string) => call<ScheduledOneOff[]>("DELETE", `/scheduled/${id}`),
  swap: (itemId: string, item: AddItem) => call<TodayView>("POST", `/today/items/${itemId}/swap`, item),
  pop: (itemId: string, at?: string) => call<PopResult>("POST", `/today/items/${itemId}/pop`, at ? { at } : {}),
  undo: (itemId: string) => call<TodayView>("POST", `/today/items/${itemId}/undo`, {}),
  confirmDay: () => call<TodayView>("POST", "/today/confirm", {}),
  recommendations: () => call<Recommendation[]>("GET", "/recommendations"),
  bank: () => call<BankView>("GET", "/bank"),
  groupStats: () => call<Record<string, GroupStats>>("GET", "/stats/groups"),
  period: (payday: string) => call<PeriodDetail>("GET", `/periods/${payday}`),
  createGroup: (g: { side: Side; name: string; colour: ColourKey }) => call<Group>("POST", "/groups", g),
  updateGroup: (id: string, patch: Partial<Group>) => tasksChanged(call<Group>("PUT", `/groups/${id}`, patch)),
  month: (ym: string) => call<MonthTotals>("GET", `/stats/month/${ym}`),
  profile: () => call<ProfileStats>("GET", "/stats/profile"),
  updateMe: (name: string) => call<User>("PUT", "/me", { name }),
  deleteAccount: () => forget(call<{ ok: true }>("POST", "/account/delete", { confirm: "delete my account" })),
  startOver: () => forget(call<{ ok: true }>("POST", "/account/start-over", { confirm: "start over" })),
  markPaid: (payday: string) => call<PayPeriod>("POST", `/periods/${payday}/paid`, {}),
  completeOnboarding: (p: OnboardingPayload) => call<Settings>("POST", "/onboarding", p),
};
