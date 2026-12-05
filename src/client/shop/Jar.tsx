import type { ColourKey, TreatIcon as Icon } from "../../shared/model.ts";
import { COLOUR } from "../components/Pill.tsx";

// Treats are gumballs in jars, never pills: pills are tasks.

/** Drawn label icons, 24×24 strokes */
export const TREAT_ICON_PATHS: Record<Icon, string> = {
  coffee: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9ZM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c0 1 1 1.3 1 2.3M11.5 3.5c0 1 1 1.3 1 2.3",
  bath: "M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5v-2ZM6 12V6a2 2 0 0 1 3.6-1.2M7 19l-1 2M17 19l1 2",
  moon: "M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5ZM16 4l.6 1.4L18 6l-1.4.6L16 8l-.6-1.4L14 6l1.4-.6L16 4Z",
  takeaway: "M5 8h14l-1.5 12h-11L5 8ZM8 8l1-4h6l1 4M9.5 12.5h5",
  book: "M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5V5.5ZM12 6v13.5",
  tree: "M12 3 6 12h3l-4 6h14l-4-6h3l-6-9ZM12 18v3",
  palette: "M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.5-1.5-1.8-1.5-3s1-2 2.5-2H18a3 3 0 0 0 3-3c0-4.4-4-8-9-8ZM7.5 11.5h.01M10 7.5h.01M15 7.5h.01",
  film: "M4 5h16v14H4V5ZM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4",
  bag: "M5 8h14l-1 12H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2",
  gift: "M4 10h16v10H4V10ZM3 7h18v3H3V7ZM12 7v13M12 7C10.5 4 7 3.5 7 5.8 7 7 9.5 7 12 7ZM12 7c1.5-3 5-3.5 5-1.2C17 7 14.5 7 12 7Z",
  music: "M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  game: "M7 8h10a5 5 0 0 1 0 10c-1.5 0-2.5-1-3.5-2h-3c-1 1-2 2-3.5 2A5 5 0 0 1 7 8ZM8 11v4M6 13h4M15.5 12h.01M17.5 14h.01",
  sweet: "M8 11a4 4 0 1 1 8 0M7 11h10l-5 10-5-10Z",
  shirt: "M8 4 4 7l2 4 2-1v10h8V10l2 1 2-4-4-3c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4Z",
  plant: "M12 21v-8M12 13c0-4-3-6-7-6 0 4 3 6 7 6ZM12 13c0-5 3-8 7-8 0 5-3 8-7 8ZM8 21h8",
};

export function TreatIcon({ name, size = 24, colour = "#1E1B2E" }: { name: Icon; size?: number; colour?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={colour} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TREAT_ICON_PATHS[name]} />
    </svg>
  );
}

/** Perfect round gumballs, neatly stacked: each row sits in the dips of the one below */
function Gumballs({ colour, rows = [3, 2] }: { colour: ColourKey; rows?: number[] }) {
  const [light, deep] = COLOUR[colour];
  const d = 21, gap = 3, pitch = d + gap, rowH = Math.round(pitch * 0.87);
  return (
    <span className="absolute inset-x-0 bottom-[5px] flex flex-col-reverse items-center">
      {rows.map((n, r) => (
        <span key={r} className="flex" style={{ gap, marginBottom: r ? -(pitch - rowH) : 0 }}>
          {Array.from({ length: n }, (_, i) => (
            <span key={i} className="block flex-none rounded-full" style={{
              width: d, height: d,
              background: `radial-gradient(circle at 34% 30%, rgba(255,255,255,.75) 0 14%, transparent 15%), ${(i + r) % 2 === 0 ? deep : `color-mix(in srgb, ${deep} 50%, ${light})`}`,
              boxShadow: "inset -2px -3px 0 rgba(0,0,0,.10)",
            }} />
          ))}
        </span>
      ))}
    </span>
  );
}

/** A glass jar of gumballs with a round icon label. Frosted when you can't afford it yet */
export function Jar({ icon, colour, dim, count }: { icon: Icon; colour: ColourKey; dim?: boolean; count?: number }) {
  const [light, deep] = COLOUR[colour];
  const w = 84;
  return (
    <span className="relative block flex-none" style={{ width: w, height: w * 1.12 }} aria-hidden="true">
      <span className="absolute left-1/2 top-0 z-10 h-[14px] w-[66%] -translate-x-1/2 rounded-[5px]" style={{ background: deep, boxShadow: "inset 0 -3px 0 rgba(0,0,0,.12)" }} />
      <span className="absolute inset-x-0 bottom-0 top-[10px] overflow-hidden rounded-t-[16px] rounded-b-[20px] border-[3px] border-white"
        style={{ background: `linear-gradient(170deg, ${light}99, ${light})`, boxShadow: "0 5px 12px rgba(30,27,46,.13)" }}>
        <Gumballs colour={colour} />
        <span className="absolute left-1/2 top-[5px] flex h-[40px] w-[40px] -translate-x-1/2 items-center justify-center rounded-full bg-white" style={{ boxShadow: `inset 0 0 0 2px ${deep}` }}>
          <TreatIcon name={icon} size={25} />
        </span>
        <span className="absolute left-[10%] top-[10%] h-[40%] w-[8%] rounded-full bg-white/70" />
        {dim && <span className="absolute inset-0 bg-white/55" />}
      </span>
      {!!count && <span className="absolute -left-1.5 top-[4px] z-20 flex h-6 min-w-6 items-center justify-center rounded-full bg-ink px-1 text-[11px] font-extrabold text-white shadow-[0_0_0_2px_white]">{count}</span>}
    </span>
  );
}

/** A single gumball, for colour pickers and the till */
export function Gumball({ colour, size = 36 }: { colour: ColourKey; size?: number }) {
  const [, deep] = COLOUR[colour];
  return <span className="block flex-none rounded-full" style={{ width: size, height: size, background: `radial-gradient(circle at 34% 30%, rgba(255,255,255,.75) 0 14%, transparent 15%), ${deep}`, boxShadow: "inset -2px -3px 0 rgba(0,0,0,.12)" }} />;
}
