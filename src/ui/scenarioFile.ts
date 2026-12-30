// Saving and opening .elabs scenario files: a download in the browser, the Documents folder
// (or the share sheet) in the Android app, a file picker or a drop onto the page to open one.
import { currentScenario, getState, loadParts, loadScenario, packedSettings, readScenario, withExtras } from "../state/store.ts";
import { differing, isNightPicture, mergePictures, PARTS, stable, strangers, type Part } from "../state/parts.ts";
import type { Settings } from "../engine/types.ts";
import { LOOK_BY_ID, type LookId } from "./night/looks.ts";
import { regionOf } from "../data/regions.ts";
import { getPictures, replacePictures } from "../state/pictures.ts";
import { applyNightScenario, nightScenario } from "./night/Night.tsx";
import { decodeElabs, ElabsError, elabsName, encodeElabs, ELABS_EXT, ELABS_MIME } from "../state/elabs.ts";
import { localParty, shownName, t, type Key } from "../i18n/core.ts";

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

// ── which parts of a file to open (OpenParts.tsx asks) ──

type Ask = { id: number; parts: { part: Part; note: string }[]; done: (chosen: Set<Part> | null) => void };
let ask: Ask | null = null;
let asked = 0;
const askers = new Set<() => void>();
export const onAsking = (f: () => void) => (askers.add(f), () => void askers.delete(f));
export const asking = () => ask;
export function answerParts(chosen: Set<Part> | null) {
  const was = ask;
  ask = null;
  askers.forEach((f) => f());
  was?.done(chosen);
}
function choose(parts: Ask["parts"]): Promise<Set<Part> | null> {
  answerParts(null); // a second file takes the first one's place
  return new Promise((done) => {
    ask = { id: ++asked, parts, done };
    askers.forEach((f) => f());
  });
}

const surname = (n: string) => n.split(" ").filter((w) => !/^(Jr\.|[A-Z]\.)$/.test(w)).pop() ?? n;
const few = (names: string[]) => (names.length > 4 ? `${names.slice(0, 4).join(", ")} +${names.length - 4}` : names.join(", "));

/** a few words of what the file has in a part */
function noteOf(part: Part, s: Settings, pictures: Record<string, string>, night: Record<string, unknown> | undefined): string {
  switch (part) {
    case "map": return s.gov && s.gov !== "us" ? t(`gov.${s.gov}` as Key) : regionOf(s) === "custom" ? t("menu.custom") : t(`region.${regionOf(s)}` as Key);
    case "election": return s.year ? String(s.year) : s.template ? t(`tpl.${s.template}` as Key) : t("dec.label", { y: s.decade ?? "2020" });
    case "rules": return `${t(`chamber.name.${s.chamber}` as Key)}, ${t(`sys.${s.chamber}.${s.system}` as Key)}`;
    case "parties": return few(s.parties.filter((p) => !s.removed.includes(p.id)).map((p) => localParty(p).short));
    case "candidates": return few(Object.values((s.chamber === "president" ? s.tickets : s.leaders) ?? {}).map((k) => shownName(surname(k.pres.name.trim()))).filter(Boolean));
    case "voters": return t(s.advanced ? "iss.advanced" : "iss.simple");
    case "local": {
      const places = new Set([s.stateDiv, s.statePref, s.countyDiv, s.countyPref, s.districtDiv, s.districtPref, s.precinctDiv, s.precinctPref].flatMap((m) => Object.keys(m ?? {})));
      return t("part.places", { n: places.size });
    }
    case "pictures": return String(Object.keys(pictures).filter((k) => !isNightPicture(k)).length);
    case "night": {
      const look = typeof night?.look === "string" ? LOOK_BY_ID.get(night.look as LookId) : undefined;
      return look ? t(look.label as Key) : "";
    }
  }
}

const picturesOf = (all: Record<string, string>, night: boolean) => Object.fromEntries(Object.entries(all).filter(([k]) => isNightPicture(k) === night));

/** Open an .elabs file. Where it differs from the scenario on screen in more than one part, ask which to
 *  take; all of them (or the only one) opens the file whole, pictures and night setup with it. One undo step. */
export async function openScenarioBytes(bytes: Uint8Array): Promise<FileResult> {
  try {
    const sc = await decodeElabs(bytes);
    const file = readScenario(sc.settings);
    if (!file) return { ok: false, msg: t("file.broken") };
    const mine = getPictures();
    const differs = new Set<Part>(differing(file, currentScenario()));
    if (stable(picturesOf(sc.pictures, false)) !== stable(picturesOf(mine, false))) differs.add("pictures");
    if (stable(sc.night ?? {}) !== stable(nightScenario()) || stable(picturesOf(sc.pictures, true)) !== stable(picturesOf(mine, true))) differs.add("night");
    const list = PARTS.filter((p) => differs.has(p));
    const chosen = list.length > 1 ? await choose(list.map((part) => ({ part, note: noteOf(part, file, sc.pictures, sc.night) }))) : new Set(list);
    if (!chosen) return { ok: false, msg: "" };
    const whole = list.every((p) => chosen.has(p));
    let left = 0;
    const ok = withExtras(() => {
      if (whole) {
        if (!loadScenario(sc.settings)) return false;
        replacePictures(sc.pictures);
        applyNightScenario(sc.night);
        return true;
      }
      if (!loadParts(file, chosen)) return false;
      const parties = getState().settings.parties;
      if (chosen.has("candidates")) left = strangers(file, getState().settings).length;
      replacePictures(mergePictures(sc.pictures, getPictures(), chosen, parties.map((p) => p.id)));
      if (chosen.has("night")) applyNightScenario(sc.night);
      return true;
    });
    if (!ok) return { ok: false, msg: t("file.broken") };
    return { ok: true, msg: left ? t("part.skipped", { n: left }) : t("file.opened") };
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
