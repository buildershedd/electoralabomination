// Terminal theme: the function-key bar along the bottom (clickable, and the real keys work),
// with a help dialog. F1 help, F2 setup, F3 map, F4 results, F5 resimulate, F6 settings panel,
// F8 undo, F9 reset, F10/Esc/q back.
import { useEffect, useState } from "react";
import { getState, resetAll, resimulate, select, undo } from "../state/store.ts";
import { getPrefs, setPrefs } from "../state/prefs.ts";
import { getUi, setUi } from "../state/hover.ts";
import { t, type Key } from "../i18n/core.ts";

const focusFirst = (sel: string) => {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el) return;
  el.scrollIntoView({ block: "start" });
  el.focus({ preventScroll: true });
};

export default function TtyBar() {
  const [help, setHelp] = useState(false);
  const back = () => {
    if (help) return setHelp(false);
    if (getUi().zoomed !== null) return setUi({ zoomed: null });
    if (getState().selected) {
      setUi({ zoomed: null, hover: null });
      select(null);
    }
  };
  const keys: { n: number; label: Key; act: () => void }[] = [
    { n: 1, label: "tty.help", act: () => setHelp((h) => !h) },
    {
      n: 2,
      label: "tty.setup",
      act: () => {
        if (!getPrefs().panel) setPrefs({ panel: true });
        requestAnimationFrame(() => focusFirst(".ballot summary, .ballot input, .ballot button"));
      },
    },
    { n: 3, label: "tty.map", act: () => focusFirst(".mapview button, .map-tools button") },
    { n: 4, label: "tty.results", act: () => focusFirst(".tallysec, .state-page .page-card, .statepanel") },
    { n: 5, label: "tty.resim", act: () => resimulate() },
    { n: 6, label: "tty.panel", act: () => setPrefs({ panel: !getPrefs().panel }) },
    { n: 8, label: "tty.undo", act: () => undo() },
    { n: 9, label: "tty.reset", act: () => resetAll() },
    { n: 10, label: "tty.back", act: back },
  ];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA") && (e.target as HTMLInputElement).type !== "range" && (e.target as HTMLInputElement).type !== "radio" && (e.target as HTMLInputElement).type !== "checkbox";
      const m = /^F(\d+)$/.exec(e.key);
      if (m) {
        const k = keys.find((x) => x.n === Number(m[1]));
        if (k) {
          e.preventDefault();
          k.act();
        }
        return;
      }
      if (e.key === "Escape" || (e.key === "q" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <>
      {help && (
        <div className="tty-dialog" role="dialog" aria-modal="false" aria-labelledby="tty-help-title">
          <b id="tty-help-title">{t("tty.keys")}</b>
          <pre>{t("tty.helpBody")}</pre>
          <button type="button" autoFocus onClick={() => setHelp(false)}>
            {t("tty.ok")}
          </button>
        </div>
      )}
      <nav className="tty-keys" aria-label={t("tty.keys")}>
        {keys.map((k) => (
          <button key={k.n} type="button" onClick={k.act}>
            <span>{k.n}</span>
            {t(k.label)}
          </button>
        ))}
      </nav>
    </>
  );
}
