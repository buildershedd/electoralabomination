// The Terminal theme's settings: a command line instead of a ballot. Type `help` for the commands,
// `show` to see every setting, `set <setting> <value>` to change one; parties and tickets have their
// own commands. Tab completes, the up and down arrows walk back through what was typed. Command words
// are the same in every language, as on a real command line; what the terminal answers is translated.
import { BALLOT_RULES, oneWinner, STV_SEATS, type BallotRule } from "../engine/ballots.ts";
import { useContext, useEffect, useRef, useState } from "react";
import type { Chamber, PrFormula, Settings, System } from "../engine/types.ts";
import { carryPreset, sizePresets } from "../engine/defaults.ts";
import { DECADE_IDS, decadeOf, type DecadeId } from "../data/decades.ts";
import { emptyTicket } from "../engine/tickets.ts";
import { ageOf, MAX_AGE, MIN_AGE, TRAITS, traitsOf } from "../engine/candidates.ts";
import { renamed } from "../data/candidates.ts";
import { regionOf } from "../data/regions.ts";
import { LANGS, localParty, t, type Key, type Lang } from "../i18n/core.ts";
import { getState, resetAll, resimulate, shareHash, undo, update, useApp } from "../state/store.ts";
import { pickScenarioFile, saveScenarioFile } from "./scenarioFile.ts";
import { baseTheme, getPrefs, setPrefs } from "../state/prefs.ts";
import { customPicks, hasDarkMode, THEME_PICKS, type ThemePick } from "../theme/themes.ts";
import { exportStyle, pickStyleFile, setStyleMessage, themeName } from "../theme/elabstyle.ts";
import { chooseAdvanced } from "./Issues.tsx";
import { RunCtx } from "./context.ts";
import { chamberName } from "./util.ts";
import { ascii, lead } from "./tty/AsciiMap.tsx";
import { onTtyRun, setPane, setZoom } from "./tty/ttyState.ts";
import { electionEntries } from "./ElectionGallery.tsx";
import { keyClick, kindOf, setSound, soundOn } from "./tty/keys.ts";
import { scanlinesOn, setScanlines } from "./tty/scanlines.ts";
import { openNight, setMiss } from "./night/Night.tsx";
import { jumpLive, LIVE_SPEEDS, liveClock, liveMinute, liveOn, restartLive, setLiveSpeed, skipLive, startLive, stopLive, toggleLivePause } from "./live/live.ts";
import { hiddenFor, mysteryOn, setMystery, useMystery } from "../state/mystery.ts";
import { openPreferences } from "./Preferences.tsx";
import { applyPartyTemplate } from "./Parties.tsx";
import { openWizard } from "./Wizard.tsx";
import { isLayout, LAYOUTS } from "../theme/layouts.ts";
import { openInfobox } from "./Infobox.tsx";
import { openSimulate } from "./Simulate.tsx";
import { openBorders } from "./Borders.tsx";
import { whenPicturesReady } from "../state/pictures.ts";
import { chooseChamber, chooseDecade, chooseElection, SYSTEMS } from "./Ballot.tsx";
import { fmt, nationalBallots, pct } from "./util.ts";

type Kind = "in" | "out" | "ok" | "err" | "head";
interface Row {
  kind: Kind;
  text: string;
}

const onOff = (v: boolean) => (v ? "on" : "off");
const SETTINGS = ["decade", "chamber", "size", "system", "ballot", "areas", "mene", "formula", "threshold", "squeeze", "power", "running", "mood", "expanded"] as const;
type SettingKey = (typeof SETTINGS)[number];
const COMMANDS = ["help", "show", "get", "set", "parties", "party", "tickets", "ticket", "undo", "reset", "link", "save", "open", "clear", "history"];
/** the commands that replace the rest of the page when the command line is the whole app */
const APP_COMMANDS = ["edit", "map", "seats", "menu", "setup", "results", "state", "canvass", "zoom", "resim", "simulate", "theme", "layout", "prefs", "dark", "election", "advanced", "lang", "night", "live", "mystery", "infobox", "borders", "about", "sound", "scanlines"];
const bar = (n: number, of: number, w = 24) => {
  const k = of > 0 ? Math.round((n / of) * w) : 0;
  return "[" + "#".repeat(Math.min(w, k)) + ".".repeat(Math.max(0, w - k)) + "]";
};
/** a candidate's sliders as the terminal names them, in the order of TRAITS */
const TRAIT_WORDS = ["charisma", "aura", "wealth", "fame", "reputation"];
const FORMULAS: PrFormula[] = ["dhondt", "sainte-lague", "hare"];
const CHAMBERS: Chamber[] = ["house", "senate", "president"];

/** what each setting is called on the ballot (reusing the ballot's own questions) */
const LABEL: Record<SettingKey, Key> = {
  decade: "dec.q", chamber: "chamber.q", size: "size.q", system: "sys.q", ballot: "rb.q", areas: "rb.seats", mene: "sys.mene", formula: "sys.formula", threshold: "sys.threshold",
  squeeze: "base.squeeze", power: "mood.power", running: "mood.run", mood: "tab.mood", expanded: "places.expanded",
};

/** the choices a setting takes right now (empty: a number) */
function choices(k: SettingKey, s: Settings): string[] {
  switch (k) {
    case "decade": return [...DECADE_IDS];
    case "chamber": return CHAMBERS;
    case "size": return sizePresets(regionOf(s), s.decade, null, s.template).map((p) => String(p.n));
    case "system": return SYSTEMS[s.chamber];
    case "ballot": return ["one", ...BALLOT_RULES];
    case "formula": return FORMULAS;
    case "power": return ["none", ...s.parties.filter((p) => !s.removed.includes(p.id) && !p.lump).map((p) => p.id.toLowerCase())];
    case "mene":
    case "running":
    case "expanded": return ["on", "off"];
    default: return [];
  }
}

/** a setting's value as typed, and as the ballot says it */
function value(k: SettingKey, s: Settings): [string, string] {
  switch (k) {
    case "decade": {
      const d = decadeOf(s.decade);
      return [d.id, t("dec.label", { y: d.id })];
    }
    case "chamber": return [s.chamber, t(`chamber.${s.chamber}` as Key)];
    case "size": return [String(s.houseSize), fmt(s.houseSize)];
    case "system": return [s.system, t(`sys.${s.chamber}.${s.system}` as Key)];
    case "ballot": return [s.ballot ?? "one", t(`rb.${s.ballot ?? "one"}` as Key)];
    case "areas": return [String(s.stvSeats ?? STV_SEATS), ""];
    case "mene": return [onOff(s.splitMeNe), ""];
    case "formula": return [s.prFormula, t(s.prFormula === "dhondt" ? "sys.dhondt" : s.prFormula === "sainte-lague" ? "sys.sl" : "sys.hare")];
    case "threshold": return [String(s.threshold), s.threshold ? pct(s.threshold, s.threshold % 1 ? 1 : 0) : t("sys.none")];
    case "squeeze": return [String(Math.round(s.majorEffect * 100)), pct(s.majorEffect * 100, 0)];
    case "power": {
      const p = s.parties.find((x) => x.id === s.incumbent);
      return [p?.id.toLowerCase() ?? "none", p ? localParty(p).name : t("mood.none")];
    }
    case "running": return [onOff(!!s.running), ""];
    case "mood": return [String(s.mood ?? 0), ""];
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

/** `rich`: the words as they are, for the Command layout; the Terminal theme keeps to ASCII */
export default function Cli({ app = false, rich = false }: { app?: boolean; rich?: boolean }) {
  const s = useApp((st) => st.settings);
  const info = useContext(RunCtx);
  const mys = useMystery();
  const hidden = !!info && info.settings.chamber === "president" && !info.live && hiddenFor(mys, info.key);
  const [rows, setRows] = useState<Row[]>(() => [
    { kind: "head", text: app ? "ELABS - tty1" : "ELABS - settings shell" },
    { kind: "out", text: t(app ? "tty.welcome" : "cli.welcome") },
  ]);
  const [line, setLine] = useState("");
  const [past, setPast] = useState<string[]>([]);
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [rows]);
  // commands typed for us (a click on the map, a function key)
  const runRef = useRef<(raw: string) => void>(() => {});
  runRef.current = (raw: string) => {
    if (raw === "clear") return setRows([]);
    setRows((r) => [...r.slice(-400), { kind: "in", text: raw }, ...run(raw)]);
  };
  // a click types its command out, key by key, before it runs (one command at a time)
  const queue = useRef<Promise<void>>(Promise.resolve());
  const typeOut = (cmd: string) => {
    queue.current = queue.current.then(async () => {
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const fast = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!fast) {
        for (let i = 1; i <= cmd.length; i++) {
          setLine(cmd.slice(0, i));
          keyClick(cmd[i - 1] === " " ? "space" : "key");
          await wait(28 + Math.random() * 45);
        }
        await wait(90);
      }
      keyClick("enter");
      setLine("");
      if (cmd.trim()) setPast((p) => [...p.slice(-99), cmd]);
      runRef.current(cmd);
    });
  };
  useEffect(() => (app ? onTtyRun(typeOut) : undefined), [app]);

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
          ["party <id> swing <-50..50>", t("cli.hSwing")],
          ["party <id> ballot on|off", t("cli.hBallot")],
          ["party <id> major on|off", t("cli.hMajor")],
          ["party <id> name \"...\"", t("cli.hName")],
          ["party <id> color #rrggbb", t("cli.hColor")],
          ["party <id> pos <econ> <diplo> <cult>", t("cli.hPos")],
          ["tickets", t("cli.hTickets")],
          ["ticket <id> pres|vp \"...\"", t("cli.hTicket")],
          ["ticket <id> pres|vp charisma|aura|wealth|fame|reputation|age <n>", t("tk.traits")],
          ["undo / reset / link", `${t("foot.undo")} / ${t("foot.reset")} / ${t("foot.copy")}`],
          ["save / open", `${t("file.save")} / ${t("file.open")} (.elabs)`],
          ["clear / history", t("cli.hClear")],
        ];
        const appLines: [string, string][] = app
          ? [
              ["edit", t("lay.settings")],
              ["map / seats", `${t("map.region")} / ${t("rd.seats")}`],
              ["menu", t("menu.choose")],
              ["setup", t("wiz.open")],
              ["results", t("tty.hResults")],
              ["state <id>", t("tty.hState")],
              ["canvass", t("tty.hCanvass")],
              ["zoom <id> / zoom out", t("tty.hZoom")],
              ["resim", t("tty.hResim")],
              ["simulate", t("sim.button")],
              ["theme <id>", t("tty.hTheme")],
              ["layout <id>", t("prefs.layout")],
              ["prefs", t("prefs.title")],
              ["dark on|off|auto", t("tty.hDark")],
              ["election [<id>|off]", t("eg.button")],
              ["advanced on|off", t("iss.advanced")],
              ["lang <id>", t("tty.hLang")],
              ["night / infobox", t("tty.hNight")],
              ["borders", t("bd.title")],
              ["live [off|pause|skip|restart|speed <n>|miss <n>]", t("tty.hLive")],
              ["mystery on|off", t("tty.hMystery")],
              ["about", t("tty.hAbout")],
              ["sound on|off", t("tty.hSound")],
              ["scanlines on|off", t("tty.hScanlines")],
            ]
          : [];
        return [out(t("cli.helpHead"), "head"), ...[...appLines, ...lines].map(([a, b]) => out(`  ${a}\n      ${b}`)), out(t("cli.helpSettings", { list: SETTINGS.join(", ") }))];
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
          case "decade": chooseDecade(v as DecadeId); break;
          case "chamber": chooseChamber(v as Chamber); break;
          case "size": update({ houseSize: Number(v) }); break;
          case "system": update({ system: v as System }); break;
          case "ballot": update({ ballot: v === "one" ? undefined : (v as BallotRule) }); break;
          case "areas":
            if (!Number.isInteger(num) || num < 3 || num > 9) return [err(t("cli.range", { name: k, lo: 3, hi: 9 }))];
            update({ stvSeats: num });
            break;
          case "mene": update({ splitMeNe: v === "on" }); break;
          case "formula": update({ prFormula: v as PrFormula }); break;
          case "expanded": {
            update({ expanded: v === "on", houseSize: carryPreset(s.houseSize, s.expanded, v === "on", s.decade, s.decade) });
            break;
          }
          case "power": update({ incumbent: s.parties.find((p) => p.id.toLowerCase() === v)?.id ?? "", ...(v === "none" ? { running: undefined } : {}) }); break;
          case "running": update({ running: v === "on" || undefined }); break;
          case "mood":
            if (!Number.isFinite(num) || num < -100 || num > 100) return [err(t("cli.range", { name: k, lo: -100, hi: 100 }))];
            update({ mood: Math.round(num) || undefined });
            break;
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
            if (!Number.isFinite(n) || n < -50 || n > 50) return [err(t("cli.range", { name: "swing", lo: -50, hi: 50 }))];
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
            const v = traitsOf(tk.pres);
            return out(`  ${pad(p.id, 6)}${tk.pres.name || "-"}\n        ${TRAIT_WORDS.map((w, i) => `${w} ${v[TRAITS[i]]}`).join("  ")}  age ${ageOf(tk.pres)}\n        vp ${tk.vp.name || "-"}`);
          }),
        ];
      }
      case "ticket": {
        if (s.chamber !== "president") return [err(t("cli.notHere", { name: "ticket" }))];
        const p = partyOf(args[0] ?? "");
        if (!p) return [err(t("cli.noParty", { id: args[0] ?? "" }))];
        const role = (args[1] ?? "").toLowerCase();
        if (role !== "pres" && role !== "vp") return [err(t("cli.badValue", { name: "ticket", list: "pres | vp" }))];
        const word = (args[2] ?? "").toLowerCase();
        const trait = TRAITS[TRAIT_WORDS.indexOf(word)];
        if (args.length === 4 && (trait || word === "age") && args[3].trim() !== "") {
          const n = Number(args[3]);
          const [lo, hi] = trait ? [0, 100] : [MIN_AGE, MAX_AGE];
          if (!Number.isFinite(n) || n < lo || n > hi) return [err(t("cli.range", { name: word, lo, hi }))];
          update((st) => {
            const cur = st.tickets[p.id] ?? emptyTicket();
            const c = cur[role];
            return { tickets: { ...st.tickets, [p.id]: { ...cur, [role]: trait ? { ...c, traits: { ...traitsOf(c), [trait]: Math.round(n) } } : { ...c, years: Math.round(n) } } } };
          }, `ticket:${p.id}:${role}:${word}`);
          return [out(t("cli.set", { name: `${p.id}.${role}.${word}`, value: String(Math.round(n)) }), "ok")];
        }
        const name = args.slice(2).join(" ").trim().slice(0, 60);
        update((st) => {
          const cur = st.tickets[p.id] ?? emptyTicket();
          return { tickets: { ...st.tickets, [p.id]: { ...cur, [role]: renamed(cur[role as "pres" | "vp"], name, st.year) } } };
        }, `ticket:${p.id}:${role}:name`);
        return [out(t("cli.set", { name: `${p.id}.${role}`, value: name || "-" }), "ok")];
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
      case "save":
        void whenPicturesReady().catch(() => {}).then(saveScenarioFile).then((r) => r.msg && setRows((rows) => [...rows, r.ok ? out(r.msg, "ok") : err(r.msg)]));
        return [];
      case "open":
        void pickScenarioFile().then((r) => r && setRows((rows) => [...rows, r.ok ? out(r.msg, "ok") : err(r.msg)]));
        return [];
      case "history":
        return past.map((p, i) => out(`  ${String(i + 1).padStart(3)}  ${p}`));
      case "results":
      case "tally": {
        if (!app || !info) break;
        if (hidden) return [err(t("mys.hiddenTitle"))];
        const r = info.run;
        const ballots = nationalBallots(r);
        const order = r.parties.map((_, j) => j).filter((j) => r.totals[j] > 0 || (r.votes[j] ?? 0) >= 0.5).sort((a, b) => r.totals[b] - r.totals[a]);
        return [
          out(`${chamberName(s)} - ${t("app.needed", { n: r.majority })}`, "head"),
          ...order.map((j) => {
            const p = localParty(r.parties[j]);
            const won = r.totals[j] >= r.majority ? " *" : "";
            return out(`  ${pad(p.short, 6)}${bar(r.totals[j], r.totalSeats, 12)} ${fmt(r.totals[j])}${won}\n        ${p.name} - ${pct(r.votes[j] ?? 0, 1)}${ballots ? `  ${fmt(ballots[j])}` : ""}`);
          }),
        ];
      }
      case "state":
      case "place": {
        if (!app || !info) break;
        if (hidden) return [err(t("mys.hiddenTitle"))];
        const q = args.join(" ").toLowerCase();
        const e = info.run.entities.find((x) => x.id.toLowerCase() === q || x.name.toLowerCase() === q) ?? info.run.entities.find((x) => x.name.toLowerCase().startsWith(q));
        if (!q || !e) return [err(t("tty.noState", { id: args.join(" ") }))];
        const r = info.run;
        const l = lead(e);
        const order = r.parties.map((_, j) => j).filter((j) => (e.shares[j] ?? 0) >= 0.5 || e.seats[j] > 0).sort((a, b) => e.shares[b] - e.shares[a]);
        return [
          out(`${e.id} - ${e.name} - ${fmt(e.total)} ${t("tty.seats")}`, "head"),
          ...order.map((j) => out(`  ${pad(localParty(r.parties[j]).short, 6)}${bar(e.shares[j], 100, 12)} ${pct(e.shares[j], 1)}${e.counted ? `  ${fmt(e.counted[j])}` : ""}  ${e.seats[j] ? `[${e.seats[j]}]` : ""}`)),
          ...(e.districts ? [out(`  ${t("tty.districts", { n: e.districts.length })}`)] : []),
          out(`  ${l.j >= 0 ? localParty(r.parties[l.j]).short : "-"} +${(l.margin * 100).toFixed(1)}`, "ok"),
        ];
      }
      case "canvass": {
        if (!app || !info) break;
        if (hidden) return [err(t("mys.hiddenTitle"))];
        const r = info.run;
        const by = (args[0] ?? "").toLowerCase();
        const list = r.entities.map((e) => ({ e, l: lead(e) }));
        if (by === "margin") list.sort((a, b) => a.l.margin - b.l.margin);
        else if (by === "seats") list.sort((a, b) => b.e.total - a.e.total);
        return [
          out(t("tty.canvassHead"), "head"),
          ...list.map(({ e, l }) => out(`  ${pad(e.id, 5)}${pad(l.j >= 0 ? localParty(r.parties[l.j]).short : "-", 6)}${pad("+" + (l.margin * 100).toFixed(1), 7)}${pad(String(e.total), 5)}${e.name}`)),
        ];
      }
      case "zoom": {
        if (!app || !info) break;
        const q = args.join(" ").toLowerCase();
        if (!q || q === "out" || q === "us" || q === "all") {
          setZoom(null);
          return [out(t("tty.zoomOut"), "ok")];
        }
        const e = info.run.entities.find((x) => x.id.toLowerCase() === q || x.name.toLowerCase() === q) ?? info.run.entities.find((x) => x.name.toLowerCase().startsWith(q));
        if (!e) return [err(t("tty.noState", { id: args.join(" ") }))];
        setZoom(e.id);
        return [out(t("tty.zoomIn", { name: e.name }), "ok")];
      }
      case "resim":
        if (!app) break;
        resimulate();
        return [out(t("view.resimDone"), "ok")];
      case "edit":
      case "map":
      case "seats":
        if (!app) break;
        // the Command layout has the map and the seats beside it already
        if (rich && cmd !== "edit") document.querySelector(cmd === "map" ? ".cmd-view .mapsec" : ".cmd-view .chamber")?.scrollIntoView({ block: "start" });
        else setPane(cmd === "edit" ? "settings" : cmd);
        return [out(t("tty.opened"), "ok")];
      case "menu":
        if (!app) break;
        window.dispatchEvent(new Event("ea:mainmenu"));
        return [];
      case "setup":
        if (!app) break;
        openWizard();
        return [out(t("tty.opened"), "ok")];
      case "prefs":
        if (!app) break;
        openPreferences();
        return [out(t("tty.opened"), "ok")];
      case "layout": {
        if (!app) break;
        const v = (args[0] ?? "").toLowerCase();
        if (!isLayout(v)) return LAYOUTS.map((x) => out(`  ${pad(x, 16)}${t(`lay.${x}`)}${x === getPrefs().layout ? "  *" : ""}`));
        setPrefs({ layout: v });
        return [out(t("cli.set", { name: "layout", value: v }), "ok")];
      }
      case "theme": {
        if (!app) break;
        const v = (args[0] ?? "").toLowerCase();
        // theme files: theme load asks for one, theme export saves the theme in use
        if (v === "load") {
          void pickStyleFile((p) => setPrefs({ theme: p })).then((m) => m && setStyleMessage(m));
          return [out(t("style.load"), "ok")];
        }
        if (v === "export") {
          exportStyle(baseTheme());
          return [out(t("style.export"), "ok")];
        }
        const files = customPicks().map((x) => ({ id: x.style!, name: themeName(x) }));
        const pick = THEME_PICKS.find((x) => x.id === v) ?? files.find((x) => x.id === v);
        if (!pick)
          return [
            out(t("tty.themes"), "head"),
            ...THEME_PICKS.map((x) => out(`  ${pad(x.id, 16)}${t(x.label)}${x.id === getPrefs().theme ? "  *" : ""}`)),
            ...files.map((x) => out(`  ${pad(x.id, 16)}${x.name}${x.id === getPrefs().theme ? "  *" : ""}`)),
            out(`  ${pad("load", 16)}${t("style.load")}`),
            out(`  ${pad("export", 16)}${t("style.export")}`),
          ];
        setPrefs({ theme: pick.id as ThemePick });
        return [out(t("cli.set", { name: "theme", value: v }), "ok")];
      }
      case "advanced": {
        if (!app) break;
        const v = (args[0] ?? "").toLowerCase();
        if (v !== "on" && v !== "off") return [out(`advanced: ${getState().settings.advanced ? "on" : "off"}`)];
        chooseAdvanced(v === "on");
        return [out(t("cli.set", { name: "advanced", value: v }), "ok")];
      }
      case "election": {
        if (!app) break;
        const v = (args[0] ?? "").toLowerCase();
        if (v === "off" || v === "none") {
          if (getState().settings.template) applyPartyTemplate("us");
          else chooseElection(null);
          return [out(t("cli.set", { name: "election", value: "off" }), "ok")];
        }
        // a year for an American one, or an election's name in the list
        const all = electionEntries();
        const name = (x: string) => x.replace(/^us(?=\d)/, "");
        const e = all.find((x) => name(x.key) === v);
        if (!e) return [out(t("eg.button"), "head"), ...all.map((x) => out(`  ${pad(name(x.key), 14)}${x.title}: ${x.sub}${x.on(getState().settings) ? "  *" : ""}`))];
        e.apply();
        return [out(t("cli.set", { name: "election", value: e.title }), "ok")];
      }
      case "dark": {
        if (!app) break;
        const v = (args[0] ?? "").toLowerCase();
        if (v !== "on" && v !== "off" && v !== "auto") return [out(`dark: ${getPrefs().dark}`)];
        setPrefs({ dark: v });
        return [out(t("cli.set", { name: "dark", value: v }), "ok"), ...(hasDarkMode(getPrefs().theme) ? [] : [out(t("disp.darkNone"))])];
      }
      case "lang": {
        if (!app) break;
        const v = (args[0] ?? "").toLowerCase();
        if (v === "pinyin" || v === "numerals" || v === "spelling") {
          const cur = getPrefs();
          const key = v === "pinyin" ? "pinyin" : v === "spelling" ? "inscription" : cur.lang === "la" ? "roman" : "zhNum";
          const arg = (args[1] ?? "").toLowerCase();
          if (arg !== "on" && arg !== "off") return [out(`${v}: ${cur[key] ? "on" : "off"}`)];
          setPrefs({ [key]: arg === "on" });
          return [out(t("cli.set", { name: v, value: arg }), "ok")];
        }
        if (v === "py") {
          setPrefs({ lang: "zh", pinyin: true });
          return [];
        }
        const l = LANGS.find((x) => x.id === v);
        if (!l) return [out(t("disp.language"), "head"), ...LANGS.map((x) => out(`  ${pad(x.id, 6)}${x.name}${x.id === getPrefs().lang ? "  *" : ""}`))];
        setPrefs({ lang: v as Lang });
        return [];
      }
      case "night":
        if (!app) break;
        if (s.chamber !== "president") return [err(t("cli.notHere", { name: "night" }))];
        openNight();
        return [out(t("tty.opened"), "ok")];
      case "live": {
        if (!app) break;
        if (s.chamber !== "president") return [err(t("cli.notHere", { name: "live" }))];
        const v = (args[0] ?? "").toLowerCase();
        const night = info?.live?.night;
        if (!v || v === "on") {
          startLive();
          return [out(t("live.title"), "ok")];
        }
        if (v === "off") {
          stopLive();
          return [out(t("cli.set", { name: "live", value: "off" }), "ok")];
        }
        if (!liveOn() || !night) return [err(t("cli.choices", { list: "live on" }))];
        if (v === "pause") toggleLivePause();
        else if (v === "skip") skipLive(night);
        else if (v === "restart") restartLive();
        else if (v === "end") jumpLive(10000);
        else if (v === "speed") {
          const n = Number(args[1]);
          if (!LIVE_SPEEDS.includes(n)) return [err(t("cli.badValue", { name: "speed", list: LIVE_SPEEDS.join(" | ") }))];
          setLiveSpeed(n);
        } else if (v === "miss") {
          // points, below 0 toward the left-hand ticket: the broadcast's polling miss
          const n = Number(args[1]);
          if (args[1] === undefined || !Number.isFinite(n) || Math.abs(n) > 20) return [err(t("cli.badValue", { name: "miss", list: "-20 … 20" }))];
          setMiss(n);
          return [out(t("cli.set", { name: "miss", value: String(n) }), "ok")];
        } else return [err(t("cli.choices", { list: "on | off | pause | skip | restart | end | speed <n> | miss <n>" }))];
        return [out(t("live.updated", { time: liveClock(liveMinute()) }), "ok")];
      }
      case "mystery": {
        if (!app) break;
        const v = (args[0] ?? "").toLowerCase();
        if (v !== "on" && v !== "off") return [out(`mystery = ${mysteryOn() ? "on" : "off"}`), out(`  ${t("mys.note")}`), out(`  ${t("cli.choices", { list: "on | off" })}`)];
        setMystery(v === "on");
        return [out(t("cli.set", { name: "mystery", value: v }), "ok")];
      }
      case "simulate":
        if (!app || !info) break;
        openSimulate(info.key);
        return [out(t("tty.opened"), "ok")];
      case "infobox":
        if (!app) break;
        openInfobox();
        return [out(t("tty.opened"), "ok")];
      case "borders":
        if (!app) break;
        openBorders();
        return [out(t("tty.opened"), "ok")];
      case "sound": {
        if (!app) break;
        const v = (args[0] ?? "").toLowerCase();
        if (v !== "on" && v !== "off") return [out(`sound = ${soundOn() ? "on" : "off"}`), out(`  ${t("cli.choices", { list: "on | off" })}`)];
        setSound(v === "on");
        return [out(t("cli.set", { name: "sound", value: v }), "ok")];
      }
      case "scanlines": {
        if (!app) break;
        const v = (args[0] ?? "").toLowerCase();
        if (v !== "on" && v !== "off") return [out(`scanlines = ${scanlinesOn() ? "on" : "off"}`), out(`  ${t("cli.choices", { list: "on | off" })}`)];
        setScanlines(v === "on");
        return [out(t("cli.set", { name: "scanlines", value: v }), "ok")];
      }
      case "about":
        if (!app) break;
        return [out(t("about.title"), "head"), ...(["votes", "real", "districts", "expanded", "seats"] as const).map((k) => out(`${t(`about.${k}Head` as Key)} ${t(`about.${k}` as Key).replace(/\*/g, "")}${k === "real" ? ` ${t("about.jpkr")}` : ""}`))];
      default:
        break;
    }
    return [err(t("cli.unknown", { cmd }))];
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
    if (idx <= 0) opts = app ? [...APP_COMMANDS, ...COMMANDS] : COMMANDS;
    else if (["state", "zoom"].includes(w[0])) opts = idx === 1 ? (info?.run.entities.map((e) => e.id) ?? []) : [];
    else if (w[0] === "theme") opts = idx === 1 ? [...THEME_PICKS.map((x) => x.id as string), ...customPicks().map((x) => x.style!), "load", "export"] : [];
    else if (w[0] === "lang") opts = idx === 1 ? [...LANGS.map((x) => x.id), "py", "pinyin", "numerals", "spelling"] : idx === 2 && ["pinyin", "numerals", "spelling"].includes(w[1]) ? ["on", "off"] : [];
    else if (w[0] === "sound" || w[0] === "mystery" || w[0] === "scanlines") opts = idx === 1 ? ["on", "off"] : [];
    else if (w[0] === "live") opts = idx === 1 ? ["on", "off", "pause", "skip", "restart", "end", "speed"] : idx === 2 && w[1] === "speed" ? LIVE_SPEEDS.map(String) : [];
    else if (["set", "get"].includes(w[0])) opts = idx === 1 ? SETTINGS.filter((k) => applies(k, s)) : idx === 2 ? choices(w[1] as SettingKey, s) : [];
    else if (["party", "ticket"].includes(w[0])) opts = idx === 1 ? s.parties.map((p) => p.id) : idx === 2 ? (w[0] === "party" ? ["swing", "ballot", "major", "name", "short", "color", "pos"] : ["pres", "vp"]) : idx === 3 && w[0] === "ticket" ? [...TRAIT_WORDS, "age"] : idx === 3 && ["ballot", "major"].includes(w[2]) ? ["on", "off"] : [];
    else if (w[0] === "show") opts = idx === 1 ? ["parties", "tickets"] : [];
    const hits = opts.filter((o) => o.toLowerCase().startsWith(stem.toLowerCase()));
    if (hits.length === 1) setLine([...w.slice(0, idx), hits[0]].join(" ") + " ");
    else if (hits.length > 1) setRows((r) => [...r, { kind: "out", text: hits.join("  ") }]);
  };

  const keys = (e: { key: string; ctrlKey: boolean; metaKey?: boolean; shiftKey?: boolean; repeat?: boolean; preventDefault(): void }) => {
    const k = app && !e.ctrlKey && !e.metaKey ? kindOf(e.key) : null;
    if (k) keyClick(k);
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    } else if (e.key === "Tab" && !e.shiftKey && line.trim()) {
      // on an empty line Tab goes on to the page's next control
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
    <section id={app ? "tty-cli" : "ballot"} className={app ? "tty-cli cli" : "ballot mode-cli cli"} aria-label={t("ballot.label")} dir="ltr" onClick={() => window.getSelection()?.toString() || input.current?.focus()}>
      <div className="cli-out" ref={box} role="log" aria-live="polite">
        {rows.map((r, i) => (
          <div key={i} className={`cli-row cli-k-${r.kind}`}>
            {r.kind === "in" ? <span className="cli-ps">ea&gt; </span> : null}
            {app && !rich ? ascii(r.text) : r.text}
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
  if (k === "ballot") return oneWinner(s);
  if (k === "areas") return s.chamber === "house" && s.system === "stv";
  if (k === "mene") return s.chamber === "president" && s.system === "wta";
  if (k === "formula" || k === "threshold") return list;
  if (k === "running" || k === "mood") return !!s.incumbent;
  return true;
}
