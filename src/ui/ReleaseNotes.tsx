// The first time the site or an app opens on a version, say which version it is and what changed.
// Dismissing stores the version; the next version shows its own notes.
import { Logo } from "./Logo.tsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "../i18n/core.ts";
import { RELEASE_FIXES, RELEASE_SEEN_KEY, RELEASE_VERSION, releaseUnseen } from "../state/release.ts";
import { INTRO_DONE, introPending } from "../state/intro.ts";
import { useTheme } from "../state/prefs.ts";
import { wizKind } from "./Wizard.tsx";

/** the notes are open, or wait for the intro: a newer version's offer waits for them (one dialog at a time) */
export const NOTES_EVENT = "ea:notes";
export const notesOpen = () => introPending() || !!document.getElementById("rel-title");

/** what this version brought, for the pages that show it again (Preferences, Aero's Help) */
export function ReleaseList() {
  return (
    <>
      <h3 className="rel-head">{t("rel.themes")}</h3>
      <ul className="rel-list">{t("rel.notes").split("\n").map((l) => <li key={l}>{l}</li>)}</ul>
      {RELEASE_FIXES && (
        <>
          <h3 className="rel-head">{t("rel.fixes")}</h3>
          <ul className="rel-list">{t("rel.fixed").split("\n").map((l) => <li key={l}>{l}</li>)}</ul>
        </>
      )}
    </>
  );
}

export function ReleaseNotes() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const ok = useRef<HTMLButtonElement>(null);
  const kind = wizKind(useTheme().id);
  useEffect(() => {
    window.dispatchEvent(new Event(NOTES_EVENT));
  }, [open]);

  useEffect(() => {
    const look = () => {
      let seen: string | null = null;
      try {
        seen = localStorage.getItem(RELEASE_SEEN_KEY);
      } catch {
        seen = null;
      }
      if (releaseUnseen(seen)) setOpen(true);
      else window.dispatchEvent(new Event(NOTES_EVENT));
    };
    if (!introPending()) return look();
    window.addEventListener(INTRO_DONE, look, { once: true });
    return () => window.removeEventListener(INTRO_DONE, look);
  }, []);

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(RELEASE_SEEN_KEY, RELEASE_VERSION);
    } catch {
      /* private mode: closed for this load either way */
    }
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    // the window has the keyboard while it is open, and gives it back
    const before = document.activeElement as HTMLElement | null;
    ok.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("button")];
      const i = all.indexOf(document.activeElement as HTMLElement);
      const end = e.shiftKey ? 0 : all.length - 1;
      if (i >= 0 && i !== end) return;
      e.preventDefault();
      all[e.shiftKey ? all.length - 1 : 0].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (before?.isConnected && before !== document.body) before.focus();
    };
  }, [open, dismiss]);

  if (!open) return null;
  return (
    <div className={`wiz-back up-back wk-${kind}`}>
      <div ref={box} className={`wiz up-wiz wk-${kind}`} role="dialog" aria-modal="true" aria-labelledby="rel-title" aria-describedby="rel-body">
        <div className="wiz-titlebar">
          <Logo size={16} className="wiz-mark" />
          <span id="wiz-title">{t("app.title")}</span>
          <button type="button" className="wiz-x" aria-label={t("chrome.close")} onClick={dismiss} />
        </div>
        <div className="wiz-frame">
          <div className="wiz-page">
            <header className="wiz-head">
              <h2 id="rel-title">{t("rel.title")}</h2>
              <p id="rel-body">{t("rel.version", { version: RELEASE_VERSION })}</p>
            </header>
            <div className="wiz-body">
              <ReleaseList />
            </div>
          </div>
        </div>
        <div className="wiz-cmd">
          <button ref={ok} type="button" className="wiz-btn default" onClick={dismiss}>
            {t("rel.ok")}
          </button>
        </div>
      </div>
    </div>
  );
}
