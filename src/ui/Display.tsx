// The masthead's controls: the settings panel switch, Resimulate, Set up and Preferences (Preferences.tsx has
// everything that isn't about the election). Aero has them on its ribbon's View tab instead; the systems with an app
// bar or a toolbar show the first three as its buttons and Preferences behind its last one.
import { useEffect, useRef, useState } from "react";
import { resimulate } from "../state/store.ts";
import { LANGS, t, type Lang } from "../i18n/core.ts";
import { setPrefs, usePrefs, useTheme } from "../state/prefs.ts";
import { setSound } from "./tty/keys.ts";
import { setDrawer, togglePanel, useDrawer } from "../state/drawer.ts";
import { Ico } from "./Ico.tsx";
import { within } from "./selectPopup.ts";
import { uiSound, useUiSound } from "./uiSound.ts";
import { openWizard } from "./Wizard.tsx";
import { openPreferences, PrefsButton } from "./Preferences.tsx";

/** the families whose commands sit in an app bar or a toolbar (themes-bars.css and each one's own file) */
const BAR = new Set(["material", "marshmallow", "holo", "fluent", "metro", "glass", "aqua", "carbon"]);
export const hasBar = (themeId: string) => BAR.has(themeId.replace(/-(dark|light)$/, ""));

/** GNOME's and KDE's own bars keep the app's options in one menu; their commands stay named buttons */
export const hasMenu = (themeId: string) => /^(adwaita|breeze)(-|$)/.test(themeId);

/** the bar's last button: Preferences, and what the bar has no room for, in a menu of the system's own */
export function MoreMenu({ setup = false }: { setup?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!within(box.current, e.target)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className="omenu" ref={box}>
      <button type="button" className="omenu-btn" aria-expanded={open} aria-haspopup="dialog" title={t("ms.options")} onClick={() => setOpen(!open)}>
        <Ico n="more" />
        <span className="vb-t">{t("ms.options")}</span>
      </button>
      {open && (
        <div className="omenu-pop" role="dialog" aria-label={t("ms.options")}>
          {/* an action the bar has no room for goes in its menu, as Android does it */}
          {setup && (
            <button type="button" className="omenu-act omenu-setup" onClick={() => (setOpen(false), openWizard())}>
              <Ico n="setup" /><span>{t("wiz.open")}</span>
            </button>
          )}
          <button type="button" className="omenu-act" onClick={() => (setOpen(false), openPreferences())}>
            <Ico n="more" /><span>{t("prefs.title")}</span>
          </button>
        </div>
      )}
    </div>
  );
}

/** Language and theme pickers in the masthead, with the panel switch and Resimulate. Fluent splits them
 *  as Windows does: the settings pane's button in the title bar ("pane"), the commands over the page. Aqua as
 *  Mac OS X did: the options a menu of the menu bar ("menu"), the rest the window's toolbar ("tools"). */
export function Display({ part }: { part?: "pane" | "commands" | "tools" | "menu" }) {
  const prefs = usePrefs();
  const id = useTheme().id;
  const bar = hasBar(id);
  const drawer = useDrawer();
  const shown = drawer ?? prefs.panel;
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(false), 1800);
    return () => clearTimeout(id);
  }, [done]);
  return (
    <div className={`display${bar ? " bar" : ""}${part ? ` ${part}` : ""}`}>
      <div className="view-btns">
        {part !== "commands" && part !== "menu" && (
          <button type="button" className="panel-btn" aria-controls="ballot" aria-expanded={shown} title={bar ? t(shown ? "view.hide" : "view.show") : undefined} onClick={drawer === null ? togglePanel : () => setDrawer(!drawer)}>
            <Ico n="panel" /><span className="vb-t">{t(shown ? "view.hide" : "view.show")}</span>
          </button>
        )}
        {part !== "pane" && part !== "menu" && (
          <>
            <button
              type="button"
              className="resim-btn"
              title={t("view.resimTitle")}
              onClick={() => {
                resimulate();
                setDone(true);
              }}
            >
              <Ico n="resim" /><span className="vb-t">{t(done ? "view.resimDone" : "view.resim")}</span>
            </button>
            <span className="sr-only" aria-live="polite">{done ? t("view.resimDone") : ""}</span>
            <button type="button" className="setup-btn" title={t("wiz.open")} onClick={openWizard}><Ico n="setup" /><span className="vb-t">{t("wiz.open")}</span></button>
          </>
        )}
        {!bar && !hasMenu(id) && <PrefsButton />}
        {bar && part !== "pane" && part !== "tools" && <MoreMenu setup />}
      </div>
      {/* GNOME and KDE: at the far end of the header bar, as on the main menu */}
      {!bar && hasMenu(id) && <MoreMenu />}
    </div>
  );
}

/** Mac OS X's window toolbar, icons over their names; the lozenge at the end of the title bar puts it away. */
export function AquaTools() {
  const [shut, setShut] = useState(false);
  return (
    <div className={shut ? "aq-tools shut" : "aq-tools"}>
      <button type="button" className="aq-pill" aria-expanded={!shut} aria-label={t("aqua.toolbar")} title={t("aqua.toolbar")} onClick={() => setShut(!shut)} />
      {!shut && <Display part="tools" />}
    </div>
  );
}

/** The menu bar's clock. */
export function MenuClock() {
  const lang = usePrefs().lang;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(id);
  }, []);
  let text: string;
  try {
    text = now.toLocaleString(lang, { weekday: "short", hour: "numeric", minute: "2-digit" });
  } catch {
    text = now.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
  }
  return <time className="aq-clock">{text}</time>;
}

/** Sounds: the theme's clicks, and the Terminal keyboard. Off stays off. */
export function SoundToggle() {
  const on = useUiSound();
  return (
    <label className="dark-toggle" data-nosound>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => {
          setSound(e.target.checked);
          if (e.target.checked) uiSound("click");
        }}
      />
      <span>{t("disp.sound")}</span>
    </label>
  );
}

/** the language picker; `bare` drops its visible label (a ribbon group names it) */
export function LangPick({ bare = false }: { bare?: boolean }) {
  const prefs = usePrefs();
  const sel = (
    <select value={prefs.lang} aria-label={bare ? t("disp.language") : undefined} onChange={(e) => setPrefs({ lang: e.target.value as Lang })}>
      {LANGS.map((l) => (
        <option key={l.id} value={l.id} lang={l.id === "oe" ? "ang" : l.id}>
          {l.name}
        </option>
      ))}
    </select>
  );
  return bare ? sel : (
    <label>
      <span>{t("disp.language")}</span>
      {sel}
    </label>
  );
}

/** Switches that belong to one language: Pinyin and Chinese numerals, or Latin inscription spelling and Roman numerals. */
export function ScriptToggles() {
  const prefs = usePrefs();
  if (prefs.lang === "zh") {
    return (
      <>
        <label className="dark-toggle">
          <input type="checkbox" role="switch" checked={prefs.pinyin} onChange={(e) => setPrefs({ pinyin: e.target.checked })} />
          <span>{t("disp.pinyin")}</span>
        </label>
        <label className="dark-toggle">
          <input type="checkbox" role="switch" checked={prefs.zhNum} onChange={(e) => setPrefs({ zhNum: e.target.checked })} />
          <span>{t("disp.zhNum")}</span>
        </label>
      </>
    );
  }
  if (prefs.lang === "la") {
    return (
      <>
        <label className="dark-toggle">
          <input type="checkbox" role="switch" checked={prefs.inscription} onChange={(e) => setPrefs({ inscription: e.target.checked })} />
          <span>{t("disp.latinSpell")}</span>
        </label>
        <label className="dark-toggle">
          <input type="checkbox" role="switch" checked={prefs.roman} onChange={(e) => setPrefs({ roman: e.target.checked })} />
          <span>{t("disp.romanNum")}</span>
        </label>
      </>
    );
  }
  return null;
}
