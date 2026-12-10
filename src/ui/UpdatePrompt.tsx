// The apps' update prompt (Electron desktop and Android; the website never shows it). On start it
// asks GitHub for the latest release (state/update.ts). Nothing shows unless there is a newer
// version with a file for this platform; then the user chooses to update or stay on this version.
import { useEffect, useState } from "react";
import { checkForUpdate, type HostInfo, type UpdateOffer } from "../state/update.ts";
import { fmt, t } from "../i18n/core.ts";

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

  useEffect(() => {
    if (!h) return;
    let gone = false;
    // a moment after start, so the first paint isn't held up
    const timer = window.setTimeout(() => {
      h.info()
        .then((info) => checkForUpdate(info))
        .then((o) => {
          if (!gone && o) setOffer(o);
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

  if (!h || !offer) return null;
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
    <div className="ib-root up-root" role="dialog" aria-modal="true" aria-labelledby="up-title">
      <div className="ib-panel up-panel">
        <h2 id="up-title">{t("up.title")}</h2>
        <p>{t("up.body", { new: offer.version, cur: offer.current })}</p>
        {state === "loading" && (
          <p role="status">
            {t("up.downloading", { pct: `${fmt(Math.round(pct))}%` })}
            <progress max={100} value={pct} />
          </p>
        )}
        {state === "installing" && <p role="status">{t("up.installing")}</p>}
        {state === "failed" && <p role="alert">{t("up.failed")}</p>}
        {state === "permission" && <p role="alert">{t("up.permission")}</p>}
        <div className="up-actions">
          {state === "failed" ? (
            <button type="button" className="ib-btn" onClick={() => h.openPage(offer.page)}>
              {t("up.page")}
            </button>
          ) : (
            <button type="button" className="ib-btn up-go" disabled={busy} onClick={update}>
              {t("up.update")}
            </button>
          )}
          <button type="button" className="ib-btn" disabled={state === "installing"} onClick={() => setOffer(null)}>
            {t("up.later")}
          </button>
        </div>
      </div>
    </div>
  );
}
