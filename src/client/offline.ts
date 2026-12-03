import type { Group, Me, TodayView } from "../shared/model.ts";
import { api, ApiError } from "./api.ts";

// Pops made with no signal are kept on the phone and sent once it's back online,
// with the time they really happened. The last Today screen and account are kept too,
// so the Home Screen app can still open (and be popped) without a connection.

export type QueuedPop = { itemId: string; at: string; date: string; name: string };

const key = (uid: string, what: string) => `yoku.${what}.${uid}`;
const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

/** A failed request that never reached the server (no signal), as opposed to the server saying no */
export const isOffline = (e: unknown) => !(e instanceof ApiError);

export const queued = (uid: string) => read<QueuedPop[]>(key(uid, "queue")) ?? [];
export function queuePop(uid: string, p: QueuedPop) { write(key(uid, "queue"), [...queued(uid).filter((q) => q.itemId !== p.itemId), p]); }
export function unqueue(uid: string, itemId: string) { const q = queued(uid).filter((x) => x.itemId !== itemId); write(key(uid, "queue"), q.length ? q : null); }

let flushing: Promise<{ sent: number; dropped: string[] }> | null = null;
/** Sends waiting pops in order. Stops at the first one that can't reach the server; drops ones the server refuses. */
export function flush(uid: string) {
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0;
    const dropped: string[] = [];
    for (const p of queued(uid)) {
      try {
        await api.pop(p.itemId, p.at);
        sent++;
      } catch (e) {
        if (isOffline(e)) break;
        // Already popped (e.g. from another device) isn't a loss; anything else couldn't be added
        if (!(e instanceof ApiError && e.status === 409 && /already/i.test(e.message))) dropped.push(p.name);
      }
      unqueue(uid, p.itemId);
    }
    return { sent, dropped };
  })().finally(() => { flushing = null; });
  return flushing;
}

export const saveToday = (uid: string, today: TodayView, groups: Group[]) => write(key(uid, "today"), { today, groups });
export const savedToday = (uid: string) => read<{ today: TodayView; groups: Group[] }>(key(uid, "today"));
export const saveMe = (me: Me) => write("yoku.me", me);
export const savedMe = () => read<Me>("yoku.me");
export const forgetMe = () => write("yoku.me", null);

/** The saved Today screen with any waiting pops shown as popped */
export function withQueued(uid: string, t: TodayView): TodayView {
  const q = new Set(queued(uid).map((p) => p.itemId));
  if (!q.size) return t;
  return { ...t, pack: { ...t.pack, items: t.pack.items.map((i) => (q.has(i.id) && !i.completionId ? { ...i, completionId: "offline" } : i)) } };
}
