import { useEffect, useState } from "react";
import type { Group, Me, Task } from "../../shared/model.ts";
import { appDate, formatCents } from "../../shared/rules.ts";
import { api } from "../api.ts";
import { Wordmark } from "../components/Logo.tsx";
import { Pill } from "../components/Pill.tsx";
import { Dot } from "../components/ui.tsx";

// Signed-in placeholder until Today is built (build step 4): shows what setup saved.
export function Home({ me, onSignedOut }: { me: Me; onSignedOut: () => void }) {
  const today = appDate(new Date(), me.settings.timeZone, me.settings.dayStartHour);
  const d = new Date(today + "T12:00:00Z");
  const weekday = d.toLocaleDateString("en-NZ", { weekday: "long", timeZone: "UTC" });
  const date = d.toLocaleDateString("en-NZ", { day: "numeric", month: "long", timeZone: "UTC" });
  const [groups, setGroups] = useState<Group[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  useEffect(() => {
    api.groups().then(setGroups).catch(() => {});
    api.tasks().then(setTasks).catch(() => {});
  }, []);

  async function signOut() {
    await api.signOut();
    onSignedOut();
  }

  const s = me.settings;
  const payday = s.nextPayday ? new Date(s.nextPayday + "T12:00:00Z").toLocaleDateString("en-NZ", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : null;

  return (
    <main className="mx-auto flex min-h-full max-w-[440px] flex-col gap-5 px-5 pb-10 pt-8">
      <header className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="m-0 text-[36px] font-extrabold leading-none tracking-[-0.02em]">{weekday}</h1>
          <span className="text-sm font-medium text-quiet">{date}</span>
        </div>
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-laundry-deep bg-laundry text-[17px] font-extrabold">
          {me.user.name.slice(0, 1).toUpperCase()}
        </span>
      </header>
      <section className="flex flex-col gap-3 rounded-[22px] bg-card p-6">
        <Wordmark size={40} />
        <p className="m-0 text-lg font-extrabold">You're all set up, {me.user.name}.</p>
        <p className="m-0 text-sm font-medium leading-relaxed text-quiet">Your daily pill pack arrives in the next update. Here's what's saved.</p>
      </section>
      {groups.map((g) => {
        const list = tasks.filter((t) => t.groupId === g.id);
        return (
          <section key={g.id} className="flex flex-col gap-2" aria-label={g.name}>
            <h2 className="m-0 flex items-center gap-2 text-[17px] font-extrabold"><Dot colour={g.colour} />{g.name}
              <span className="text-xs font-bold text-quiet">{g.side === "household" ? "Chores" : "Habits"}</span></h2>
            {list.map((t) => (
              <div key={t.id} className="flex items-center gap-3 rounded-[18px] bg-card px-3.5 py-2">
                <Pill level={t.level} colour={g.colour} width={48} />
                <span className="text-sm font-extrabold">{t.name}</span>
              </div>
            ))}
          </section>
        );
      })}
      {s.householdOn && payday && (
        <section className="flex flex-col gap-1 rounded-[22px] bg-card p-5">
          <span className="text-sm font-extrabold">Next payday: {payday}</span>
          <span className="text-xs font-semibold text-quiet">Pay cap {formatCents(s.payCapCents)} · Easy {formatCents(s.pricesCents[0])} · Medium {formatCents(s.pricesCents[1])} · Hard {formatCents(s.pricesCents[2])} · Extreme {formatCents(s.pricesCents[3])}</span>
        </section>
      )}
      <button type="button" onClick={signOut} className="self-center border-0 bg-transparent text-sm font-extrabold text-quiet">Sign out</button>
    </main>
  );
}
