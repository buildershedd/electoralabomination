// A "Paste image" button beside each upload: it takes an image from the clipboard where the browser
// lets the page read it; otherwise it asks for Ctrl+V (⌘V) and takes the image from that paste. Beside it,
// "Search Google" opens Google Images in a window of its own (the desktop app: in the browser), to copy one from.
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n/core.ts";

/** the first image in a paste, as a file */
function imageOf(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const f of Array.from(data.files ?? [])) if (f.type.startsWith("image/")) return f;
  for (const it of Array.from(data.items ?? [])) {
    if (it.kind === "file" && it.type.startsWith("image/")) {
      const f = it.getAsFile();
      if (f) return f;
    }
  }
  return null;
}

/** Google Images for these words, in a small window (Google doesn't let itself be shown inside another page) */
function searchImages(words: string) {
  const [w, h] = [Math.min(1000, screen.availWidth), Math.min(760, screen.availHeight)];
  const at = `left=${Math.max(0, Math.round((screen.availWidth - w) / 2))},top=${Math.max(0, Math.round((screen.availHeight - h) / 2))}`;
  window.open(`https://www.google.com/search?udm=2&q=${encodeURIComponent(words)}`, "_blank", `popup,width=${w},height=${h},${at},noopener,noreferrer`);
}

/** `search`: what the picture is of, for the search */
export function PasteImage({ onFile, label, search }: { onFile: (f: File) => void; label?: string; search: string }) {
  const [state, setState] = useState<"" | "waiting" | "none">("");
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  // wait (a little while) for the person to paste
  const listen = () => {
    stop.current?.();
    setState("waiting");
    const onPaste = (e: ClipboardEvent) => {
      const f = imageOf(e.clipboardData);
      e.preventDefault();
      done();
      if (f) {
        setState("");
        onFile(f);
      } else setState("none");
    };
    const timer = setTimeout(() => (done(), setState("")), 15000);
    const done = () => {
      clearTimeout(timer);
      document.removeEventListener("paste", onPaste, true);
      stop.current = null;
    };
    document.addEventListener("paste", onPaste, true);
    stop.current = done;
  };

  const click = async () => {
    const cb = navigator.clipboard as Clipboard & { read?: () => Promise<ClipboardItem[]> };
    if (cb?.read) {
      try {
        for (const item of await cb.read()) {
          const type = item.types.find((x) => x.startsWith("image/"));
          if (type) {
            const blob = await item.getType(type);
            setState("");
            onFile(new File([blob], `pasted.${type.split("/")[1] ?? "png"}`, { type }));
            return;
          }
        }
        setState("none");
        return;
      } catch {
        /* not allowed here: fall back to a paste */
      }
    }
    listen();
  };

  return (
    <>
      <button
        type="button"
        className="chip paste-chip"
        onClick={() => void click()}
        onPaste={(e: { clipboardData: DataTransfer | null; preventDefault(): void }) => {
          // pasting straight onto the focused button works too
          const f = imageOf(e.clipboardData);
          if (f) {
            e.preventDefault();
            stop.current?.();
            setState("");
            onFile(f);
          }
        }}
        aria-label={label ? `${t("up.paste")}: ${label}` : undefined}
      >
        {t("up.paste")}
      </button>
      <button type="button" className="chip paste-chip" onClick={() => searchImages(search)} aria-label={label ? `${t("up.google")}: ${label}` : undefined}>
        {t("up.google")}
      </button>
      {state === "waiting" && <span className="sub-note paste-note" role="status">{t("up.pasteNow")}</span>}
      {state === "none" && <span className="sub-note paste-note err" role="status">{t("up.noImage")}</span>}
    </>
  );
}
