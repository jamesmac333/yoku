import { useEffect, useRef, type ReactNode } from "react";
import { revealOnFocus, useLockedPage, useSlideDownOnClose, useVisibleArea } from "./viewport.ts";

/** A bottom sheet over a dimmed screen. Closes on the scrim, Escape, or its own buttons. Stays above the on-screen keyboard. */
/** `bare` drops the padding, white background and handle, for pop-ups that draw their own (the shop's till) */
export function Sheet({ title, onClose, children, tall, bare }: { title: string; onClose: () => void; children: ReactNode; tall?: boolean; bare?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const outer = useRef<HTMLDivElement>(null);
  useSlideDownOnClose(outer);
  const area = useVisibleArea();
  useLockedPage();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [onClose]);
  // With the keyboard up the sheet can use nearly all the space left; otherwise it leaves some of the screen showing
  const maxHeight = area.keyboard ? area.height - 8 : Math.round(area.height * (tall ? 0.88 : 0.8));
  return (
    <div ref={outer} className="fixed inset-x-0 z-40 flex items-end justify-center sm:items-center" style={{ top: area.top, height: area.height }}>
      <div className="sheet-scrim fade-in absolute inset-0 bg-[rgba(30,27,46,0.38)]" onClick={onClose} aria-hidden="true" />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onFocus={revealOnFocus} style={{ maxHeight }}
        className={`sheet-panel sheet-in relative flex w-full max-w-[480px] touch-pan-y flex-col overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-[28px] outline-none shadow-[0_-10px_30px_rgba(30,27,46,0.12)] sm:rounded-[28px] ${bare ? "" : `gap-4 bg-white px-5 pt-3 ${area.keyboard ? "pb-4" : "pb-8"}`}`}>
        {!bare && <span aria-hidden="true" className="h-[5px] w-10 flex-none self-center rounded-[3px] bg-[#D9D6E2] sm:hidden" />}
        {children}
      </div>
    </div>
  );
}
