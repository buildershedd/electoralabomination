// In Aero, an editor opens in its own Windows 7 window that floats over the page: drag it by the
// title bar, close it with the red button or Escape. In every other theme the editor stays inline.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTheme } from "../state/prefs.ts";
import { t } from "../i18n/core.ts";

let stack = 0;
/** where the next window opens, so a second one doesn't land exactly on the first */
let cascade = 0;

/**
 * A block of settings that Aero moves out of the ribbon into its own window, opened by a ribbon
 * button (used for the sliders). Other themes show the block where it is.
 */
export function WinSection({ label, title, icon, winIcon = "sliders16", small, fallback, children }: { label: string; title?: string; icon?: ReactNode; winIcon?: string; small?: boolean; fallback?: ReactNode; children: ReactNode }) {
  const th = useTheme();
  const [open, setOpen] = useState(false);
  if (th.id !== "aero") return <>{fallback ?? children}</>;
  return (
    <>
      <button type="button" className={small ? "rib-small win-launch" : "rib-large win-launch"} aria-expanded={open} onClick={() => setOpen(!open)}>
        {icon}
        <span>{label}</span>
      </button>
      {open && (
        <FloatingWindow title={title ?? label} icon={winIcon} onClose={() => setOpen(false)}>
          <div className="editor win-section">
            {children}
            <div className="ed-actions">
              <button type="button" onClick={() => setOpen(false)}>
                {t("ed.done")}
              </button>
            </div>
          </div>
        </FloatingWindow>
      )}
    </>
  );
}

/** `icon`: the title bar's, a name in public/icons/aero.css */
export function PopWindow({ title, icon, onClose, children }: { title: string; icon: string; onClose: () => void; children: ReactNode }) {
  const th = useTheme();
  if (th.id !== "aero") return <>{children}</>;
  return (
    <FloatingWindow title={title} icon={icon} onClose={onClose}>
      {children}
    </FloatingWindow>
  );
}

function FloatingWindow({ title, icon, onClose, children }: { title: string; icon: string; onClose: () => void; children: ReactNode }) {
  const win = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [z, setZ] = useState(() => ++stack);
  const titleId = useRef(`pw-${Math.random().toString(36).slice(2, 8)}`).current;
  const back = useRef<HTMLElement | null>(null);

  // open near the middle of the screen, a little down and right of the last one
  useLayoutEffect(() => {
    back.current = document.activeElement as HTMLElement | null;
    const el = win.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const off = (cascade++ % 6) * 26;
    setPos({
      x: Math.max(8, Math.min(window.innerWidth - w - 8, (window.innerWidth - w) / 2 + off)),
      y: Math.max(8, Math.min(window.innerHeight - Math.min(h, window.innerHeight - 16) - 8, window.innerHeight * 0.12 + off)),
    });
    return () => {
      cascade = Math.max(0, cascade - 1);
      back.current?.focus?.({ preventScroll: true });
    };
  }, []);

  // focus the first field once the window is placed (a hidden window can't take focus)
  const placed = pos !== null;
  useEffect(() => {
    if (placed) win.current?.querySelector<HTMLElement>("input, select, button:not(.pw-close)")?.focus({ preventScroll: true });
  }, [placed]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && win.current?.contains(document.activeElement)) onClose();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);

  const startDrag = (e: { target: EventTarget | null; clientX: number; clientY: number; preventDefault(): void }) => {
    if ((e.target as HTMLElement).closest("button") || !pos) return;
    e.preventDefault();
    setZ(++stack);
    const el = win.current!;
    const dx = e.clientX - pos.x;
    const dy = e.clientY - pos.y;
    el.classList.add("dragging");
    const move = (ev: PointerEvent) => {
      const w = el.offsetWidth;
      setPos({
        x: Math.max(40 - w, Math.min(window.innerWidth - 40, ev.clientX - dx)),
        y: Math.max(0, Math.min(window.innerHeight - 30, ev.clientY - dy)),
      });
    };
    const up = () => {
      el.classList.remove("dragging");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // arrow keys on the title bar move the window too
  const nudge = (e: { key: string; shiftKey: boolean; preventDefault(): void }) => {
    if (!pos) return;
    const step = e.shiftKey ? 40 : 10;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const d = moves[e.key];
    if (!d) return;
    e.preventDefault();
    setPos({ x: pos.x + d[0], y: Math.max(0, pos.y + d[1]) });
  };

  return createPortal(
    <div
      ref={win}
      className="popwin"
      role="dialog"
      aria-labelledby={titleId}
      style={{ left: pos?.x ?? 0, top: pos?.y ?? 0, zIndex: 1000 + z, visibility: pos ? "visible" : "hidden" }}
      onPointerDown={() => setZ(++stack)}
    >
      <div className="pw-title" onPointerDown={startDrag} onKeyDown={nudge} tabIndex={0} aria-label={t("win.move", { title })}>
        <span className="pw-icon" aria-hidden="true" style={{ backgroundImage: `var(--ico-${icon})` }} />
        <span className="pw-text" id={titleId}>
          {title}
        </span>
        <button type="button" className="pw-close" aria-label={t("win.close")} title={t("win.close")} onClick={onClose}>
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="pw-body">{children}</div>
    </div>,
    document.body,
  );
}
