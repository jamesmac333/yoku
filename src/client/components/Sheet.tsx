import { useEffect, useRef, type ReactNode } from "react";

/** A bottom sheet over a dimmed screen. Closes on the scrim, Escape, or its own buttons. */
export function Sheet({ title, onClose, children, tall }: { title: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center">
      <div className="fade-in absolute inset-0 bg-[rgba(30,27,46,0.38)]" onClick={onClose} aria-hidden="true" />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={`sheet-in relative flex w-full max-w-[480px] flex-col gap-4 overflow-y-auto rounded-t-[28px] bg-white px-5 pb-8 pt-3 outline-none shadow-[0_-10px_30px_rgba(30,27,46,0.12)] sm:rounded-[28px] ${tall ? "max-h-[88vh]" : "max-h-[80vh]"}`}>
        <span aria-hidden="true" className="h-[5px] w-10 self-center rounded-[3px] bg-[#D9D6E2] sm:hidden" />
        {children}
      </div>
    </div>
  );
}
