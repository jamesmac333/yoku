import { useEffect, useRef, useState } from "react";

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
