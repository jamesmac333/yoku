import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ColourKey, Group, Me, PackItem, Recommendation, SplitCheck, Task, TodayView, PopResult } from "../../shared/model.ts";
import { LEVELS } from "../../shared/model.ts";
import { pointsFor, rewardFor } from "../../shared/rules.ts";
import { COLOUR, Pill } from "../components/Pill.tsx";
import { api, peek, remember, type AddItem } from "../api.ts";
import { Sheet } from "../components/Sheet.tsx";
import { CloseIcon, DashedAdd, EditIcon, PrimaryButton, SwapIcon, TextButton, PlusIcon, MinusIcon } from "../components/ui.tsx";
import { popFeel, prefersCalm } from "./feel.ts";
import { FlipPack } from "./AllPopped.tsx";
import { Pack } from "./Pack.tsx";
import { HomeScreenHint } from "../components/HomeScreenHint.tsx";
import { flush, isOffline, queued, queuePop, saveToday, savedToday, unqueue, withQueued } from "../offline.ts";
import { HabitBrowser, TopOptions } from "./Options.tsx";
import { EnergyPicker, suggestFor, useEnergy } from "./Energy.tsx";
import { WrapCard } from "./WeekWrap.tsx";
import { UsualsSheet } from "../components/UsualsSheet.tsx";
import { usualsText } from "../components/UsualsField.tsx";
import { dayLabel, EditTaskSheet, PickerSheet } from "./Sheets.tsx";

type SheetState =
  | null
  | { kind: "add"; tab?: "suggestions" | "new" | "oneoff" }
  | { kind: "hold"; item: PackItem }
  | { kind: "usuals" }
  | { kind: "swap"; item: PackItem }
  | { kind: "edit"; task: Task };

const UNDO_MS = 5000;

function dateParts(date: string) {
  const d = new Date(date + "T12:00:00Z");
  return {
    weekday: d.toLocaleDateString("en-NZ", { weekday: "long", timeZone: "UTC" }),
    day: d.toLocaleDateString("en-NZ", { day: "numeric", month: "long", timeZone: "UTC" }),
  };
}

function Ring({ pct, size = 44 }: { pct: number; size?: number }) {
  const r = size / 2 - 4, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ flex: "none" }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ECEAF1" strokeWidth="6" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#BFA9EE" strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${(c * Math.min(1, pct)).toFixed(1)} ${c.toFixed(1)}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dasharray .6s ease" }} />
    </svg>
  );
}

export function Today({ me, nav, onProfile, onShop, onSettingsChanged }: {
  me: Me; nav: React.ReactNode; onProfile: () => void; onShop: () => void; onSettingsChanged: () => void;
}) {
  const settings = me.settings;
  // Open with what was on screen last time; fresh copies load straight after
  const [today, setToday] = useState<TodayView | null>(() => peek<TodayView>("/today") ?? null);
  const [groups, setGroups] = useState<Group[]>(() => peek<Group[]>("/groups") ?? []);
  const [tasks, setTasks] = useState<Task[]>(() => peek<Task[]>("/tasks") ?? []);
  const [recs, setRecs] = useState<Recommendation[]>(() => peek<Recommendation[]>("/recommendations") ?? []);
  useEffect(() => { remember("/today", today); }, [today]);
  useEffect(() => { remember("/groups", groups); }, [groups]);
  useEffect(() => { remember("/tasks", tasks); }, [tasks]);
  useEffect(() => { remember("/recommendations", recs); }, [recs]);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [replays, setReplays] = useState(0);
  const [justPopped, setJustPopped] = useState<{ id: string; text: string } | null>(null);
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);
  const [toast, setToast] = useState<{ title: string; sub?: string } | null>(null);
  const [error, setError] = useState("");
  const undoTimer = useRef<number | null>(null);
  const calm = prefersCalm(settings.reducedMotion);
  // The all-popped flip: idle (face up), animate (play the turn once), shown (labelled back, no motion)
  const [flip, setFlip] = useState<"idle" | "animate" | "shown">("idle");
  const flipPending = useRef(false);
  const celebratedKey = `yoku.celebrated.${me.user.id}`;
  const celebrated = (date: string) => { try { return localStorage.getItem(celebratedKey) === date; } catch { return false; } };
  const markCelebrated = (date: string) => { try { localStorage.setItem(celebratedKey, date); } catch { /* storage unavailable */ } };

  const uid = me.user.id;
  const [offline, setOffline] = useState(false);
  const [waiting, setWaiting] = useState(() => queued(uid).length);
  const refreshRecs = useCallback(() => api.recommendations().then(setRecs).catch(() => {}), []);
  const load = useCallback(async () => {
    try {
      // Send any pops saved while there was no signal first
      if (queued(uid).length) {
        const r = await flush(uid);
        setWaiting(queued(uid).length);
        if (r.sent || r.dropped.length) showToast(r.dropped.length
          ? { title: "Back online", sub: `Couldn't add ${r.dropped.join(", ")}. It was too long ago.` }
          : { title: "Back online", sub: `${r.sent} pop${r.sent === 1 ? "" : "s"} from while you were offline added.` });
      }
      const [t, g, ts] = await Promise.all([api.today(), api.groups(), api.tasks()]);
      setToday(withQueued(uid, t)); setGroups(g); setTasks(ts); setOffline(false); setError("");
      saveToday(uid, t, g);
      refreshRecs();
    } catch (e) {
      const saved = isOffline(e) ? savedToday(uid) : null;
      if (saved) {
        // No signal: show the pack as it was last time, with any waiting pops popped
        setToday((cur) => cur ?? withQueued(uid, saved.today));
        setGroups((cur) => (cur.length ? cur : saved.groups));
        setOffline(true);
      } else setError((e as Error).message);
    }
  }, [refreshRecs, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back online: send what's waiting and refresh
  useEffect(() => {
    const onOnline = () => load();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [load]);

  useEffect(() => { load(); }, [load]);
  // A new day starts at 3am: refresh when the app comes back into view
  useEffect(() => {
    // (and when the window gets focus, so a purchase made on another device shows up here)
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); };
  }, [load]);

  const isAllPopped = !!today && today.pack.items.length > 0 && today.pack.items.every((i) => i.completionId);
  useEffect(() => {
    if (!today) return;
    if (!isAllPopped) { setFlip("idle"); return; }
    if (flipPending.current || flip !== "idle") return;
    // Opening the app on a finished day: show the label, and play the turn if it hasn't been seen today
    setFlip(calm || celebrated(today.date) ? "shown" : "animate");
    markCelebrated(today.date);
  }, [today, isAllPopped]); // eslint-disable-line react-hooks/exhaustive-deps

  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const colourOf = useCallback((item: PackItem): ColourKey => (item.oneOff ? "social" : groupById.get(item.groupId ?? "")?.colour ?? "organising"), [groupById]);

  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setError("");
    try { return await fn(); } catch (e) { setError((e as Error).message); load(); return undefined; }
  };

  const showToast = (t: { title: string; sub?: string }) => { setToast(t); window.setTimeout(() => setToast(null), 3500); };
  const [freshName, markFresh] = useFresh();
  const oneOffDone = ({ name, date }: { name: string; date: string | null }) => {
    if (date) showToast({ title: `“${name}” is scheduled`, sub: `It'll be waiting in your pack on ${dayLabel(date)}.` });
    else markFresh(name);
  };

  async function pop(item: PackItem) {
    if (!today) return;
    const tapped = performance.now();
    popFeel(settings);
    // If this is the last pill, hold the flip until the pop has landed (the effect below would otherwise start it now)
    const last = today.pack.items.every((i) => i.id === item.id || i.completionId);
    if (last) flipPending.current = true;
    // Show the pop straight away, then settle on what the server says
    setToday({ ...today, pack: { ...today.pack, items: today.pack.items.map((i) => (i.id === item.id ? { ...i, completionId: "…" } : i)) } });
    let res: PopResult;
    try {
      res = await api.pop(item.id);
      setOffline(false);
    } catch (e) {
      if (!isOffline(e)) { flipPending.current = false; setError((e as Error).message); load(); return; }
      // No signal: keep the pop on the phone and send it later with the time it happened
      queuePop(uid, { itemId: item.id, at: new Date(Date.now() - (performance.now() - tapped)).toISOString(), date: today.date, name: item.name });
      setWaiting(queued(uid).length);
      setOffline(true);
      setToday((t) => t && { ...t, pack: { ...t.pack, items: t.pack.items.map((i) => (i.id === item.id ? { ...i, completionId: "offline" } : i)) } });
      setUndo({ id: item.id, name: item.name });
      if (undoTimer.current) window.clearTimeout(undoTimer.current);
      undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
      if (last) {
        markCelebrated(today.date);
        window.setTimeout(() => { flipPending.current = false; setFlip((f) => (f === "idle" ? (calm ? "shown" : "animate") : f)); }, Math.max(350, 900 - (performance.now() - tapped)));
      } else flipPending.current = false;
      showToast({ title: "No signal, saved on your phone", sub: "It'll be added when you're back online." });
      return;
    }
    setToday(res.today);
    saveToday(uid, res.today, groups);
    const c = res.completion;
    setJustPopped({ id: item.id, text: `+${c.points} pts · ${LEVELS[c.level]}` });
    window.setTimeout(() => setJustPopped((j) => (j?.id === item.id ? null : j)), 1800);
    setUndo({ id: item.id, name: item.name });
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
    if (res.today.pack.items.length > 0 && res.today.pack.items.every((i) => i.completionId)) {
      // Last pill: let the pop land, then turn the pack over
      flipPending.current = true;
      markCelebrated(res.today.date);
      // Turn over about 0.9s after the tap: long enough to see the pill crush and the reward,
      // and at least a beat after the reward appears if the server was slow
      const wait = Math.max(350, 900 - (performance.now() - tapped));
      window.setTimeout(() => { flipPending.current = false; setFlip((f) => (f === "idle" ? (calm ? "shown" : "animate") : f)); }, wait);
    } else {
      flipPending.current = false;
    }
    if (res.goalJustReached) {
      showToast({ title: "Daily goal reached" });
    }
    refreshRecs();
  }

  async function undoPop() {
    if (!undo) return;
    const id = undo.id;
    setUndo(null);
    // A pop still waiting to be sent just comes off the phone
    if (queued(uid).some((q) => q.itemId === id)) {
      unqueue(uid, id);
      setWaiting(queued(uid).length);
      setToday((t) => t && { ...t, pack: { ...t.pack, items: t.pack.items.map((i) => (i.id === id ? { ...i, completionId: null } : i)) } });
      return;
    }
    const t = await run(() => api.undo(id));
    if (t) { setToday(t); setJustPopped(null); refreshRecs(); }
  }

  const add = async (item: AddItem) => {
    const t = await api.addToToday([item]);
    setToday(t);
    refreshRecs();
  };

  const onFlipDone = useCallback(() => setFlip("shown"), []);

  if (error && !today) {
    return (
      <main className="mx-auto flex min-h-full max-w-[420px] flex-col items-center justify-center gap-4 px-5 text-center">
        <p className="m-0 font-bold">{error}</p><PrimaryButton onClick={load}>Try again</PrimaryButton>
      </main>
    );
  }
  if (!today) return <div aria-busy="true" className="min-h-full" />;

  if (!today.pack.confirmed) {
    return (
      <MorningFill today={today} recs={recs} groups={groups} me={me} colourOf={colourOf}
        onAdd={add} onTaskCreated={(t) => setTasks([...tasks, t])}
        onToday={(t) => { setToday(t); refreshRecs(); }}
        tasks={tasks} onTaskChanged={(t) => setTasks((all) => all.map((x) => (x.id === t.id ? t : x)))}
        onUsual={async (taskId, yes) => {
          const t = await run(() => api.updateTask(taskId, yes ? { usualDays: [0, 1, 2, 3, 4, 5, 6] } : { usualDeclined: true }));
          if (!t) return;
          setTasks(tasks.map((x) => (x.id === t.id ? t : x)));
          setToday((d) => d && { ...d, usualSuggestion: null });
        }}
        onRemove={async (item) => { const t = await run(() => api.removeFromToday(item.id)); if (t) { setToday(t); refreshRecs(); } }}
        onConfirm={async () => { const t = await run(() => api.confirmDay()); if (t) setToday(t); }} />
    );
  }

  const { weekday, day } = dateParts(today.date);
  const items = today.pack.items;
  const left = items.filter((i) => !i.completionId).length;
  const allPopped = items.length > 0 && left === 0;
  const holdTask = sheet?.kind === "hold" && sheet.item.taskId ? tasks.find((t) => t.id === sheet.item.taskId) : undefined;

  return (
    <main className={`mx-auto flex min-h-full max-w-[560px] flex-col gap-4 px-5 pb-32 pt-8 lg:max-w-[1040px] lg:px-10 lg:pb-12 lg:pt-10 ${calm ? "calm-motion" : ""}`}>
      <header className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="m-0 text-[36px] font-extrabold leading-none tracking-[-0.02em]">{weekday}</h1>
          <span className="text-sm font-medium text-quiet">{day}</span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="rounded-full bg-chip px-3.5 py-2 text-sm font-extrabold" aria-live="polite">
            {items.length === 0 ? "Empty" : allPopped ? "All popped" : `${left} to go`}
          </span>
          <button type="button" aria-label="Your profile" onClick={onProfile}
            className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-laundry-deep bg-laundry text-[17px] font-extrabold text-ink lg:hidden">
            {me.user.name.slice(0, 1).toUpperCase()}
          </button>
        </div>
      </header>
      <WrapCard date={today.date} settings={settings} />
      {(offline || waiting > 0) && (
        <div role="status" className="flex items-center gap-2.5 rounded-2xl bg-card px-4 py-2.5 text-[13px] font-bold">
          <span aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${offline ? "bg-[#A19DB0]" : "bg-ink"}`} />
          <span className="flex-1">{offline ? "No signal." : "Back online."} {waiting > 0 ? `${waiting} pop${waiting === 1 ? "" : "s"} waiting to be added.` : "Pops are saved on your phone until it's back."}</span>
          {offline && <button type="button" onClick={load} className="border-0 bg-transparent p-0 text-[13px] font-extrabold text-ink underline">Retry</button>}
        </div>
      )}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8">
      <aside className="flex flex-col gap-4 lg:sticky lg:top-10 lg:col-start-2 lg:row-start-1">
      <div className="grid grid-cols-1 gap-2.5">
        <PointsCard pointsToday={today.pointsToday} goal={today.goalPoints}
          toSpend={typeof today.balance === "number" ? today.balance : null} onShop={onShop} />
      </div>
      {today.splitCheck && (
        <SplitCheckCard check={today.splitCheck} onAnswer={async (accept) => {
          try { await api.answerSplitCheck(accept); onSettingsChanged(); load(); } catch (e) { setError((e as Error).message); }
        }} />
      )}
      <HomeScreenHint />
      </aside>

      <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1">
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-3.5 rounded-[26px] border-2 border-dashed border-[#D9D6E2] px-6 py-10 text-center">
          <span className="text-lg font-extrabold">Your pack is empty</span>
          <span className="text-[13px] font-medium leading-relaxed text-quiet">Add a few things whenever you're ready. There's no rush.</span>
          <div className="w-full pt-1.5"><PrimaryButton onClick={() => setSheet({ kind: "add" })}>Fill my pack</PrimaryButton></div>
        </div>
      ) : (
        <FlipPack flipped={allPopped && flip !== "idle"} animate={flip === "animate"} colourOf={colourOf}
          onAnimated={onFlipDone}
          summary={{ name: me.user.name, date: today.date, items, points: today.pointsToday, goalReached: today.goalReached }}
          pack={{ items, colourOf, justPopped, highlight: sheet && "item" in sheet ? sheet.item.id : null, fresh: freshId(items, freshName),
            onPop: pop, onHold: (item) => setSheet({ kind: "hold", item }), onAdd: () => setSheet({ kind: "add" }) }} />
      )}

      {allPopped && (
        // Hidden (but holding its space) until the pack has turned over, then it rises in as the pack lands
        <div key={replays} className={`flex flex-col items-center gap-2 pt-3 ${flip === "idle" ? "invisible" : flip === "animate" ? "after-flip" : ""}`}>
          <p className="m-0 text-center text-base font-extrabold">All popped. Lovely day.</p>
          <div className="flex gap-4">
            {flip === "shown" && !calm && <TextButton quiet onClick={() => { setReplays((n) => n + 1); setFlip("animate"); }}>Replay</TextButton>}
            <TextButton quiet onClick={() => setSheet({ kind: "add" })}>Add something else</TextButton>
          </div>
        </div>
      )}
      {items.length > 0 && !allPopped && <p className="m-0 text-center text-xs font-semibold text-quiet">Tap a pill to pop it. Hold one to edit, swap or remove it.</p>}
      {error && <p role="alert" className="m-0 text-center text-sm font-bold text-[#B4235A]">{error}</p>}
      </div>
      </div>

      {/* Undo and toasts */}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 mx-auto lg:bottom-8 lg:left-60 flex max-w-[520px] flex-col gap-2 px-5" aria-live="polite">
        {toast && (
          <div className="fade-in flex items-center gap-3 rounded-[18px] border-[1.5px] border-goal-deep bg-goal px-4 py-3.5 shadow-[0_10px_24px_rgba(30,27,46,0.15)]">
            <Ring pct={1} size={36} /><div className="flex flex-col"><span className="text-sm font-extrabold">{toast.title}</span>{toast.sub && <span className="text-xs font-bold text-quiet">{toast.sub}</span>}</div>
          </div>
        )}
        {undo && (
          <div className="fade-in pointer-events-auto flex items-center justify-between rounded-[18px] bg-ink px-4 py-3.5 text-white shadow-[0_10px_24px_rgba(30,27,46,0.25)]">
            <span className="text-sm font-bold">{undo.name} popped</span>
            <button type="button" onClick={undoPop} className="border-0 bg-transparent p-1 text-sm font-extrabold text-creative">Undo</button>
          </div>
        )}
      </div>

      {sheet?.kind === "hold" && (() => {
        const item = sheet.item, c = colourOf(item), [light, deep] = COLOUR[c];
        const habit = item.oneOff ? "One-off" : groupById.get(item.groupId ?? "")?.name;
        return (
          <Sheet title={item.name} onClose={() => setSheet(null)}>
            <div className="flex items-center gap-3.5 rounded-[22px] p-4" style={{ background: light }}>
              <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-white/70"><Pill level={item.level} colour={c} width={40} /></span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-ink/60">{habit}</span>
                <span className="text-lg font-extrabold leading-tight">{item.name}</span>
                <span className="text-xs font-bold text-ink/60">{LEVELS[item.level]}</span>
              </span>
              <button type="button" aria-label="Close" onClick={() => setSheet(null)} className="flex h-9 w-9 flex-none items-center justify-center self-start rounded-full border-0 bg-white/70 text-ink"><CloseIcon /></button>
            </div>
            {[
              ...(holdTask ? [{ icon: <EditIcon size={16} />, t: "Edit", d: "Name, difficulty, how often", act: () => setSheet({ kind: "edit", task: holdTask }) }] : []),
              ...(holdTask ? [holdTask.usualDays?.length
                ? { icon: <span className="text-[15px]">★</span>, t: "Change your usual", d: `In your morning pick ${usualsText(holdTask.usualDays)}`, act: () => setSheet({ kind: "usuals" }) }
                : { icon: <span className="text-[15px]">☆</span>, t: "Make it a usual", d: "Already in your morning pick every day", act: async () => {
                    setSheet(null);
                    const t = await run(() => api.updateTask(holdTask.id, { usualDays: [0, 1, 2, 3, 4, 5, 6] }));
                    if (t) { setTasks(tasks.map((x) => (x.id === t.id ? t : x))); showToast({ title: `${t.name} is a usual`, sub: "Change the days in Library → Your usuals" }); }
                  } }] : []),
              { icon: <SwapIcon size={16} />, t: "Swap", d: "Pick something else for this spot", act: () => setSheet({ kind: "swap", item }) },
              { icon: <MinusIcon size={16} />, t: "Remove from today", d: "Nothing is recorded. It stays in your Library.", danger: true, act: async () => { setSheet(null); const t = await run(() => api.removeFromToday(item.id)); if (t) { setToday(t); refreshRecs(); } } },
            ].map((o) => (
              <button key={o.t} type="button" onClick={o.act} className="flex items-center gap-3.5 rounded-[18px] border-0 bg-card p-3.5 text-left">
                <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full"
                  style={"danger" in o ? { background: "#FDE4E4", color: "#C4363B" } : { background: light, color: "#1E1B2E", boxShadow: `inset 0 0 0 1.5px ${deep}` }}>{o.icon}</span>
                <span className="flex flex-col gap-0.5"><span className="text-[15px] font-extrabold" style={"danger" in o ? { color: "#C4363B" } : undefined}>{o.t}</span><span className="text-xs font-semibold text-quiet">{o.d}</span></span>
              </button>
            ))}
          </Sheet>
        );
      })()}
      {sheet?.kind === "add" && (
        <PickerSheet title="Add to today" recs={recs} groups={groups} settings={settings} today={today.date} multiple startTab={sheet.tab}
          onPick={add} onClose={() => setSheet(null)} onTaskCreated={(t) => setTasks([...tasks, t])} onAddedOne={oneOffDone} />
      )}
      {sheet?.kind === "swap" && (
        <PickerSheet title={`Swap ${sheet.item.name}`} subtitle="Same habit first, then everything else." recs={recs.filter((r) => r.task.id !== sheet.item.taskId)}
          groups={groups} settings={settings} today={today.date} multiple={false} preferGroup={sheet.item.groupId}
          onPick={async (item) => { const t = await api.swap(sheet.item.id, item); setToday(t); refreshRecs(); }}
          onClose={() => setSheet(null)} onTaskCreated={(t) => setTasks([...tasks, t])} />
      )}
      {sheet?.kind === "usuals" && (
        <UsualsSheet tasks={tasks} groups={groups} onClose={() => setSheet(null)} onChanged={(t) => setTasks((all) => all.map((x) => (x.id === t.id ? t : x)))} />
      )}
      {sheet?.kind === "edit" && (
        <EditTaskSheet task={sheet.task} groups={groups} onClose={() => setSheet(null)}
          onSaved={(t) => { setTasks(tasks.map((x) => (x.id === t.id ? t : x))); load(); }} />
      )}
      {nav}
      {today.goalProposal !== null && settings.goalEnabled && <GoalCard proposal={today.goalProposal} onDone={() => { onSettingsChanged(); load(); }} />}
    </main>
  );
}

/** Day 15: the daily goal, from your own typical day. Optional. */
function GoalCard({ proposal, onDone }: { proposal: number; onDone: () => void }) {
  const [goal, setGoal] = useState(proposal);
  const [busy, setBusy] = useState(false);
  const save = async (patch: Parameters<typeof api.updateSettings>[0]) => { setBusy(true); try { await api.updateSettings(patch); } finally { onDone(); } };
  return (
    <Sheet title="Your daily goal" onClose={() => save({ goalPoints: proposal })}>
      <div className="flex items-center gap-3.5"><Ring pct={0.9} size={64} /><div className="flex flex-col"><span className="text-[13px] font-extrabold text-quiet">Two weeks in</span><h2 className="m-0 text-[26px] font-extrabold tracking-tight">Your daily goal</h2></div></div>
      <span className="text-sm font-medium leading-relaxed text-quiet">On a typical active day you've earned about {Math.round(proposal / 0.9 / 5) * 5} points. We've set your goal just under that.</span>
      <div className="flex items-center justify-between rounded-[18px] bg-card p-4">
        <span className="text-[15px] font-extrabold">Daily goal</span>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Lower" onClick={() => setGoal(Math.max(10, goal - 5))} className="flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] border-line bg-white text-ink"><MinusIcon size={12} /></button>
          <span className="text-[22px] font-extrabold">{goal} pts</span>
          <button type="button" aria-label="Raise" onClick={() => setGoal(goal + 5)} className="flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] border-line bg-white text-ink"><PlusIcon size={12} /></button>
        </div>
      </div>
      <span className="text-[13px] font-semibold text-quiet">Reach it and earn a bonus that day. Miss it and nothing happens.</span>
      <PrimaryButton disabled={busy} onClick={() => save({ goalPoints: goal })}>Sounds good</PrimaryButton>
      <TextButton quiet onClick={() => save({ goalEnabled: false })}>I'd rather not have a daily goal</TextButton>
      <span className="-mt-2 text-center text-xs font-semibold text-quiet">You can turn it on or off any time in Settings.</span>
    </Sheet>
  );
}

/** The morning pick: choose today's pills. Nothing is added on its own. */
function MorningFill({ today, recs, groups, me, colourOf, onAdd, onRemove, onConfirm, onTaskCreated, onToday, onUsual, tasks, onTaskChanged }: {
  today: TodayView; recs: Recommendation[]; groups: Group[]; me: Me; colourOf: (i: PackItem) => ColourKey;
  onAdd: (i: AddItem) => Promise<void>; onRemove: (i: PackItem) => void; onConfirm: () => void; onTaskCreated: (t: Task) => void;
  onToday: (t: TodayView) => void; onUsual: (taskId: string, yes: boolean) => Promise<void>;
  tasks: Task[]; onTaskChanged: (t: Task) => void;
}) {
  const [usualsOpen, setUsualsOpen] = useState(false);
  const [energy, setEnergy] = useEnergy(today.date, today.pack.energy, onToday);
  const usuals = today.pack.items.filter((i) => i.usual).length;
  const tip = today.usualSuggestion;
  const [sheet, setSheet] = useState<null | "oneoff" | "new">(null);
  const [error, setError] = useState("");
  const [freshName, markFresh] = useFresh();
  const [notice, setNotice] = useState("");
  const packRef = useRef<HTMLDivElement>(null);
  const { weekday } = dateParts(today.date);
  const s = me.settings;
  const free = recs.filter((r) => !r.inPack);
  // Personal and household together, best first
  const suggested = suggestFor(free, energy);
  const tap = async (r: Recommendation) => { setError(""); try { await onAdd({ taskId: r.task.id }); } catch (e) { setError((e as Error).message); } };

  return (
    <main className="mx-auto flex min-h-full max-w-[560px] flex-col gap-5 px-5 pb-10 pt-8">
      <header className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5"><span className="text-sm font-medium text-quiet">{weekday}</span><h1 className="m-0 text-[34px] font-extrabold leading-none tracking-[-0.02em]">Good morning</h1></div>
        <TextButton quiet onClick={onConfirm}>Skip for now</TextButton>
      </header>
      <WrapCard date={today.date} settings={s} />
      <EnergyPicker value={energy} onChange={setEnergy} />

      <PickedBar items={today.pack.items} recs={recs} settings={s} colourOf={colourOf} onRemove={onRemove} watch={packRef} />
      {today.pack.items.length > 0 ? (
        <>
          <div ref={packRef}><Pack items={today.pack.items} colourOf={colourOf} justPopped={null} fresh={freshId(today.pack.items, freshName)} onPop={onRemove} onHold={onRemove} tapLabel={(i) => `Let go of ${i.name}`} /></div>
          <span className="-mt-2 text-xs font-semibold text-quiet">
            {usuals > 0 ? `Your usuals are in${energy === "low" ? ": just the ones for tough days, as you're feeling low" : ""}. ` : ""}{today.pack.items.length} in your pack. Tap a pill to let it go.
            {usuals > 0 && <> <button type="button" onClick={() => setUsualsOpen(true)} className="border-0 bg-transparent p-0 font-extrabold text-ink underline underline-offset-2">Edit usuals</button></>}
          </span>
          {today.pack.items.some((i) => i.scheduled) && (
            <span className="-mt-3 text-xs font-bold text-ink">
              Scheduled for today: {today.pack.items.filter((i) => i.scheduled).map((i) => i.name).join(", ")}
            </span>
          )}
        </>
      ) : (
        <div className="rounded-[26px] border-2 border-dashed border-[#D9D6E2] px-6 py-8 text-center text-[13px] font-semibold text-quiet">Tap the things you'd like to do today and they'll drop into your pack.</div>
      )}

      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      {notice && <p role="status" className="added-pop m-0 rounded-2xl bg-goal px-4 py-3 text-sm font-bold">{notice}</p>}
      {tip && (
        <section aria-label="Add to your usuals" className="added-pop flex flex-col gap-2.5 rounded-[20px] bg-[#EEEAFF] p-4">
          <span className="text-[15px] font-extrabold leading-snug">You've picked {tip.name} 5 days in a row. Add it to your usuals?</span>
          <span className="-mt-1.5 text-xs font-semibold text-[#5B4BA8]">It'll come ticked every morning. You can change the days in its settings.</span>
          <span className="flex gap-2">
            <button type="button" onClick={async () => { await onUsual(tip.taskId, true); if (!today.pack.items.some((i) => i.taskId === tip.taskId)) await onAdd({ taskId: tip.taskId }).catch(() => {}); }}
              className="h-10 flex-1 rounded-[14px] border-0 bg-ink text-[14px] font-extrabold text-white">Add it</button>
            <button type="button" onClick={() => onUsual(tip.taskId, false)} className="h-10 flex-1 rounded-[14px] border-0 bg-white text-[14px] font-extrabold text-ink">No thanks</button>
          </span>
        </section>
      )}
      <TopOptions title={`Suggested for a ${energy} day`} recs={suggested} groups={groups} settings={s} onPick={tap} />
      {free.length > 0 && (
        <>
          <span className="-mb-2 mt-1 text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">All your tasks</span>
          <HabitBrowser recs={free} groups={groups} settings={s} onPick={tap} />
        </>
      )}
      <div className="flex gap-2.5"><DashedAdd small onClick={() => setSheet("new")}>New task</DashedAdd><DashedAdd small onClick={() => setSheet("oneoff")}>One-off</DashedAdd></div>
      {/* The one main button, pinned to the bottom like the pop-ups */}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-10 mt-auto border-t border-line bg-white/95 px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3 backdrop-blur">
        <PrimaryButton onClick={onConfirm}>Confirm my day{today.pack.items.length ? ` · ${today.pack.items.length} in your pack` : ""}</PrimaryButton>
      </div>
      {usualsOpen && <UsualsSheet tasks={tasks} groups={groups} onClose={() => setUsualsOpen(false)} onChanged={onTaskChanged} />}
      {sheet && (
        <PickerSheet title="Add to today" recs={recs} groups={groups} settings={s} today={today.date} multiple startTab={sheet === "oneoff" ? "oneoff" : "new"}
          onPick={onAdd} onClose={() => setSheet(null)} onTaskCreated={onTaskCreated}
          onAddedOne={({ name, date }) => { if (date) setNotice(`“${name}” is scheduled for ${dayLabel(date)}.`); else { setNotice(""); markFresh(name); } }} />
      )}
    </main>
  );
}

/** A one-off just added, by name: glows in the pack for a few seconds */
function useFresh(): [string | null, (name: string) => void] {
  const [name, setName] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const mark = (n: string) => {
    setName(n);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setName(null), 8000);
  };
  return [name, mark];
}
/** The newest unpopped pill with that name (new items go on the end) */
const freshId = (items: PackItem[], name: string | null) =>
  name ? [...items].reverse().find((i) => i.name === name && !i.completionId)?.id ?? null : null;

/** What today's picks are worth in points */
function pickedValue(items: PackItem[], settings: Me["settings"]) {
  return items.reduce((n, i) => n + rewardFor(i, settings, null).points, 0);
}

/**
 * Once the pack has scrolled out of view on the morning screen, a slim bar pinned to the top keeps your picks
 * in sight: mini pills (tap to let one go), how many, and what they're worth. Tapping the bar goes back up.
 */
function PickedBar({ items, recs, settings, colourOf, onRemove, watch }: {
  items: PackItem[]; recs: Recommendation[]; settings: Me["settings"]; colourOf: (i: PackItem) => ColourKey;
  onRemove: (i: PackItem) => void; watch: React.RefObject<HTMLDivElement | null>;
}) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const el = watch.current;
    if (!el) { setHidden(false); return; }
    const io = new IntersectionObserver(([e]) => setHidden(!e.isIntersecting), { rootMargin: "-40px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [watch, items.length > 0]);
  if (!hidden || !items.length) return null;
  const points = pickedValue(items, settings);
  const worth = points ? `${points} pts` : "";
  return (
    <div className="fixed inset-x-0 top-0 z-30 flex justify-center px-3" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
      <div className="fade-in flex w-full max-w-[540px] items-center gap-3 rounded-[20px] bg-ink px-3.5 py-2.5 text-white shadow-[0_10px_24px_rgba(30,27,46,0.25)]">
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="flex flex-none flex-col border-0 bg-transparent p-0 text-left text-white">
          <span className="text-[13px] font-extrabold">{items.length} picked</span>
          {worth && <span className="text-[11px] font-bold text-white/70">{worth}</span>}
        </button>
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-0.5">
          {items.map((i) => (
            <button key={i.id} type="button" onClick={() => onRemove(i)} aria-label={`Let go of ${i.name}`} title={i.name}
              className="flex flex-none items-center rounded-full border-0 bg-white/15 p-1">
              <Pill level={i.level} colour={colourOf(i)} width={30} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Today's points, in the shop's colours, with what you've got to spend and a door into the shop */
/** Time to check the points split: after the first week, then monthly if what you earn has drifted */
function SplitCheckCard({ check, onAnswer }: { check: SplitCheck; onAnswer: (accept: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const answer = async (accept: boolean) => { setBusy(true); await onAnswer(accept); setBusy(false); };
  const p = pointsFor({ side: "personal", level: 1 }, check), h = pointsFor({ side: "household", level: 1 }, check);
  return (
    <section aria-label="Check your points split" className="added-pop flex flex-col gap-3 rounded-[22px] bg-[#EEEAFF] p-4">
      <span className="flex flex-col gap-1">
        <span className="text-[17px] font-extrabold">{check.reason === "first-week" ? "A week in: check your points split" : "Your points split has drifted"}</span>
        <span className="text-sm font-semibold leading-snug text-[#5B4BA8]">
          {check.reason === "first-week"
            ? `Your task values were a guess from your list. Now we know what you do, they can be tuned so you keep ${check.split}% personal, ${100 - check.split}% household.`
            : `You asked for ${check.split}% personal, but you've been earning ${check.actual}%. New values would put it back.`}
        </span>
        <span className="text-[13px] font-extrabold">New values: a Medium personal task {p} pts, a Medium household job {h} pts</span>
      </span>
      <span className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => answer(true)} className="h-11 flex-1 rounded-[14px] border-0 bg-ink text-[15px] font-extrabold text-white disabled:opacity-50">Update values</button>
        <button type="button" disabled={busy} onClick={() => answer(false)} className="h-11 flex-1 rounded-[14px] border-0 bg-white text-[15px] font-extrabold text-ink disabled:opacity-50">Keep mine</button>
      </span>
    </section>
  );
}

function PointsCard({ pointsToday, goal, toSpend, onShop }: { pointsToday: number; goal: number | null; toSpend: number | null; onShop: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-[20px] bg-[#FFDB94] py-3 pl-3.5 pr-3 shadow-[inset_0_0_0_2px_#F2B53C]">
      {goal ? <Ring pct={pointsToday / goal} /> :
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[14px] bg-white text-[13px] font-extrabold">pts</span>}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-extrabold">{pointsToday}{goal ? <span className="text-[13px] font-bold text-ink/55"> / {goal} pts</span> : <span className="text-[13px] font-bold text-ink/55"> pts today</span>}</span>
        <span className="truncate text-xs font-bold text-ink/60">{toSpend === null ? (goal ? "Daily goal" : " ") : `${toSpend.toLocaleString("en-NZ")} to spend`}</span>
      </div>
      {/* a tiny shopfront: striped awning over the button */}
      <button type="button" onClick={onShop} aria-label={toSpend === null ? "Go shopping" : `Go shopping, ${toSpend} points to spend`}
        className="go-shop group flex flex-none flex-col overflow-hidden rounded-[14px] border-0 bg-ink p-0 text-white shadow-[0_3px_0_#000,0_4px_10px_rgba(30,27,46,.18)] active:translate-y-[2px] active:shadow-[0_1px_0_#000]">
        <span aria-hidden="true" className="block h-[3px] w-full bg-[#C98A1C]" />
        <span aria-hidden="true" className="flex h-[12px] w-full">{Array.from({ length: 7 }, (_, i) => <span key={i} className={`flex-1 rounded-b-full ${i % 2 ? "bg-white" : "bg-[#F2B53C]"}`} />)}</span>
        <span className="flex items-center gap-1.5 px-3 pb-2.5 pt-1.5 text-[13px] font-extrabold">
          <svg width="16" height="16" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 11h20l-2 11.5a2 2 0 0 1-2 1.5H8a2 2 0 0 1-2-1.5L4 11Z" /><path d="M9.5 11 13 4M18.5 11 15 4" />
          </svg>
          Go shopping
        </span>
      </button>
    </div>
  );
}
