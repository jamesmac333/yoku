import { useCallback, useEffect, useState } from "react";
import type { Me } from "../shared/model.ts";
import { api, ApiError } from "./api.ts";
import { PullToRefresh } from "./components/PullToRefresh.tsx";
import { Shell } from "./Shell.tsx";
import { Onboarding } from "./screens/Onboarding.tsx";
import { SignIn } from "./screens/SignIn.tsx";

type State = { kind: "loading" } | { kind: "signedOut" } | { kind: "signedIn"; me: Me } | { kind: "error"; message: string };

export function App() {
  return <><PullToRefresh /><Screens /></>;
}

function Screens() {
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      setState({ kind: "signedIn", me: await api.me() });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setState({ kind: "signedOut" });
      else setState({ kind: "error", message: "Couldn't reach Yoku. Check your connection and try again." });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (state.kind === "loading") return <div aria-busy="true" className="min-h-full" />;
  if (state.kind === "signedOut") return <SignIn onSignedIn={load} />;
  if (state.kind === "error")
    return (
      <main className="mx-auto flex min-h-full max-w-[420px] flex-col items-center justify-center gap-4 px-5 text-center">
        <p className="m-0 text-base font-bold">{state.message}</p>
        <button type="button" onClick={load} className="rounded-[18px] border-0 bg-ink px-6 py-4 text-base font-extrabold text-white">Try again</button>
      </main>
    );
  if (!state.me.settings.onboarded)
    return <Onboarding name={state.me.user.name} timeZone={state.me.settings.timeZone} onDone={load} />;
  return <Shell me={state.me} onSignedOut={() => setState({ kind: "signedOut" })} onSettingsChanged={load} />;
}
