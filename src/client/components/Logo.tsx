import { useId } from "react";

const PINK = "#FFB3C8";
const PINK_DEEP = "#FF7FA3";

/** The o in "yoku": an upright two-tone capsule sized to the x-height */
/** useId values contain characters that aren't safe inside url(#…) */
const safeId = (id: string) => "y" + id.replace(/[^A-Za-z0-9_-]/g, "");

function CapsuleO() {
  const id = safeId(useId());
  return (
    <svg viewBox="0 0 44 60" aria-hidden="true" style={{ width: "0.42em", height: "0.57em", display: "inline-block", verticalAlign: "baseline", margin: "0 0.015em", overflow: "visible" }}>
      <clipPath id={id}>
        <rect x="2" y="2" width="40" height="56" rx="20" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x="0" y="0" width="44" height="60" fill={PINK} />
        <rect x="0" y="30" width="44" height="30" fill={PINK_DEEP} />
      </g>
      <rect x="2" y="2" width="40" height="56" rx="20" fill="none" stroke={PINK_DEEP} strokeWidth="3.5" />
      <rect x="10" y="9" width="7" height="17" rx="3.5" fill="#FFFFFF" opacity="0.75" />
    </svg>
  );
}

export function Wordmark({ size = 64, color = "#1E1B2E" }: { size?: number; color?: string }) {
  return (
    <span role="img" aria-label="yoku" style={{ fontSize: size, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1, color, whiteSpace: "nowrap" }}>
      <span aria-hidden="true">y</span>
      <CapsuleO />
      <span aria-hidden="true">ku</span>
    </span>
  );
}

/** App icon: a single pill in a blister on silver foil */
export function AppIcon({ size = 120 }: { size?: number }) {
  const id = safeId(useId());
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ flex: "none", filter: "drop-shadow(0 10px 22px rgba(30,27,46,.14))" }}>
      <defs>
        <clipPath id={`r${id}`}><rect width="100" height="100" rx="23" /></clipPath>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E9EBF0" /><stop offset=".3" stopColor="#B7BBC5" /><stop offset=".5" stopColor="#EEF0F4" />
          <stop offset=".75" stopColor="#ADB1BC" /><stop offset="1" stopColor="#DDE0E6" />
        </linearGradient>
        <pattern id={`p${id}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="1" height="4" fill="#FFFFFF" opacity=".35" />
        </pattern>
        <radialGradient id={`b${id}`} cx=".4" cy=".35" r=".75">
          <stop offset="0" stopColor="#FFFFFF" /><stop offset=".8" stopColor="#FFFFFF" /><stop offset="1" stopColor="#E4E6EC" />
        </radialGradient>
        <clipPath id={`k${id}`}><rect x="37" y="24" width="26" height="52" rx="13" /></clipPath>
      </defs>
      <g clipPath={`url(#r${id})`}>
        <rect width="100" height="100" fill={`url(#g${id})`} />
        <rect width="100" height="100" fill={`url(#p${id})`} />
      </g>
      <rect x="7" y="7" width="86" height="86" rx="17" fill="none" stroke="#FFFFFF" strokeOpacity=".7" strokeWidth="1.2" strokeDasharray="2 3" />
      <g transform="rotate(-38 50 50)">
        <rect x="30" y="17" width="40" height="66" rx="20" fill={`url(#b${id})`} stroke="#9EA1AC" strokeWidth="1.5" />
        <path d="M36 34 A14 14 0 0 1 44 22" stroke="#FFFFFF" strokeWidth="3" fill="none" strokeLinecap="round" />
        <g clipPath={`url(#k${id})`}>
          <rect x="37" y="24" width="26" height="26" fill={PINK} />
          <rect x="37" y="50" width="26" height="26" fill={PINK_DEEP} />
        </g>
        <rect x="37" y="24" width="26" height="52" rx="13" fill="none" stroke={PINK_DEEP} strokeWidth="2" />
        <rect x="42" y="29" width="5" height="13" rx="2.5" fill="#FFFFFF" opacity=".75" />
      </g>
    </svg>
  );
}
