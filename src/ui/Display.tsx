// The masthead's display controls: the settings panel switch, Resimulate, language, theme,
// dark mode and sounds. Aero shows them on its ribbon's View tab instead.
import { useEffect, useState } from "react";
import { resimulate } from "../state/store.ts";
import { LANGS, t, type Lang } from "../i18n/core.ts";
import { getPrefs, setDark, setPrefs, usePrefs, useTheme } from "../state/prefs.ts";
import { customPicks, hasDarkMode, THEME_PICKS, type ThemePick } from "../theme/themes.ts";
import { exportStyle, onStyles, pickStyleFile, removeStyle, setStyleMessage, themeName, useStyleMessage } from "../theme/elabstyle.ts";
import { canDetectGtk, pickGtkTheme, useSystemGtk } from "../theme/gtk.ts";
import { setSound } from "./tty/keys.ts";
import { uiSound, useUiSound } from "./uiSound.ts";
import { openWizard } from "./Wizard.tsx";

/** Show or hide the settings panel. */
export const togglePanel = () => setPrefs({ panel: !getPrefs().panel });

/** Language and theme pickers in the masthead, with the panel switch and Resimulate. */
export function Display() {
  const prefs = usePrefs();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(false), 1800);
    return () => clearTimeout(id);
  }, [done]);
  return (
    <div className="display">
      <div className="view-btns">
        <button type="button" className="panel-btn" aria-controls="ballot" aria-expanded={prefs.panel} onClick={togglePanel}>
          {t(prefs.panel ? "view.hide" : "view.show")}
        </button>
        <button
          type="button"
          className="resim-btn"
          title={t("view.resimTitle")}
          onClick={() => {
            resimulate();
            setDone(true);
          }}
        >
          {t(done ? "view.resimDone" : "view.resim")}
        </button>
        <span className="sr-only" aria-live="polite">{done ? t("view.resimDone") : ""}</span>
        <button type="button" className="setup-btn" title={t("wiz.open")} onClick={openWizard}>{t("wiz.open")}</button>
      </div>
      <LangPick />
      <ScriptToggles />
      <ThemePickSelect />
      <DarkToggle />
      <SoundToggle />
    </div>
  );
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
