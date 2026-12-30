// Saving and opening .elabs scenario files: a download in the browser, the Documents folder
// (or the share sheet) in the Android app, a file picker or a drop onto the page to open one.
import { loadScenario, packedSettings } from "../state/store.ts";
import { getPictures, replacePictures } from "../state/pictures.ts";
import { applyNightScenario, nightScenario } from "./night/Night.tsx";
import { decodeElabs, ElabsError, elabsName, encodeElabs, ELABS_EXT, ELABS_MIME } from "../state/elabs.ts";
import { t } from "../i18n/core.ts";

/** What happened, ready to show: a message, and whether it's an error. */
export interface FileResult {
  ok: boolean;
  msg: string;
}

interface CapPlugin {
  [method: string]: (opts: Record<string, unknown>) => Promise<Record<string, unknown>>;
}
type CapWindow = { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: Record<string, CapPlugin | undefined> } };
const cap = () => (typeof window === "undefined" ? undefined : (window as unknown as CapWindow).Capacitor);
const native = () => !!cap()?.isNativePlatform?.();

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Save the current scenario (settings, pictures, election night) as an .elabs file. */
export async function saveScenarioFile(): Promise<FileResult> {
  let bytes: Uint8Array;
  try {
    bytes = await encodeElabs({ settings: packedSettings(), pictures: getPictures(), night: nightScenario() });
  } catch {
    return { ok: false, msg: t("file.saveFail") };
  }
  const name = elabsName();
  if (native()) {
    const fs = cap()?.Plugins?.Filesystem;
    const share = cap()?.Plugins?.Share;
    const saveAs = cap()?.Plugins?.SaveFile;
    const data = toBase64(bytes);
    // Android's own "Save as": the user picks where the file goes, and it is really there
    if (saveAs) {
      try {
        const r = await saveAs.saveAs({ name, mime: "application/octet-stream", data });
        return r.saved ? { ok: true, msg: t("file.saved") } : { ok: true, msg: "" };
      } catch {
        /* fall back to Documents or the share sheet */
      }
    }
    const folder = "elabs";
    try {
      if (!fs) throw new Error("no filesystem");
      await fs.writeFile({ path: `${folder}/${name}`, data, directory: "DOCUMENTS", recursive: true });
      return { ok: true, msg: t("file.savedTo", { where: `Documents/${folder}` }) };
    } catch {
      // no access to Documents on this phone: hand the file to the share sheet instead
      try {
        if (!fs || !share) throw new Error("no plugins");
        const res = await fs.writeFile({ path: name, data, directory: "CACHE" });
        await share.share({ title: name, files: [String(res.uri)] });
        return { ok: true, msg: t("file.saved") };
      } catch {
        return { ok: false, msg: t("file.saveFail") };
      }
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: ELABS_MIME }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return { ok: true, msg: t("file.saved") };
  } catch {
    return { ok: false, msg: t("file.saveFail") };
  }
}

/** Open an .elabs file: its settings become the scenario (one undo step), its pictures and night setup replace these. */
export async function openScenarioBytes(bytes: Uint8Array): Promise<FileResult> {
  try {
    const sc = await decodeElabs(bytes);
    if (!loadScenario(sc.settings)) return { ok: false, msg: t("file.broken") };
    replacePictures(sc.pictures);
    applyNightScenario(sc.night);
    return { ok: true, msg: t("file.opened") };
  } catch (e) {
    const reason = e instanceof ElabsError ? e.reason : "broken";
    return { ok: false, msg: t(reason === "notElabs" ? "file.notElabs" : reason === "newer" ? "file.newer" : "file.broken") };
  }
}

export async function openScenarioFile(file: Blob): Promise<FileResult> {
  return openScenarioBytes(new Uint8Array(await file.arrayBuffer()));
}

/** Ask for a file and open it. Resolves null if nothing was picked. */
export function pickScenarioFile(): Promise<FileResult | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    // Android's picker drops extensions it doesn't know, which can hide the file: take any file there
    if (!native()) input.accept = `${ELABS_EXT},${ELABS_MIME}`;
    input.style.display = "none";
    let done = false;
    input.addEventListener("change", () => {
      done = true;
      const f = input.files?.[0];
      input.remove();
      if (!f) return resolve(null);
      void openScenarioFile(f).then(resolve);
    });
    input.addEventListener("cancel", () => {
      if (!done) resolve(null);
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  });
}

const fileListeners = new Set<(r: FileResult) => void>();
/** Hear about files opened by dropping them on the page. */
export function onScenarioFile(f: (r: FileResult) => void): () => void {
  fileListeners.add(f);
  return () => fileListeners.delete(f);
}

let dropInstalled = false;
/** Dropping an .elabs file anywhere on the page opens it. */
export function installScenarioDrop() {
  if (dropInstalled || typeof window === "undefined") return;
  dropInstalled = true;
  // the desktop app: a file double-clicked, or given on the command line
  (window as unknown as { eaWindow?: { onOpenFile?: (f: (b: Uint8Array) => void) => void } }).eaWindow?.onOpenFile?.((bytes) => {
    void openScenarioBytes(new Uint8Array(bytes)).then((r) => fileListeners.forEach((l) => l(r)));
  });
  const hasFile = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
  window.addEventListener("dragover", (e) => {
    if (!hasFile(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  });
  window.addEventListener("drop", (e) => {
    // a picture dropped on an upload box is that box's; anything else must not navigate away
    if (e.defaultPrevented || !hasFile(e)) return;
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (!f || !f.name.toLowerCase().endsWith(ELABS_EXT)) return;
    void openScenarioFile(f).then((r) => fileListeners.forEach((l) => l(r)));
  });
}
