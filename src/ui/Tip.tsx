// A note that isn't needed to use the page. It stays out of sight until the pointer has rested on the text it
// explains for two seconds, or a finger has been held on it (a phone has no hover, so title="" would lose it).
// Screen readers get it as the text's description.
import { createElement, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const HOVER = 2000;
const HOLD = 500;
type Point = { x: number; y: number };
type Pointer = { pointerType: string; clientX: number; clientY: number };

/** `props` go on the element that has the note, `note` anywhere inside or beside it. */
export function useTip(text: string | undefined) {
  const [at, setAt] = useState<Point | null>(null);
  const timer = useRef(0);
  const last = useRef<Point>({ x: 0, y: 0 });
  /** a finger was held here: lifting it is not a click */
  const held = useRef(false);
  const stop = useCallback(() => window.clearTimeout(timer.current), []);
  const shut = useCallback(() => {
    stop();
    setAt(null);
  }, [stop]);
  const wait = (ms: number) => {
    stop();
    timer.current = window.setTimeout(() => {
      held.current = ms === HOLD;
      setAt({ ...last.current });
    }, ms);
  };
  useEffect(() => stop, [stop]);
  useEffect(() => {
    if (!text) shut();
  }, [text, shut]);
  useEffect(() => {
    if (!at) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && shut();
    document.addEventListener("pointerdown", shut);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("pointerdown", shut);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [at, shut]);
  const props = text
    ? {
        "aria-description": text,
        onPointerEnter: (e: Pointer) => {
          last.current = { x: e.clientX, y: e.clientY };
          if (e.pointerType === "mouse") wait(HOVER);
        },
        onPointerMove: (e: Pointer) => {
          const far = Math.hypot(e.clientX - last.current.x, e.clientY - last.current.y) > 12;
          if (e.pointerType === "mouse") last.current = { x: e.clientX, y: e.clientY };
          else if (far) stop();
        },
        onPointerLeave: (e: Pointer) => (e.pointerType === "mouse" ? shut() : stop()),
        onPointerDown: (e: Pointer) => {
          held.current = false;
          last.current = { x: e.clientX, y: e.clientY };
          if (e.pointerType === "mouse") stop();
          else wait(HOLD);
        },
        onPointerUp: stop,
        onPointerCancel: stop,
        // the phone's own menu for a held finger
        onContextMenu: (e: { preventDefault(): void }) => held.current && e.preventDefault(),
        onClickCapture: (e: { preventDefault(): void; stopPropagation(): void }) => {
          if (!held.current) return;
          held.current = false;
          e.preventDefault();
          e.stopPropagation();
        },
      }
    : {};
  return { props, note: at && text ? <Note text={text} at={at} /> : null };
}

function Note({ text, at }: { text: string; at: Point }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Point | null>(null);
  useLayoutEffect(() => {
    if (!box.current) return;
    const { offsetWidth: w, offsetHeight: h } = box.current;
    const under = at.y + 20;
    setPos({ x: Math.max(8, Math.min(window.innerWidth - w - 8, at.x - 20)), y: under + h > window.innerHeight - 8 && at.y - h - 14 > 8 ? at.y - h - 14 : under });
  }, [text, at]);
  return createPortal(
    <div ref={box} role="tooltip" className="note-box" style={{ left: pos?.x ?? 0, top: pos?.y ?? 0, visibility: pos ? "visible" : "hidden" }}>
      {text.split("\n").map((p) => (
        <p key={p}>{p}</p>
      ))}
    </div>,
    // a full-screen window shows only what is inside it
    document.fullscreenElement ?? document.body,
  );
}

/** text with a note */
export function Tip({ text, children }: { text?: string; children: ReactNode }) {
  const tip = useTip(text);
  if (!text) return <>{children}</>;
  return (
    <span className="noted" {...tip.props}>
      {children}
      {tip.note}
    </span>
  );
}

/** a whole button, option or list row with a note: what a second line under its name used to say */
export function Noted({ as = "button", tip: text, className, children, ...rest }: { as?: "button" | "label" | "li"; tip?: string; className?: string; children: ReactNode; [prop: string]: unknown }) {
  const tip = useTip(text);
  return createElement(as, { ...(as === "button" ? { type: "button" } : {}), ...rest, ...tip.props, className: text ? `${className ?? ""} noted`.trim() : className }, children, tip.note);
}
