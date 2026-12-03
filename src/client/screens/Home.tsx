import type { Me } from "../../shared/model.ts";
import { appDate } from "../../shared/rules.ts";
import { api } from "../api.ts";
import { Wordmark } from "../components/Logo.tsx";

// Signed-in placeholder until onboarding and Today are built (build steps 3 and 4).
export function Home({ me, onSignedOut }: { me: Me; onSignedOut: () => void }) {
  const today = appDate(new Date(), me.settings.timeZone, me.settings.dayStartHour);
  const d = new Date(today + "T12:00:00Z");
  const weekday = d.toLocaleDateString("en-NZ", { weekday: "long", timeZone: "UTC" });
  const date = d.toLocaleDateString("en-NZ", { day: "numeric", month: "long", timeZone: "UTC" });

  async function signOut() {
    await api.signOut();
    onSignedOut();
  }

  return (
    <main className="mx-auto flex min-h-full max-w-[420px] flex-col gap-6 px-5 pb-10 pt-8">
      <header className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="m-0 text-[36px] font-extrabold leading-none tracking-[-0.02em]">{weekday}</h1>
          <span className="text-sm font-medium text-quiet">{date}</span>
        </div>
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-laundry-deep bg-laundry text-[17px] font-extrabold">
          {me.user.name.slice(0, 1).toUpperCase()}
        </span>
      </header>
      <section className="flex flex-col gap-3 rounded-card bg-card p-6">
        <Wordmark size={40} />
        <p className="m-0 text-lg font-extrabold">Kia ora, {me.user.name}. You're signed in.</p>
        <p className="m-0 text-sm font-medium leading-relaxed text-quiet">
          Your account is set up and your data is saved privately to you. Setup and your daily pack are coming next.
        </p>
      </section>
      <button type="button" onClick={signOut} className="self-center border-0 bg-transparent text-sm font-extrabold text-quiet">
        Sign out
      </button>
    </main>
  );
}
