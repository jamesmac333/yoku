import type { ColourKey, Level } from "../../shared/model.ts";

/** Light and deep shade of each category colour, from the design system */
export const COLOUR: Record<ColourKey | "goal", [string, string]> = {
  fitness: ["#A8DCE6", "#6BBCCB"], creative: ["#FFB3C8", "#FF7FA3"], health: ["#C8E4DE", "#93CBBC"],
  hobby: ["#FFDB94", "#FFBC52"], learning: ["#EDBEDD", "#DE8DC1"], social: ["#FFD6CB", "#FFB09C"],
  garden: ["#CFE5C3", "#A3CF8F"], cleaning: ["#A9E3EE", "#62CBDD"], cooking: ["#FFD2BE", "#FFA982"],
  laundry: ["#D8D3F3", "#ADA4E5"], organising: ["#E0DAD2", "#BBAFA1"], pets: ["#F6CFE4", "#EAA0C8"],
  goal: ["#E4DAFA", "#BFA9EE"],
};

/** The pill for a difficulty: Easy round tablet, Medium capsule, Hard two-tone capsule, Extreme starred tablet */
export function PillShape({ level, colour }: { level: Level; colour: ColourKey | "goal" }) {
  const [c, d] = COLOUR[colour];
  if (level === 0)
    return (
      <>
        <circle cx="60" cy="36" r="18" fill={c} stroke={d} strokeWidth="2" />
        <ellipse cx="53" cy="29" rx="6" ry="3.5" fill="#FFFFFF" opacity="0.75" />
      </>
    );
  if (level === 1)
    return (
      <>
        <rect x="24" y="18" width="72" height="36" rx="18" fill={c} stroke={d} strokeWidth="2" />
        <rect x="34" y="24" width="26" height="6" rx="3" fill="#FFFFFF" opacity="0.7" />
      </>
    );
  if (level === 2)
    return (
      <>
        <rect x="16" y="17" width="88" height="38" rx="19" fill={d} />
        <path d="M35 17 H60 V55 H35 A19 19 0 0 1 35 17 Z" fill={c} />
        <rect x="16" y="17" width="88" height="38" rx="19" fill="none" stroke={d} strokeWidth="2" />
        <rect x="26" y="23" width="26" height="6" rx="3" fill="#FFFFFF" opacity="0.7" />
      </>
    );
  return (
    <>
      <circle cx="60" cy="36" r="27" fill={c} stroke={d} strokeWidth="3" />
      <circle cx="60" cy="36" r="19" fill="none" stroke={d} strokeWidth="2" strokeDasharray="3 4" />
      <path d="M60 24 L63 33 L72 36 L63 39 L60 48 L57 39 L48 36 L57 33 Z" fill="#FFFFFF" opacity="0.95" />
    </>
  );
}

/** A pill on its own, as used in lists and chips */
export function Pill({ level, colour, width = 56 }: { level: Level; colour: ColourKey | "goal"; width?: number }) {
  return (
    <svg width={width} height={Math.round(width * 0.6)} viewBox="0 0 120 72" aria-hidden="true" style={{ flex: "none" }}>
      <PillShape level={level} colour={colour} />
    </svg>
  );
}
