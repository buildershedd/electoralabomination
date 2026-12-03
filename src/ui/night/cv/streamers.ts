// The stream's chat, scrolling down the right of the screen share. The three young men who run the
// stream go by usernames and never appear on screen: there are no webcams and no overlay, only their
// voices and the subtitles. The chat speeds up and turns when something happens, and like the stream it
// leans to the right-hand ticket of the two leading.
import { t } from "../../../i18n/core.ts";
import { leadPair } from "../../nightScript.ts";
import { BIG, type Plan, type Scene } from "../plan.ts";
import { lin, rr, text, type Fonts } from "./draw.ts";
import { meterAt, meters } from "../meters.ts";

// stream chat is its own dialect, the same in every language
const USERS = ["eagle_dad76", "mapnerd99", "xXliberty_Xx", "corn_fed_carl", "brayden.k", "turtle_vote", "jaxxed_fan1", "midwest_mike", "kekpilot", "swingstate_sam", "throwaway404", "big_tex", "nana_votes", "ohio_ghost"];
const COLORS = ["#ff6b6b", "#ffd23f", "#46e0ff", "#7dff9a", "#ff8ad8", "#b18cff", "#ffa64d"];
const CHAT = {
  idle: ["W stream", "first time chatter", "map when", "dustymaps zoom in", "jaxxed fix ur mic", "LMAO", "o7", "hi from ohio", "wake up tanner", "?????", "F5 F5 F5", "the music lol", "chat be nice", "lets gooo", "copium reserves full", "tanner W", "+1", "turn on cam (never)"],
  up: ["WWWW", "LETS GOOO", "BASED", "called it", "W", "GG EZ", "USA USA USA", "ez clap", "W W W", "dustymaps was right"],
  down: ["L", "its over", "copium", "nahhh", "wait for the late counties", "rip", "F", "pain", "its not over chat", "who voted for this"],
  crash: ["CRASHOUT INCOMING", "hes crashing out", "someone get him water", "deep breaths jax", "meter is cooked", "graph going down", "not the rage quit again", "monitor in danger", "CRASHOUT ARC", "touch grass bro"],
  hype: ["HYPE HYPE HYPE", "excitement meter MAXED", "W W W W W", "hes so back", "WE ARE SO BACK", "LETS GOOOOO", "hype train", "turn it up", "best stream ever", "pop off"],
  big: ["WHAT", "NO WAY", "??????", "CLIP IT", "HOLY", "chat is this real", "!!!!!!", "JAXXED SCREAMED", "my ears"],
};
const pick = <T,>(a: T[], n: number) => a[((n % a.length) + a.length) % a.length];

export class Streamers {
  constructor(private sc: Scene, private f: Fonts, private lite: boolean, private reduced: boolean) {}

  /** how the news lands for the stream: good, bad, or too big to care which */
  private mood(p: Plan): "up" | "down" | "big" | null {
    const m = p.moment;
    if (!m || m.kind === "countdown" || p.minute - m.start >= 3) return null;
    if (m.kind === "shock" || m.kind === "nomajority" || m.kind === "third") return "big";
    if (m.party < 0) return BIG.has(m.kind) ? "big" : null;
    return m.party === leadPair(this.sc.night)[1] ? "up" : "down";
  }

  draw(g: CanvasRenderingContext2D, p: Plan, now: number) {
    const m = meters(this.sc.night, this.sc.flipped);
    const cr = meterAt(m, "crash", p.minute);
    const hy = meterAt(m, "hype", p.minute);
    this.meters(g, cr, hy, now);
    this.chat(g, p, this.mood(p), cr, hy);
  }

  /** the two meters, as a stream widget above the chat; a full meter shakes and flashes */
  private meters(g: CanvasRenderingContext2D, cr: number, hy: number, now: number) {
    const f = this.f;
    // below the page's own header, so the right-hand candidate stays in view
    const X = 1606, Y = 330, W = 296, H = 196;
    g.fillStyle = "rgba(14,14,18,0.88)";
    rr(g, X, Y, W, H, 8);
    g.fill();
    const bar = (y: number, label: string, v: number, from: string, to: string) => {
      const full = v >= 99.5;
      const sh = full && !this.reduced ? Math.sin(now * 47) * 3 : 0;
      const lv = Math.min(4, Math.floor(v / 25));
      text(g, f, label, X + 16 + sh, y, { size: 17, weight: 900, head: true, upper: true, track: 0.04, color: "#f2f2f8", max: 200 });
      text(g, f, t("nv.meter.level", { n: lv }), X + W - 16, y, { size: 15, weight: 800, align: "right", color: lv ? to : "#7a7a90" });
      rr(g, X + 16 + sh, y + 12, W - 32, 22, 11);
      g.fillStyle = "rgba(255,255,255,0.1)";
      g.fill();
      if (v > 0.5) {
        const w = Math.max(22, ((W - 32) * v) / 100);
        g.save();
        rr(g, X + 16 + sh, y + 12, w, 22, 11);
        g.clip();
        g.fillStyle = lin(g, X + 16, 0, X + W - 16, 0, [[0, from], [1, to]]);
        g.fillRect(X + 16 + sh, y + 12, w, 22);
        // a sheen running along the bar
        if (!this.reduced) {
          const sx = X + 16 + (((now * 160) % (W + 80)) - 80);
          g.fillStyle = "rgba(255,255,255,0.25)";
          g.fillRect(sx, y + 12, 26, 22);
        }
        g.restore();
      }
      if (full && !this.reduced && Math.floor(now * 4) % 2 === 0) {
        rr(g, X + 12, y - 22, W - 24, 62, 10);
        g.strokeStyle = to;
        g.lineWidth = 3;
        g.stroke();
      }
    };
    bar(Y + 44, t("nv.meter.crash"), cr, "#7a2cff", "#ff2d55");
    bar(Y + 128, t("nv.meter.hype"), hy, "#ffb800", "#3dff8b");
  }
  reset() {}

  private chat(g: CanvasRenderingContext2D, p: Plan, mood: "up" | "down" | "big" | null, cr: number, hy: number) {
    const f = this.f;
    const CX = 1606, CY = 540, W = 296, H = 520;
    g.fillStyle = "rgba(14,14,18,0.88)";
    rr(g, CX, CY, W, H, 8);
    g.fill();
    text(g, f, t("nv.chat"), CX + 16, CY + 34, { size: 18, weight: 800, head: true, upper: true, color: "#cfcfe0", track: 0.06 });
    g.fillStyle = "rgba(255,255,255,0.1)";
    g.fillRect(CX + 12, CY + 48, W - 24, 1);
    // messages arrive faster when something happens; each one is fixed by its number, so a replay agrees
    const n0 = Math.floor(p.minute * 1.5 + (mood ? (p.minute - (p.moment?.start ?? 0)) * 6 : 0));
    g.save();
    g.beginPath();
    g.rect(CX, CY + 52, W, H - 60);
    g.clip();
    for (let r = 0; r < 26; r++) {
      const n = n0 - r;
      if (n < 0) break;
      const h = Math.imul(n + 7, 2654435761) >>> 0;
      // the fuller a meter, the more the chat is about it
      const heat = (h >>> 20) % 100;
      const pool = mood && r < 10 ? CHAT[mood] : heat < cr * 0.6 ? CHAT.crash : heat < (cr + hy) * 0.6 ? CHAT.hype : CHAT.idle;
      const yy = CY + H - 26 - r * 34;
      if (yy < CY + 60) break;
      const uw = text(g, f, pick(USERS, h % 997) + ":", CX + 14, yy, { size: 16, weight: 700, color: pick(COLORS, h % 89), max: 150 });
      text(g, f, pick(pool, (h >>> 10) % 991), CX + 22 + uw, yy, { size: 16, color: "#e8e8f0", max: W - 36 - uw });
    }
    g.restore();
    void this.lite;
    void this.reduced;
  }
}
