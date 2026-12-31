// Announcing a campaign, and the banner that runs across the page when someone has.
import { useEffect, useState, type FormEvent } from "react";
import { STATE_IDS } from "../../engine/weekly.ts";
import { WEEKLY_PARTIES } from "../../data/weeklyParties.ts";
import { announce, type PublicCandidate, type RegisterError } from "../../state/weekly.ts";
import { lang, localParty, t, type Key } from "../../i18n/core.ts";
import { place } from "./Weekly.tsx";

/** a picture as the server takes it: a small square, cut from the middle */
async function square(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;
  // (a JPEG has no see-through: white behind)
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 256, 256);
  g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
  img.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

const REFUSED: Record<RegisterError, Key> = { closed: "wk.errClosed", bad: "wk.errOther", name: "wk.errName", picture: "wk.errPicture", taken: "wk.registered", address: "wk.errAddress" };

export function Announce({ registered, done }: { registered: boolean; done: () => void }) {
  const [c, setC] = useState({ name: "", pronoun: "their", party: "D", home: "", bio: "", policies: "", pic: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof c) => (e: { target: { value: string } }) => setC((x) => ({ ...x, [k]: e.target.value }));
  if (registered || sent) return <p className="daily-done" role="status">{t("wk.registered")}</p>;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!c.pic) return setError("wk.errPicture");
    setBusy(true);
    setError(null);
    announce(c)
      .then((r) => (r.ok ? (setSent(true), done()) : setError(REFUSED[r.error ?? "bad"])), () => setError("wk.errOther"))
      .finally(() => setBusy(false));
  };
  return (
    <form className="daily-picks wk-form" onSubmit={submit}>
      <h2>{t("wk.register")}</h2>
      <label>
        {t("wk.name")}
        <input value={c.name} onChange={set("name")} maxLength={40} required />
      </label>
      <label>
        {t("wk.picture")}
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void square(file).then((pic) => (setC((x) => ({ ...x, pic })), setError(null)), () => setError("wk.errPicture"));
        }} />
      </label>
      {c.pic && <img className="wk-preview" src={c.pic} alt="" width={72} height={72} />}
      <label>
        {t("wk.pronoun")}
        <select value={c.pronoun} onChange={set("pronoun")}>
          <option value="his">{t("wk.his")}</option>
          <option value="her">{t("wk.her")}</option>
          <option value="their">{t("wk.their")}</option>
        </select>
      </label>
      <label>
        {t("wk.party")}
        <select value={c.party} onChange={set("party")}>
          {[...WEEKLY_PARTIES.values()].map((p) => (
            <option key={p.id} value={p.id}>{localParty(p).name}</option>
          ))}
        </select>
      </label>
      <label>
        {t("wk.home")}
        <select value={c.home} onChange={set("home")} required>
          <option value="">—</option>
          {[...STATE_IDS].sort((a, b) => place(a).localeCompare(place(b), lang().locale)).map((id) => (
            <option key={id} value={id}>{place(id)}</option>
          ))}
        </select>
      </label>
      <label>
        {t("wk.bio")}
        <textarea value={c.bio} onChange={set("bio")} maxLength={600} rows={3} />
      </label>
      <label>
        {t("wk.policies")}
        <textarea value={c.policies} onChange={set("policies")} maxLength={2000} rows={6} />
      </label>
      <div className="ed-actions">
        <button type="submit" className="btn primary" disabled={busy}>{t("wk.submit")}</button>
      </div>
      {error && <p role="alert">{t(error)}</p>}
    </form>
  );
}

/** black or white, whichever reads better on the colour */
function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const x = parseInt(hex.slice(i, i + 2), 16) / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff";
}
const SEEN = "ea-weekly-seen";
/** each banner's time on screen */
const SHOWN = 7000;

/** One banner for each campaign this browser hasn't heard of yet (only the last few, to someone new). */
export function Banners({ week, candidates }: { week: string; candidates: PublicCandidate[] }) {
  const [queue, setQueue] = useState<PublicCandidate[]>([]);
  const ids = candidates.map((c) => c.id).join();
  useEffect(() => {
    if (!candidates.length) return setQueue([]);
    let seen: { week?: string; ids?: string[] } = {};
    try {
      seen = JSON.parse(localStorage.getItem(SEEN) ?? "{}");
    } catch {
      /* damaged or unavailable: everything is news */
    }
    const known = new Set(seen.week === week ? seen.ids : []);
    const news = candidates.filter((c) => !known.has(c.id)).slice(-3);
    try {
      localStorage.setItem(SEEN, JSON.stringify({ week, ids: candidates.map((c) => c.id) }));
    } catch {
      /* kept for this visit */
    }
    if (news.length) setQueue((q) => [...q, ...news.filter((n) => !q.some((x) => x.id === n.id))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [week, ids]);
  const first = queue[0];
  useEffect(() => {
    if (!first) return;
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), SHOWN);
    return () => clearTimeout(timer);
  }, [first?.id]);
  return (
    <div role="status" aria-live="polite">
      {first && (
        <p key={first.id} className="wk-banner" style={{ background: first.color, color: inkOn(first.color) }}>
          {t(`wk.banner_${first.pronoun === "his" || first.pronoun === "her" ? first.pronoun : "their"}` as Key, { name: first.name })}
        </p>
      )}
    </div>
  );
}
