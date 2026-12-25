// The apps' update prompt (Electron desktop and Android; the website never shows it). On start it
// asks GitHub for the latest release (state/update.ts). Nothing shows unless there is a newer
// version with a file for this platform; then the user chooses to update or stay on this version.
import { Logo } from "./Logo.tsx";
import { useEffect, useState } from "react";
import { checkForUpdate, type HostInfo, type UpdateOffer } from "../state/update.ts";
import { fmt, t } from "../i18n/core.ts";
import { useTheme } from "../state/prefs.ts";
import { wizKind } from "./Wizard.tsx";
import { NOTES_EVENT, notesOpen } from "./ReleaseNotes.tsx";

type Progress = (pct: number) => void;
interface Host {
  info(): Promise<HostInfo>;
  /** download and install; "manual" when this install can't replace itself (open the page instead) */
  install(o: UpdateOffer, onProgress: Progress): Promise<"ok" | "manual" | "permission">;
  openPage(url: string): void;
}

interface EaUpdateBridge {
  appInfo?: () => Promise<HostInfo>;
  update?: (url: string, name: string) => Promise<string>;
  setOnUpdateProgress?: (fn: Progress) => void;
}
interface CapUpdater {
  info(): Promise<{ version: string }>;
  install(o: { url: string; name: string }): Promise<{ status: string }>;
  addListener?(ev: string, fn: (e: { pct: number }) => void): Promise<{ remove: () => void }> | { remove: () => void };
}
type CapWindow = { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { Updater?: CapUpdater } } };

/** the app this page is running in, if it is one that can update itself */
function host(): Host | null {
  if (typeof window === "undefined") return null;
  const ea = (window as unknown as { eaWindow?: EaUpdateBridge }).eaWindow;
  if (ea?.appInfo && ea.update) {
    return {
      info: ea.appInfo,
      install: async (o, onProgress) => {
        ea.setOnUpdateProgress?.(onProgress);
        const r = await ea.update!(o.url, o.name);
        if (r === "manual") return "manual";
        if (r !== "ok") throw new Error(r);
        return "ok";
      },
      openPage: (url) => window.open(url, "_blank"),
    };
  }
  const cap = (window as unknown as CapWindow).Capacitor;
  const up = cap?.isNativePlatform?.() ? cap.Plugins?.Updater : undefined;
  if (up) {
    return {
      info: async () => ({ version: (await up.info()).version, platform: "android" }),
      install: async (o, onProgress) => {
        const l = await up.addListener?.("progress", (e) => onProgress(e.pct));
        try {
          const r = await up.install({ url: o.url, name: o.name });
          return r.status === "permission" ? "permission" : "ok";
        } finally {
          l?.remove();
        }
      },
      // a link off the app opens in the system browser
      openPage: (url) => window.location.assign(url),
    };
  }
  return null;
}

export function UpdatePrompt() {
  const [offer, setOffer] = useState<UpdateOffer | null>(null);
  const [state, setState] = useState<"ask" | "loading" | "installing" | "failed" | "permission">("ask");
  const [pct, setPct] = useState(0);
  const h = host();
  const [waits, setWaits] = useState(false);
  useEffect(() => {
    const look = () => setWaits(notesOpen());
    window.addEventListener(NOTES_EVENT, look);
    return () => window.removeEventListener(NOTES_EVENT, look);
  }, []);
  // the prompt is a small window in the theme's own system style (the Set up window's frames)
  const kind = wizKind(useTheme().id);

  useEffect(() => {
    if (!h) return;
    let gone = false;
    // a moment after start, so the first paint isn't held up
    const timer = window.setTimeout(() => {
      h.info()
        .then((info) => checkForUpdate(info))
        .then((o) => {
          if (gone || !o) return;
          setWaits(notesOpen());
          setOffer(o);
        })
        .catch(() => {
          /* offline or rate-limited: say nothing */
        });
    }, 1500);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!h || !offer || waits) return null;
  const update = async () => {
    setState("loading");
    setPct(0);
    try {
      const r = await h.install(offer, (p) => {
        setPct(p);
        if (p >= 100) setState("installing");
      });
      if (r === "manual") {
        h.openPage(offer.page);
        setOffer(null);
      } else if (r === "permission") setState("permission");
      else setState("installing");
    } catch {
      setState("failed");
    }
  };
  const busy = state === "loading" || state === "installing";
  return (
    <div className={`wiz-back up-back wk-${kind}`}>
      <div className={`wiz up-wiz wk-${kind}`} role="alertdialog" aria-modal="true" aria-labelledby="up-title" aria-describedby="up-body">
        <div className="wiz-titlebar">
          <Logo size={16} className="wiz-mark" />
          <span id="wiz-title">{t("app.title")}</span>
          <button type="button" className="wiz-x" aria-label={t("chrome.close")} disabled={state === "installing"} onClick={() => setOffer(null)} />
        </div>
        <div className="wiz-frame">
          <div className="wiz-page">
            <header className="wiz-head">
              <h2 id="up-title">{t("up.title")}</h2>
              <p id="up-body">{t("up.body", { new: offer.version, cur: offer.current })}</p>
            </header>
            {state !== "ask" && (
              <div className="wiz-body up-status">
                {state === "loading" && (
                  <p role="status">
                    {t("up.downloading", { pct: `${fmt(Math.round(pct))}%` })}
                    {/* a bar dressed by each theme's frame (themes-wizard.css); a text bar in the console theme */}
                    <span className="up-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={t("up.title")}>
                      <span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
                    </span>
                    <span className="up-tbar" aria-hidden="true">
                      [{"█".repeat(Math.round(pct / 100 * 30))}{"░".repeat(30 - Math.round(pct / 100 * 30))}]
                    </span>
                  </p>
                )}
                {state === "installing" && <p role="status">{t("up.installing")}</p>}
                {state === "failed" && <p role="alert">{t("up.failed")}</p>}
                {state === "permission" && <p role="alert">{t("up.permission")}</p>}
              </div>
            )}
          </div>
        </div>
        <div className="wiz-cmd">
          {state === "failed" ? (
            <button type="button" className="wiz-btn default" onClick={() => h.openPage(offer.page)}>
              {t("up.page")}
            </button>
          ) : (
            <button type="button" className="wiz-btn default up-go" disabled={busy} onClick={update}>
              {t("up.update")}
            </button>
          )}
          <button type="button" className="wiz-btn wiz-cancel" disabled={state === "installing"} onClick={() => setOffer(null)}>
            {t("up.later")}
          </button>
        </div>
      </div>
    </div>
  );
}
