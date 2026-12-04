import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

/**
 * The part of the screen the on-screen keyboard leaves free, plus whether the keyboard is up.
 * iPhones don't shrink the page for the keyboard (they shrink only the visible area), so pop-ups size themselves to this.
 */
export function useVisibleArea() {
  const read = () => {
    const v = window.visualViewport;
    return v ? { top: v.offsetTop, height: v.height } : { top: 0, height: window.innerHeight };
  };
  const [area, setArea] = useState(read);
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const update = () => setArea(read());
    v.addEventListener("resize", update);
    v.addEventListener("scroll", update);
    return () => { v.removeEventListener("resize", update); v.removeEventListener("scroll", update); };
  }, []);
  // The keyboard is up when the visible area is well short of the tallest it's been
  // (iPhones keep the page height and shrink the visible area; Android shrinks both)
  const tallest = useRef(Math.max(window.innerHeight, area.height));
  tallest.current = Math.max(tallest.current, area.height);
  return { ...area, keyboard: area.height < tallest.current * 0.8 };
}

/** Stop the page behind a pop-up from scrolling while it's open */
export function useLockedPage() {
  useEffect(() => {
    const html = document.documentElement, body = document.body;
    const before = [html.style.overflow, body.style.overflow];
    html.style.overflow = "hidden"; body.style.overflow = "hidden";
    return () => { html.style.overflow = before[0]; body.style.overflow = before[1]; };
  }, []);
}

/** Once the keyboard has opened, bring the focused field (or the form it's in) into view */
export function revealOnFocus(e: { target: EventTarget }) {
  const el = e.target as HTMLElement;
  if (!/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
  const box = el.closest("form") ?? el;
  window.setTimeout(() => box.scrollIntoView({ block: box === el ? "nearest" : "start", behavior: "smooth" }), 320);
}

/**
 * Pop-ups vanish the moment they close (whichever way: ×, the scrim, Escape, a confirm button), so there is
 * nothing left to animate. This keeps a still copy of the pop-up on screen for a moment and slides it down,
 * the reverse of the slide up. The copy is inert: no clicks, hidden from screen readers.
 * Mark the panel with `sheet-panel` and the dimmed backdrop with `sheet-scrim`.
 */
export function useSlideDownOnClose(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    return () => {
      if (!node.isConnected || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      // Copy it now, while it's still on screen: where it was scrolled to and what was typed
      const copy = node.cloneNode(true) as HTMLElement;
      const from = [...node.querySelectorAll<HTMLElement>("*")];
      const kept = from.map((el) => ({ top: el.scrollTop, value: el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : null }));
      // Only play it if the pop-up really went (development mode re-runs effects without removing anything)
      queueMicrotask(() => {
        if (node.isConnected) return;
        copy.setAttribute("aria-hidden", "true");
        copy.removeAttribute("role");
        copy.querySelectorAll("[role=dialog]").forEach((e) => e.removeAttribute("role"));
        copy.classList.add("sheet-leaving");
        copy.style.pointerEvents = "none";
        copy.style.zIndex = "39"; // under a pop-up that opens straight after (Hold → Swap)
        document.body.appendChild(copy);
        copy.querySelectorAll<HTMLElement>("*").forEach((c, i) => {
          const k = kept[i];
          if (!k) return;
          if (k.top) c.scrollTop = k.top;
          if (k.value !== null) (c as HTMLInputElement).value = k.value;
        });
        window.setTimeout(() => copy.remove(), 300);
      });
    };
  }, [ref]);
}
