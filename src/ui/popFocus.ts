// A menu or gallery drawn at the end of the page (so the ribbon can't clip it) is out of the Tab order's
// path: focus goes into it when it opens, and back to its button when it is left by keyboard.
import { useEffect, type RefObject } from "react";

const ITEMS = "button:not([disabled]), [href], input, select, [tabindex]:not([tabindex='-1'])";

export function usePopFocus(open: boolean, pop: RefObject<HTMLElement | null>, anchor: RefObject<HTMLElement | null>, close: () => void, first?: string) {
  useEffect(() => {
    const el = pop.current;
    if (!open || !el) return;
    const opener = anchor.current?.querySelector<HTMLElement>("button");
    ((first && el.querySelector<HTMLElement>(first)) || el.querySelector<HTMLElement>(ITEMS))?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        const all = [...el.querySelectorAll<HTMLElement>(ITEMS)];
        if (document.activeElement !== all[e.shiftKey ? 0 : all.length - 1]) return;
      } else if (e.key !== "Escape") return;
      e.preventDefault();
      opener?.focus();
      close();
    };
    el.addEventListener("keydown", key);
    return () => {
      el.removeEventListener("keydown", key);
      // closed with the focus still inside (an item was picked): it goes back to the button
      if (el.contains(document.activeElement) || document.activeElement === document.body) opener?.focus({ preventScroll: true });
    };
  }, [open, pop, anchor, close, first]);
}
