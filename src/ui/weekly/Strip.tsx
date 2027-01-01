// The main menu's way into Weekly Elections: a strip across the top of every theme's menu, saying what is on
// now. It stands without the server's answer too (offline, or before it comes).
import { useEffect, useState } from "react";
import { getState, openWeekly, useWeeklyOpen, votedIn, type PublicState } from "../../state/weekly.ts";
import { t } from "../../i18n/core.ts";
import { phaseAction, phaseLine } from "./phase.ts";

export function WeeklyStrip() {
  const [state, setState] = useState<PublicState | null>(null);
  // (drawn again when its page closes: a vote may have been cast there)
  const open = useWeeklyOpen();
  useEffect(() => {
    if (open) return;
    let live = true;
    getState().then((s) => live && setState(s), () => {});
    return () => {
      live = false;
    };
  }, [open]);
  return (
    <section className="wk-strip" aria-label={t("wk.title")}>
      <p>
        <strong>{t("wk.title")}</strong>
        <span>{state && phaseLine(state)}</span>
      </p>
      <button type="button" className="btn primary" onClick={openWeekly}>{t(phaseAction(state, !!state && votedIn(state)))}</button>
    </section>
  );
}
