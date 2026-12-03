// The Terminal theme's settings: a command line instead of a ballot. Type `help` for the commands,
// `show` to see every setting, `set <setting> <value>` to change one; parties and tickets have their
// own commands. Tab completes, the up and down arrows walk back through what was typed. Command words
// are the same in every language, as on a real command line; what the terminal answers is translated.
import { useEffect, useRef, useState } from "react";
import type { Baseline, Chamber, PrFormula, Settings, System } from "../engine/types.ts";
import { sizePresets } from "../engine/defaults.ts";
import { emptyTicket } from "../engine/tickets.ts";
import { localParty, t, type Key } from "../i18n/core.ts";
import { resetAll, shareHash, undo, update, useApp } from "../state/store.ts";
import { whenPicturesReady } from "../state/pictures.ts";
import { chooseChamber, SYSTEMS } from "./Ballot.tsx";
import { fmt, pct } from "./util.ts";

type Kind = "in" | "out" | "ok" | "err" | "head";
interface Row {
  kind: Kind;
  text: string;
}

const onOff = (v: boolean) => (v ? "on" : "off");
const SETTINGS = ["chamber", "size", "system", "mene", "formula", "threshold", "baseline", "squeeze", "expanded"] as const;
type SettingKey = (typeof SETTINGS)[number];
const COMMANDS = ["help", "show", "get", "set", "parties", "party", "tickets", "ticket", "undo", "reset", "link", "clear", "history"];
const FORMULAS: PrFormula[] = ["dhondt", "sainte-lague", "hare"];
const BASELINES: Baseline[] = ["2024", "2026", "ideology"];
const CHAMBERS: Chamber[] = ["house", "senate", "president"];

/** what each setting is called on the ballot (reusing the ballot's own questions) */
const LABEL: Record<SettingKey, Key> = {
  chamber: "chamber.q", size: "size.q", system: "sys.q", mene: "sys.mene", formula: "sys.formula", threshold: "sys.threshold",
  baseline: "base.q", squeeze: "base.squeeze", expanded: "places.expanded",
};

/** the choices a setting takes right now (empty: a number) */
function choices(k: SettingKey, s: Settings): string[] {
  switch (k) {
    case "chamber": return CHAMBERS;
    case "size": return sizePresets(s.expanded).map((p) => String(p.n));
    case "system": return SYSTEMS[s.chamber];
    case "formula": return FORMULAS;
    case "baseline": return BASELINES;
    case "mene":
    case "expanded": return ["on", "off"];
    default: return [];
  }
}

/** a setting's value as typed, and as the ballot says it */
function value(k: SettingKey, s: Settings): [string, string] {
  switch (k) {
    case "chamber": return [s.chamber, t(`chamber.${s.chamber}` as Key)];
    case "size": return [String(s.houseSize), fmt(s.houseSize)];
    case "system": return [s.system, t(`sys.${s.chamber}.${s.system}` as Key)];
    case "mene": return [onOff(s.splitMeNe), ""];
    case "formula": return [s.prFormula, t(s.prFormula === "dhondt" ? "sys.dhondt" : s.prFormula === "sainte-lague" ? "sys.sl" : "sys.hare")];
    case "threshold": return [String(s.threshold), s.threshold ? pct(s.threshold, s.threshold % 1 ? 1 : 0) : t("sys.none")];
    case "baseline": return [s.baseline, t(`base.${s.baseline}` as Key)];
    case "squeeze": return [String(Math.round(s.majorEffect * 100)), pct(s.majorEffect * 100, 0)];
    case "expanded": return [onOff(s.expanded), ""];
  }
}

/** split a command line into words, keeping "quoted phrases" together */
function words(line: string): string[] {
  const out: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}
const pad = (s: string, n: number) => (s.length >= n ? s + " " : s + " ".repeat(n - s.length));

export default function Cli() {
  const s = useApp((st) => st.settings);
  const [rows, setRows] = useState<Row[]>(() => [
    { kind: "head", text: "ELECTORAL ABOMINATION  ·  settings shell" },
    { kind: "out", text: t("cli.welcome") },
  ]);
  const [line, setLine] = useState("");
  const [past, setPast] = useState<string[]>([]);
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [rows]);

  const partyOf = (id: string) => {
    const want = id.toLowerCase();
    return s.parties.find((p) => p.id.toLowerCase() === want || localParty(p).short.toLowerCase() === want);
  };

  function run(raw: string): Row[] {
    const w = words(raw.trim());
    if (!w.length) return [];
    const [cmd, ...args] = [w[0].toLowerCase(), ...w.slice(1)];
    const out = (text: string, kind: Kind = "out"): Row => ({ kind, text });
    const err = (text: string) => out(text, "err");
    const showSetting = (k: SettingKey) => {
      const [v, label] = value(k, s);
      // two lines, so it reads in the narrow settings column
      return out(`${k} = ${v}\n    # ${label || t(LABEL[k])}`);
    };
    switch (cmd) {
      case "help":
      case "?": {
        const lines: [string, string][] = [
          ["show", t("cli.hShow")],
          ["get <setting>", t("cli.hGet")],
          ["set <setting> <value>", t("cli.hSet")],
          ["parties", t("cli.hParties")],
          ["party <id> swing <-15..15>", t("cli.hSwing")],
          ["party <id> ballot on|off", t("cli.hBallot")],
          ["party <id> major on|off", t("cli.hMajor")],
          ["party <id> name \"…\"", t("cli.hName")],
          ["party <id> color #rrggbb", t("cli.hColor")],
          ["party <id> pos <econ> <diplo> <cult>", t("cli.hPos")],
          ["tickets", t("cli.hTickets")],
          ["ticket <id> pres|vp \"…\"", t("cli.hTicket")],
          ["undo · reset · link", `${t("foot.undo")} · ${t("foot.reset")} · ${t("foot.copy")}`],
          ["clear · history", t("cli.hClear")],
        ];
        return [out(t("cli.helpHead"), "head"), ...lines.map(([a, b]) => out(`  ${a}\n      ${b}`)), out(t("cli.helpSettings", { list: SETTINGS.join(", ") }))];
      }
      case "show":
      case "ls":
        if (args[0] === "parties") return run("parties");
        if (args[0] === "tickets") return run("tickets");
        return [out(t("cli.showHead"), "head"), ...SETTINGS.filter((k) => applies(k, s)).map(showSetting)];
      case "get": {
        const k = args[0]?.toLowerCase() as SettingKey;
        if (!SETTINGS.includes(k)) return [err(t("cli.noSetting", { name: args[0] ?? "", list: SETTINGS.join(", ") }))];
        const c = choices(k, s);
        return [showSetting(k), ...(c.length ? [out(`  ${t("cli.choices", { list: c.join(" | ") })}`)] : [])];
      }
      case "set": {
        const k = args[0]?.toLowerCase() as SettingKey;
        const v = (args[1] ?? "").toLowerCase();
        if (!SETTINGS.includes(k)) return [err(t("cli.noSetting", { name: args[0] ?? "", list: SETTINGS.join(", ") }))];
        if (!applies(k, s)) return [err(t("cli.notHere", { name: k }))];
        const c = choices(k, s);
        if (c.length && !c.includes(v)) return [err(t("cli.badValue", { name: k, list: c.join(" | ") }))];
        const num = Number(v.replace("%", ""));
        switch (k) {
          case "chamber": chooseChamber(v as Chamber); break;
          case "size": update({ houseSize: Number(v) }); break;
          case "system": update({ system: v as System }); break;
          case "mene": update({ splitMeNe: v === "on" }); break;
          case "formula": update({ prFormula: v as PrFormula }); break;
          case "baseline": update({ baseline: v as Baseline }); break;
          case "expanded": {
            const i = Math.max(0, sizePresets(s.expanded).findIndex((p) => p.n === s.houseSize));
            update({ expanded: v === "on", houseSize: sizePresets(v === "on")[i].n });
            break;
          }
          case "threshold":
            if (!Number.isFinite(num) || num < 0 || num > 10) return [err(t("cli.range", { name: k, lo: 0, hi: 10 }))];
            update({ threshold: Math.round(num * 2) / 2 });
            break;
          case "squeeze":
            if (!Number.isFinite(num) || num < 0 || num > 200) return [err(t("cli.range", { name: k, lo: 0, hi: 200 }))];
            update({ majorEffect: Math.round(num / 5) * 0.05 });
            break;
        }
        return [out(t("cli.set", { name: k, value: v }), "ok")];
      }
      case "parties": {
        const removed = new Set(s.removed);
        return [
          out(t("cli.partiesHead"), "head"),
          ...s.parties.map((raw) => {
            const p = localParty(raw);
            const sw = s.tweaks[p.id] ?? 0;
            const flags = [removed.has(p.id) ? "off-ballot" : "", s.majors.includes(p.id) ? "major" : ""].filter(Boolean).join(",");
            return out(`  ${pad(p.id, 6)}${p.name} (${p.short})\n        swing ${(sw >= 0 ? "+" : "") + sw.toFixed(1)}  pos ${p.pos.join("/")}  ${p.color}${flags ? `  [${flags}]` : ""}`);
          }),
        ];
      }
      case "party": {
        const p = partyOf(args[0] ?? "");
        if (!p) return [err(t("cli.noParty", { id: args[0] ?? "" }))];
        const what = (args[1] ?? "").toLowerCase();
        const lp = localParty(p);
        const patch = (q: object) => update((st) => ({ parties: st.parties.map((x) => (x.id === p.id ? { ...x, ...q } : x)) }), `party:${p.id}:cli`);
        switch (what) {
          case "": return [out(`${p.id}  ${lp.name} (${lp.short})  swing ${(s.tweaks[p.id] ?? 0).toFixed(1)}  pos ${p.pos.join("/")}  ${p.color}`)];
          case "swing": {
            const n = Number(args[2]);
            if (!Number.isFinite(n) || n < -15 || n > 15) return [err(t("cli.range", { name: "swing", lo: -15, hi: 15 }))];
            update((st) => ({ tweaks: { ...st.tweaks, [p.id]: Math.round(n * 10) / 10 } }), `swing:${p.id}`);
            return [out(t("cli.set", { name: `${p.id}.swing`, value: n.toFixed(1) }), "ok")];
          }
          case "ballot":
          case "major": {
            const on = (args[2] ?? "").toLowerCase();
            if (on !== "on" && on !== "off") return [err(t("cli.badValue", { name: what, list: "on | off" }))];
            const list = what === "ballot" ? "removed" : "majors";
            // on the ballot means NOT in the removed list
            const want = what === "ballot" ? on === "off" : on === "on";
            update((st) => ({ [list]: want ? [...new Set([...st[list], p.id])] : st[list].filter((x) => x !== p.id) }));
            return [out(t("cli.set", { name: `${p.id}.${what}`, value: on }), "ok")];
          }
          case "name": {
            const name = args.slice(2).join(" ").trim().slice(0, 40);
            if (!name) return [err(t("cli.needText"))];
            patch({ name, plural: undefined });
            return [out(t("cli.set", { name: `${p.id}.name`, value: name }), "ok")];
          }
          case "short": {
            const short = args.slice(2).join(" ").trim().slice(0, 8);
            if (!short) return [err(t("cli.needText"))];
            patch({ short });
            return [out(t("cli.set", { name: `${p.id}.short`, value: short }), "ok")];
          }
          case "color":
          case "colour": {
            const c = args[2] ?? "";
            if (!/^#[0-9a-f]{6}$/i.test(c)) return [err(t("cli.badValue", { name: "color", list: "#rrggbb" }))];
            patch({ color: c, colorDark: undefined });
            return [out(t("cli.set", { name: `${p.id}.color`, value: c }), "ok")];
          }
          case "pos": {
            const v = args.slice(2, 5).map(Number);
            if (v.length !== 3 || v.some((x) => !Number.isFinite(x) || x < -3 || x > 3)) return [err(t("cli.range", { name: "pos", lo: -3, hi: 3 }))];
            patch({ pos: v as [number, number, number] });
            return [out(t("cli.set", { name: `${p.id}.pos`, value: v.join("/") }), "ok")];
          }
          default:
            return [err(t("cli.badValue", { name: "party", list: "swing | ballot | major | name | short | color | pos" }))];
        }
      }
      case "tickets": {
        if (s.chamber !== "president") return [err(t("cli.notHere", { name: "tickets" }))];
        return [
          out(t("tab.tickets"), "head"),
          ...s.parties.filter((p) => !s.removed.includes(p.id)).map((p) => {
            const tk = s.tickets[p.id] ?? emptyTicket();
            return out(`  ${pad(p.id, 6)}${tk.pres.name || "—"}\n        vp ${tk.vp.name || "—"}`);
          }),
        ];
      }
      case "ticket": {
        if (s.chamber !== "president") return [err(t("cli.notHere", { name: "ticket" }))];
        const p = partyOf(args[0] ?? "");
        if (!p) return [err(t("cli.noParty", { id: args[0] ?? "" }))];
        const role = (args[1] ?? "").toLowerCase();
        if (role !== "pres" && role !== "vp") return [err(t("cli.badValue", { name: "ticket", list: "pres | vp" }))];
        const name = args.slice(2).join(" ").trim().slice(0, 60);
        update((st) => {
          const cur = st.tickets[p.id] ?? emptyTicket();
          return { tickets: { ...st.tickets, [p.id]: { ...cur, [role]: { ...cur[role as "pres" | "vp"], name } } } };
        }, `ticket:${p.id}:${role}:name`);
        return [out(t("cli.set", { name: `${p.id}.${role}`, value: name || "—" }), "ok")];
      }
      case "undo":
        undo();
        return [out(t("foot.undo"), "ok")];
      case "reset":
        resetAll();
        return [out(t("foot.reset"), "ok")];
      case "link":
        void whenPicturesReady().then(() => {
          const hash = shareHash();
          const url = location.href.split("#")[0] + (hash ? "#" + hash : "");
          navigator.clipboard?.writeText(url).then(
            () => setRows((r) => [...r, out(t("foot.copied"), "ok")]),
            () => setRows((r) => [...r, err(t("foot.copyFail")), out(url)]),
          );
        });
        return [];
      case "history":
        return past.map((p, i) => out(`  ${String(i + 1).padStart(3)}  ${p}`));
      default:
        return [err(t("cli.unknown", { cmd }))];
    }
  }

  const submit = () => {
    const raw = line;
    setLine("");
    setAt(-1);
    if (raw.trim()) setPast((p) => [...p.slice(-99), raw]);
    if (raw.trim().toLowerCase() === "clear" || raw.trim().toLowerCase() === "cls") return setRows([]);
    setRows((r) => [...r.slice(-400), { kind: "in", text: raw }, ...run(raw)]);
  };

  /** finish the word being typed from what fits there */
  const complete = () => {
    const w = words(line);
    const fresh = /\s$/.test(line);
    const idx = fresh ? w.length : w.length - 1;
    const stem = fresh ? "" : (w[idx] ?? "");
    let opts: string[] = [];
    if (idx <= 0) opts = COMMANDS;
    else if (["set", "get"].includes(w[0])) opts = idx === 1 ? SETTINGS.filter((k) => applies(k, s)) : idx === 2 ? choices(w[1] as SettingKey, s) : [];
    else if (["party", "ticket"].includes(w[0])) opts = idx === 1 ? s.parties.map((p) => p.id) : idx === 2 ? (w[0] === "party" ? ["swing", "ballot", "major", "name", "short", "color", "pos"] : ["pres", "vp"]) : idx === 3 && ["ballot", "major"].includes(w[2]) ? ["on", "off"] : [];
    else if (w[0] === "show") opts = idx === 1 ? ["parties", "tickets"] : [];
    const hits = opts.filter((o) => o.toLowerCase().startsWith(stem.toLowerCase()));
    if (hits.length === 1) setLine([...w.slice(0, idx), hits[0]].join(" ") + " ");
    else if (hits.length > 1) setRows((r) => [...r, { kind: "out", text: hits.join("  ") }]);
  };

  const keys = (e: { key: string; ctrlKey: boolean; preventDefault(): void }) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    } else if (e.key === "Tab") {
      e.preventDefault();
      complete();
    } else if (e.key === "ArrowUp" && past.length) {
      e.preventDefault();
      const i = at < 0 ? past.length - 1 : Math.max(0, at - 1);
      setAt(i);
      setLine(past[i]);
    } else if (e.key === "ArrowDown" && at >= 0) {
      e.preventDefault();
      const i = at + 1;
      if (i >= past.length) {
        setAt(-1);
        setLine("");
      } else {
        setAt(i);
        setLine(past[i]);
      }
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      setRows([]);
    }
  };

  return (
    <section id="ballot" className="ballot mode-cli cli" aria-label={t("ballot.label")} dir="ltr" onClick={() => input.current?.focus()}>
      <div className="cli-out" ref={box} role="log" aria-live="polite">
        {rows.map((r, i) => (
          <div key={i} className={`cli-row cli-k-${r.kind}`}>
            {r.kind === "in" ? <span className="cli-ps">ea&gt; </span> : null}
            {r.text}
          </div>
        ))}
      </div>
      <form className="cli-line" onSubmit={(e) => (e.preventDefault(), submit())}>
        <label htmlFor="cli-in" className="cli-ps">ea&gt;</label>
        <input id="cli-in" ref={input} value={line} onChange={(e) => setLine(e.target.value)} onKeyDown={keys} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label={t("cli.prompt")} />
      </form>
    </section>
  );
}

/** whether a setting means anything for the chamber and system chosen */
function applies(k: SettingKey, s: Settings): boolean {
  const list = s.system === "pr" || s.system === "mmp" || s.system === "parallel";
  if (k === "size") return s.chamber !== "senate";
  if (k === "mene") return s.chamber === "president" && s.system === "wta";
  if (k === "formula" || k === "threshold") return list;
  return true;
}
