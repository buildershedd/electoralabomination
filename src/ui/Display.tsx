// The masthead's display controls: the settings panel switch, Resimulate, language, theme,
// dark mode and sounds. Aero shows them on its ribbon's View tab instead; the systems with an app bar
// or a toolbar show the first three as its buttons and the rest behind its last one.
import { useEffect, useRef, useState } from "react";
import { resimulate } from "../state/store.ts";
import { LANGS, t, type Lang } from "../i18n/core.ts";
import { setDark, setPrefs, usePrefs, useTheme } from "../state/prefs.ts";
import { customPicks, hasDarkMode, THEME_PICKS, type ThemePick } from "../theme/themes.ts";
import { exportStyle, onStyles, pickStyleFile, removeStyle, setStyleMessage, themeName, useStyleMessage } from "../theme/elabstyle.ts";
import { canDetectGtk, pickGtkTheme, useSystemGtk } from "../theme/gtk.ts";
import { setSound } from "./tty/keys.ts";
import { setDrawer, togglePanel, useDrawer } from "../state/drawer.ts";
import { Ico } from "./Ico.tsx";
import { within } from "./selectPopup.ts";
import { uiSound, useUiSound } from "./uiSound.ts";
import { openWizard } from "./Wizard.tsx";

/** the families whose commands sit in an app bar or a toolbar (themes-bars.css and each one's own file) */
const BAR = new Set(["material", "marshmallow", "holo", "fluent", "metro", "glass", "aqua", "carbon"]);
export const hasBar = (themeId: string) => BAR.has(themeId.replace(/-(dark|light)$/, ""));

/** GNOME's and KDE's own bars keep the app's options in one menu; their commands stay named buttons */
export const hasMenu = (themeId: string) => /^(adwaita|breeze)(-|$)/.test(themeId);

/** the bar's last button: language, theme, dark mode and sounds in a menu of the system's own */
export function MoreMenu({ sounds = true, setup = false }: { sounds?: boolean; setup?: boolean }) {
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
            <button type="button" className="omenu-act" onClick={() => (setOpen(false), openWizard())}>
              <Ico n="setup" /><span>{t("wiz.open")}</span>
            </button>
          )}
          <LangPick />
          <ScriptToggles />
          <ThemePickSelect />
          <DarkToggle />
          {sounds && <SoundToggle />}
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
  const menu = hasMenu(id);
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
        {bar && part !== "pane" && part !== "tools" && <MoreMenu setup />}
      </div>
      {menu && <MoreMenu />}
      {!bar && !menu && (
        <>
          <LangPick />
          <ScriptToggles />
          <ThemePickSelect />
          <DarkToggle />
          <SoundToggle />
        </>
      )}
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

/** Dark mode: on or off by hand, for themes that come in both */
export function DarkToggle() {
  const prefs = usePrefs();
  const th = useTheme();
  const can = hasDarkMode(prefs.theme);
  return (
    <label className={`dark-toggle${can ? "" : " off"}`} title={can ? undefined : t("disp.darkNone")}>
      <input type="checkbox" role="switch" checked={th.dark} disabled={!can} onChange={(e) => setDark(e.target.checked)} />
      <span>{t("disp.dark")}</span>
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

/** the theme picker; `bare` drops its visible label */
export function ThemePickSelect({ bare = false }: { bare?: boolean }) {
  const prefs = usePrefs();
  const th = useTheme();
  const msg = useStyleMessage();
  const [, bump] = useState(0);
  useEffect(() => onStyles(() => bump((n) => n + 1)), []);
  const files = customPicks();
  const pick = (v: string) => {
    if (v === "__load") void pickStyleFile((p) => setPrefs({ theme: p })).then((m) => m && setStyleMessage(m));
    else if (v === "__gtk") void useSystemGtk((p) => setPrefs({ theme: p }), (id) => setPrefs({ theme: id })).then(setStyleMessage);
    else if (v === "__gtkdir" || v === "__gtkcss") void pickGtkTheme((p) => setPrefs({ theme: p }), v === "__gtkdir").then((m) => m && setStyleMessage(m));
    else if (v === "__export") exportStyle(th);
    else if (v === "__remove") {
      const name = themeName(th);
      removeStyle(prefs.theme);
      setPrefs({ theme: "auto" });
      setStyleMessage(t("style.removed", { name }));
    } else setPrefs({ theme: v as ThemePick });
  };
  const sel = (
    <select value={prefs.theme} aria-label={bare ? t("disp.theme") : undefined} onChange={(e) => pick(e.target.value)}>
      {THEME_PICKS.map((x) => (
        <option key={x.id} value={x.id}>
          {t(x.label)}
        </option>
      ))}
      {files.length > 0 && (
        <optgroup label={t("style.group")}>
          {files.map((x) => (
            <option key={x.style} value={x.style}>
              {themeName(x)}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label={t("style.file")}>
        <option value="__load">{t("style.load")}</option>
        <option value="__export">{t("style.export")}</option>
        {prefs.theme.startsWith("style:") && <option value="__remove">{t("style.remove")}</option>}
      </optgroup>
      <optgroup label={t("style.gtkGroup")}>
        <option value="__gtk">{canDetectGtk() ? t("style.gtk") : t("style.gtkNoDetect")}</option>
        <option value="__gtkdir">{t("style.gtkFolder")}</option>
        <option value="__gtkcss">{t("style.gtkCss")}</option>
      </optgroup>
    </select>
  );
  const note = msg ? (
    <span className="style-msg" role="status">
      {msg}
    </span>
  ) : null;
  return bare ? (
    <>
      {sel}
      {note}
    </>
  ) : (
    <label>
      <span>{t("disp.theme")}</span>
      {sel}
      {note}
    </label>
  );
}
