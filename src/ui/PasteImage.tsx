// A "Paste image" button beside each upload: it takes an image from the clipboard where the browser
// lets the page read it; otherwise it asks for Ctrl+V (⌘V) and takes the image from that paste.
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

export function PasteImage({ onFile, label }: { onFile: (f: File) => void; label?: string }) {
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
      {state === "waiting" && <span className="sub-note paste-note" role="status">{t("up.pasteNow")}</span>}
      {state === "none" && <span className="sub-note paste-note err" role="status">{t("up.noImage")}</span>}
    </>
  );
}
