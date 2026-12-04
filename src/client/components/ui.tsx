import type { ReactNode } from "react";
import { COLOUR } from "./Pill.tsx";
import type { ColourKey } from "../../shared/model.ts";

// Small shared pieces in the Version 1 style: white page, light grey cards, dark ink for selection.

export function Chip({ on, onClick, children, small, colour, label }: {
  on?: boolean; onClick?: () => void; children: ReactNode; small?: boolean; colour?: ColourKey; label?: string;
}) {
  const [c, d] = colour ? COLOUR[colour] : ["#1E1B2E", "#1E1B2E"];
  return (
    <button
      type="button" onClick={onClick} aria-pressed={on} aria-label={label}
      className={`whitespace-nowrap rounded-full border-[1.5px] font-extrabold transition-colors ${small ? "px-3 py-[7px] text-xs" : "px-3.5 py-[9px] text-[13px]"}`}
      style={on ? { background: colour ? c : "#1E1B2E", borderColor: colour ? d : "#1E1B2E", color: colour ? "#1E1B2E" : "#FFFFFF" } : { background: "#FFFFFF", borderColor: "#ECEAF1", color: "#1E1B2E" }}
    >
      {on && !small ? "✓ " : ""}{children}
    </button>
  );
}

export function PrimaryButton({ children, onClick, disabled, type = "button" }: { children: ReactNode; onClick?: () => void; disabled?: boolean; type?: "button" | "submit" }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className="w-full rounded-[18px] border-0 bg-ink p-4 text-base font-extrabold text-white disabled:opacity-40">
      {children}
    </button>
  );
}

export function TextButton({ children, onClick, quiet }: { children: ReactNode; onClick?: () => void; quiet?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`border-0 bg-transparent p-1 text-[13px] font-extrabold ${quiet ? "text-quiet" : "text-ink"}`}>
      {children}
    </button>
  );
}

export function Heading({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="m-0 text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em]">{title}</h1>
      {sub && <p className="m-0 text-sm font-medium text-quiet">{sub}</p>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-col gap-2.5 rounded-[22px] bg-card p-[18px] ${className}`}>{children}</div>;
}

export function Dot({ colour, size = 12 }: { colour: ColourKey; size?: number }) {
  const [c, d] = COLOUR[colour];
  return <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", background: c, border: `2px solid ${d}`, flex: "none" }} />;
}

export const FIELD = "rounded-2xl border-[1.5px] border-ink bg-white p-4 text-base font-bold text-ink outline-none placeholder:font-semibold placeholder:text-[#A19DB0]";

/** A close cross drawn as a shape, so it sits dead centre in its button on every phone (a text × doesn't) */
export function CloseIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true" className="block">
      <path d="M2 2 12 12M12 2 2 12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** Small drawn icons for round buttons. Drawn, not typed, so they sit dead centre on every phone */
function Glyph({ d, size = 14, weight = 2.4 }: { d: string; size?: number; weight?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true" className="block flex-none">
      <path d={d} fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export const PlusIcon = ({ size }: { size?: number }) => <Glyph d="M7 2v10M2 7h10" size={size} />;
export const MinusIcon = ({ size }: { size?: number }) => <Glyph d="M2 7h10" size={size} />;
export const CheckIcon = ({ size }: { size?: number }) => <Glyph d="M2.5 7.5 5.5 10.5 11.5 3.5" size={size} weight={2.2} />;
export const ChevronIcon = ({ dir, size }: { dir: "left" | "right"; size?: number }) => <Glyph d={dir === "left" ? "M9 2.5 4.5 7 9 11.5" : "M5 2.5 9.5 7 5 11.5"} size={size} />;
export const EditIcon = ({ size }: { size?: number }) => <Glyph d="M9.5 2.5 11.5 4.5 5 11H3V9L9.5 2.5Z" size={size} weight={1.9} />;
export const SwapIcon = ({ size }: { size?: number }) => <Glyph d="M2.5 5h8.5M8.5 2.5 11 5 8.5 7.5M11.5 9H3M5.5 6.5 3 9l2.5 2.5" size={size} weight={1.9} />;

/** On/off switch, used in Settings and pop-ups */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-[30px] w-[52px] flex-none rounded-full border-0 p-0 transition-colors ${on ? "bg-ink" : "bg-[#D9D6E2]"}`}>
      <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow-[0_1px_3px_rgba(30,27,46,0.25)] transition-all ${on ? "left-[25px]" : "left-[3px]"}`} />
    </button>
  );
}

/** A pop-up's top: title (and optional line under it) with the round × on the right */
export function SheetHeader({ title, sub, onClose, eyebrow }: { title: ReactNode; sub?: ReactNode; onClose: () => void; eyebrow?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        {eyebrow}
        <h2 className="m-0 text-xl font-extrabold">{title}</h2>
        {sub && <span className="text-[13px] font-semibold text-quiet">{sub}</span>}
      </div>
      <button type="button" aria-label="Close" onClick={onClose} className="flex h-9 w-9 flex-none items-center justify-center rounded-full border-0 bg-card text-ink"><CloseIcon /></button>
    </div>
  );
}

/** The one main button of a pop-up, pinned to its bottom edge */
export function BottomBar({ children }: { children: ReactNode }) {
  return <div className="sticky -bottom-8 z-20 -mx-5 mt-auto flex flex-col gap-1 border-t border-line bg-white px-5 pb-8 pt-3">{children}</div>;
}

/** Dashed "+ New …" button, in a habit or section colour */
export function DashedAdd({ children, onClick, colour = "#1E1B2E", small }: { children: ReactNode; onClick: () => void; colour?: string; small?: boolean }) {
  return (
    <button type="button" onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-2 rounded-[20px] border-2 border-dashed bg-white/50 px-4 font-extrabold text-ink ${small ? "py-3 text-sm" : "py-4 text-[15px]"}`}
      style={{ borderColor: colour }}>
      <span aria-hidden="true" className={`flex flex-none items-center justify-center rounded-full text-white ${small ? "h-6 w-6" : "h-7 w-7"}`} style={{ background: colour }}><PlusIcon size={small ? 11 : 13} /></span>
      {children}
    </button>
  );
}
