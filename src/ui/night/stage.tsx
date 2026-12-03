// The 1920×1080 picture, scaled to fit its box and centred (letterboxed): always 16:9.
import { createContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { t } from "../../i18n/core.ts";

export const W = 1920;
export const H = 1080;
export const StageScale = createContext(1);

export function Stage({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setK(Math.max(0.05, Math.min(el.clientWidth / W, el.clientHeight / H)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="nb-box" ref={box}>
      <div className="nb-stage" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${k})` }} aria-label={t("nb.stage")} role="img">
        <StageScale.Provider value={k}>{children}</StageScale.Provider>
      </div>
    </div>
  );
}
