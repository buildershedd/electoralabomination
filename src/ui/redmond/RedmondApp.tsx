// Redmond: the whole page as a Windows 2000 management console (MMC 1.2). The frame's title bar
// and menu bar (Console, Window, Help), then the console's rebar with the Action and View menus and
// the toolbar on one line, then two panes: the console tree (with its Tree and Favorites tabs and
// dotted lines) and the results pane. Actions live in the Action menu and on a right-click menu, as
// they did before the Actions pane existed. A status bar runs along the bottom.
import { useContext, useEffect, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { RunCtx } from "../context.ts";
import Ballot, { openBallotTab } from "../Ballot.tsx";
import { select, resimulate, undo, resetAll, shareHash, useApp } from "../../state/store.ts";
import { onScenarioFile, pickScenarioFile, saveScenarioFile } from "../scenarioFile.ts";
import { whenPicturesReady } from "../../state/pictures.ts";
import { openNight } from "../night/Night.tsx";
import { openInfobox } from "../Infobox.tsx";
import { openSimulate } from "../Simulate.tsx";
import { openBorders } from "../Borders.tsx";
import { startLive, stopLive, useLive } from "../live/live.ts";
import { placeName, t, type Key } from "../../i18n/core.ts";
import { chamberName } from "../util.ts";
import { currentTheme, setPrefs, usePrefs } from "../../state/prefs.ts";
import { exportStyle, pickStyleFile } from "../../theme/elabstyle.ts";
import { openWizard } from "../Wizard.tsx";
import { LangPick, ScriptToggles, SoundToggle, ThemePickSelect } from "../Display.tsx";
import { Logo } from "../Logo.tsx";

export interface RedmondParts {
  head: ReactNode;
  tickets: ReactNode;
  extras: ReactNode;
  map: ReactNode;
  chamber: ReactNode;
  about: ReactNode;
  live: ReactNode;
  /** the seats, for the taskbar */
  seats: ReactNode;
}

type Node = { id: string; label: string; kids?: Node[]; icon: string };

const SETTINGS: { id: string; label: Key; icon?: string }[] = [
  { id: "decade", label: "tab.decade" },
  { id: "chamber", label: "tab.chamber" },
  { id: "size", label: "tab.size" },
  { id: "system", label: "tab.system" },
  { id: "baseline", label: "tab.baseline" },
  { id: "places", label: "tab.places" },
  { id: "parties", label: "tab.parties" },
  { id: "tickets", label: "tab.tickets", icon: "person" },
  { id: "leaders", label: "ld.leader", icon: "person" },
  { id: "issues", label: "tab.issues" },
];

/** a 16-pixel picture of the time (public/icons/redmond.css, Microsoft's own; tools/icons/sets/SOURCES.md) */
const Pic = ({ n }: { n: string }) => <i className="rd-pic" style={{ ["--p" as string]: `var(--ico-${n})` }} aria-hidden="true" />;

/** the taskbar's clock */
function Clock() {
  const lang = usePrefs().lang;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(id);
  }, []);
  let text: string;
  try {
    text = now.toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" });
  } catch {
    text = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  return <time>{text}</time>;
}

export default function RedmondApp({ parts }: { parts: RedmondParts }) {
  const { run, settings, key } = useContext(RunCtx);
  const selected = useApp((s) => s.selected);
  const live = useLive();
  const [node, setNode] = useState("map");
  const [open, setOpenSet] = useState<Set<string>>(() => new Set(["root", "scenario", "results"]));
  const [past, setPast] = useState<string[]>([]);
  const [ahead, setAhead] = useState<string[]>([]);
  const [menu, setMenu] = useState<string | null>(null);
  // on a phone the tree is a drawer, closed until the toolbar opens it
  const narrow = () => typeof matchMedia !== "undefined" && matchMedia("(max-width: 760px)").matches;
  const [treeOn, setTreeOn] = useState(() => !narrow());
  const [status, setStatus] = useState("");
  const [tab, setTab] = useState<"tree" | "fav">("tree");
  const [start, setStart] = useState(false);
  const [opts, setOpts] = useState(false);
  const [ctx, setCtx] = useState<{ x: number; y: number } | null>(null);
  const pres = settings.chamber === "president";

  const places: Node[] = [...run.entities]
    .sort((a, b) => placeName(a.id, a.name).localeCompare(placeName(b.id, b.name)))
    .map((e) => ({ id: `place:${e.id}`, label: placeName(e.id, e.name), icon: "place" }));
  const tree: Node = {
    id: "root",
    label: t("rd.root"),
    icon: "root",
    kids: [
      { id: "scenario", label: t("rd.scenario"), icon: "folder", kids: SETTINGS.filter((x) => (x.id !== "tickets" || pres) && (x.id !== "leaders" || !pres) && (x.id !== "size" || settings.chamber !== "senate")).map((x) => ({ id: `set:${x.id}`, label: t(x.label), icon: x.icon ?? x.id })) },
      {
        id: "results",
        label: t("rd.results"),
        icon: "folder",
        kids: [
          { id: "overview", label: t("rd.overview"), icon: "overview" },
          { id: "map", label: t("rd.map"), icon: "picture" },
          { id: "seats", label: t("rd.seats"), icon: "seats" },
        ],
      },
      { id: "placesFolder", label: t(settings.expanded ? "rd.placesX" : "rd.places"), icon: "folder", kids: places },
      ...(pres ? [{ id: "night", label: t("rd.night"), icon: "night" }] : []),
      { id: "about", label: t("rd.about"), icon: "info" },
    ],
  };
  const find = (n: Node, id: string, path: Node[] = []): Node[] | null => {
    if (n.id === id) return [...path, n];
    for (const k of n.kids ?? []) {
      const r = find(k, id, [...path, n]);
      if (r) return r;
    }
    return null;
  };
  const path = find(tree, node) ?? [tree];
  const cur = path[path.length - 1];

  const go = (id: string, record = true) => {
    if (id === node) return;
    if (record) {
      setPast((p) => [...p.slice(-40), node]);
      setAhead([]);
    }
    setNode(id);
    if (narrow() && id !== node) setTreeOn(false);
    if (id.startsWith("set:")) openBallotTab(id.slice(4));
    if (id.startsWith("place:")) select(id.slice(6));
    else if (selected && id !== "map") select(null);
  };
  const back = () => {
    const p = past[past.length - 1];
    if (!p) return;
    setPast(past.slice(0, -1));
    setAhead([node, ...ahead]);
    go(p, false);
  };
  const forward = () => {
    const f = ahead[0];
    if (!f) return;
    setAhead(ahead.slice(1));
    setPast([...past, node]);
    go(f, false);
  };
  const up = () => path.length > 1 && go(path[path.length - 2].id);
  // a place picked on the map shows up as its node
  useEffect(() => {
    if (selected && node !== `place:${selected}`) setNode(`place:${selected}`);
    if (!selected && node.startsWith("place:")) setNode("map");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);
  useEffect(() => {
    const f = () => (setMenu(null), setCtx(null), setStart(false));
    window.addEventListener("click", f);
    return () => window.removeEventListener("click", f);
  }, []);

  useEffect(() => onScenarioFile((r) => setStatus(r.msg)), []);
  const link = () => {
    void whenPicturesReady().then(() => {
      const hash = shareHash();
      const url = location.href.split("#")[0] + (hash ? "#" + hash : "");
      navigator.clipboard?.writeText(url).then(
        () => setStatus(t("foot.copied")),
        () => setStatus(t("foot.copyFail")),
      );
    });
  };
  const toggle = (id: string) =>
    setOpenSet((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  // the actions offered for the selected node, MMC style
  const actions: { label: string; run: () => void }[] = [
    { label: t("view.resim"), run: () => (resimulate(), setStatus(t("view.resimDone"))) },
    ...(pres ? [{ label: t("nb.watch"), run: openNight }, { label: t(live.on ? "live.leave" : "live.open"), run: () => (live.on ? stopLive() : startLive()) }] : []),
    { label: t("sim.button"), run: () => openSimulate(key) },
    { label: t("ib.button"), run: openInfobox },
    { label: t("bd.button"), run: openBorders },
    { label: t("foot.undo"), run: undo },
    { label: t("foot.copy"), run: link },
  ];
  if (node.startsWith("place:")) actions.push({ label: t("rd.closePlace"), run: () => select(null) });
  const menus: Record<string, { label: string; run: () => void }[]> = {
    console: [
      { label: t("file.open"), run: () => void pickScenarioFile().then((r) => r && setStatus(r.msg)) },
      { label: t("file.save"), run: () => void whenPicturesReady().catch(() => {}).then(saveScenarioFile).then((r) => setStatus(r.msg)) },
      { label: t("foot.copy"), run: link },
      { label: t("foot.reset"), run: resetAll },
      { label: t("rd.exit"), run: () => setPrefs({ theme: "ballot" }) },
    ],
    action: actions,
    view: [
      { label: t(treeOn ? "rd.hideTree" : "rd.showTree"), run: () => setTreeOn(!treeOn) },
      { label: t("rd.map"), run: () => go("map") },
      { label: t("rd.seats"), run: () => go("seats") },
      { label: t("style.load"), run: () => void pickStyleFile((p) => setPrefs({ theme: p })).then((m) => m && setStatus(m)) },
      { label: t("style.export"), run: () => exportStyle(currentTheme()) },
    ],
    window: [
      { label: t(treeOn ? "rd.hideTree" : "rd.showTree"), run: () => setTreeOn(!treeOn) },
      { label: `1 ${t("rd.root")}`, run: () => go("root") },
    ],
    help: [{ label: t("rd.about"), run: () => go("about") }],
  };

  const content = (() => {
    if (node.startsWith("set:")) return <Ballot />;
    if (node.startsWith("place:")) return <div className="mmc-place">{parts.map}</div>;
    switch (node) {
      case "overview":
      case "results":
      case "root":
        return (
          <>
            {parts.head}
            {parts.tickets}
            {parts.extras}
          </>
        );
      case "seats":
        return parts.chamber;
      case "about":
        return parts.about;
      case "night":
        return (
          <>
            {parts.extras}
            <p className="mmc-hint">{t("nb.watchNote")}</p>
          </>
        );
      case "scenario":
      case "placesFolder":
        return (
          <table className="mmc-list">
            <thead>
              <tr>
                <th>{t("rd.name")}</th>
              </tr>
            </thead>
            <tbody>
              {(cur.kids ?? []).map((k) => (
                <tr key={k.id} onDoubleClick={() => go(k.id)}>
                  <td>
                    <button type="button" onClick={() => go(k.id)}>
                      <Pic n={k.icon} /> {k.label}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      default:
        return parts.map;
    }
  })();

  const openCtx = (e: ReactMouseEvent, id?: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (id && id !== node) go(id);
    setMenu(null);
    setCtx({ x: e.clientX, y: e.clientY });
  };
  const drop = (items: { label: string; run: () => void }[]) =>
    items.map((x) => (
      <button
        key={x.label}
        type="button"
        role="menuitem"
        onClick={(e) => {
          e.stopPropagation();
          setMenu(null);
          setCtx(null);
          x.run();
        }}
      >
        {x.label}
      </button>
    ));
  const menuBar = (names: string[]) =>
    names.map((m) => (
      <div key={m} className="mmc-menu-item">
        <button type="button" role="menuitem" aria-haspopup="true" aria-expanded={menu === m} onClick={(e) => (e.stopPropagation(), setCtx(null), setMenu(menu === m ? null : m))} onMouseEnter={() => menu && setMenu(m)}>
          {t(`rd.m.${m}` as Key)}
        </button>
        {menu === m && (
          <div className="mmc-drop" role="menu">
            {drop(menus[m])}
          </div>
        )}
      </div>
    ));
  const favs: Node[] = (tree.kids ?? []).find((k) => k.id === "results")?.kids ?? [];

  const row = (n: Node, depth: number): ReactNode => {
    const kids = n.kids ?? [];
    const isOpen = open.has(n.id);
    return (
      <li key={n.id} className={kids.length ? undefined : "leaf"} role="treeitem" aria-expanded={kids.length ? isOpen : undefined} aria-selected={node === n.id} data-depth={depth}>
        <div className="mmc-row">
          {kids.length ? (
            <button type="button" className={`mmc-pm${isOpen ? "" : " plus"}`} aria-label={n.label} aria-expanded={isOpen} onClick={() => toggle(n.id)}>
              {isOpen ? "−" : "+"}
            </button>
          ) : (
            <span className="mmc-pm none" />
          )}
          <button type="button" className={`mmc-node${node === n.id ? " on" : ""}`} onClick={() => go(n.id)} onDoubleClick={() => kids.length && toggle(n.id)} onContextMenu={(e: ReactMouseEvent) => openCtx(e, n.id)}>
            <Pic n={n.icon === "folder" && isOpen ? "folderopen" : n.icon} />
            <span>{n.label}</span>
          </button>
        </div>
        {kids.length > 0 && isOpen && <ul role="group">{kids.map((k) => row(k, depth + 1))}</ul>}
      </li>
    );
  };

  // the Start menu: big-picture things, then files, then the settings of the program itself
  const startItems: ({ n: string; label: string; run: () => void } | null)[] = [
    { n: "home", label: t("menu.choose"), run: () => void window.dispatchEvent(new Event("ea:mainmenu")) },
    { n: "setup", label: t("wiz.open"), run: () => openWizard() },
    null,
    ...(pres ? [{ n: "night", label: t("nb.watch"), run: () => void openNight() }, { n: "clock", label: t(live.on ? "live.leave" : "live.open"), run: () => void (live.on ? stopLive() : startLive()) }] : []),
    { n: "seats", label: t("sim.button"), run: () => openSimulate(key) },
    { n: "infobox", label: t("ib.button"), run: () => void openInfobox() },
    { n: "borders", label: t("bd.button"), run: () => void openBorders() },
    null,
    { n: "open", label: t("file.open"), run: menus.console[0].run },
    { n: "save", label: t("file.save"), run: menus.console[1].run },
    { n: "copylink", label: t("foot.copy"), run: link },
    null,
    { n: "options", label: t("ms.options"), run: () => setOpts(true) },
  ];
  const title = `${t("app.title")} - [${path.map((p) => p.label).join("\\")}]`;

  return (
    <>
    <div className="mmc">
      <div className="mmc-title">
        <Logo size={16} />
        <span>{title}</span>
        <span className="mmc-caps" aria-hidden="true">
          <i>_</i>
          <i>□</i>
          <i>×</i>
        </span>
      </div>
      <div className="mmc-menu" role="menubar">
        {menuBar(["console", "window", "help"])}
      </div>
      <div className="mmc-rebar">
        <div className="mmc-menu inner" role="menubar">
          {menuBar(["action", "view"])}
        </div>
        <span className="mmc-grip" />
        <div className="mmc-tools" role="toolbar">
          <button type="button" className="back" title={t("rd.back")} disabled={!past.length} onClick={back}>
            <Pic n="back" />
          </button>
          <button type="button" title={t("rd.forward")} disabled={!ahead.length} onClick={forward}>
            <Pic n="forward" />
          </button>
          <span className="mmc-sep" />
          <button type="button" title={t("rd.up")} disabled={path.length < 2} onClick={up}>
            <Pic n="up" />
          </button>
          <button type="button" title={t(treeOn ? "rd.hideTree" : "rd.showTree")} aria-pressed={treeOn} onClick={() => setTreeOn(!treeOn)}>
            <Pic n="tree" />
          </button>
          <span className="mmc-sep" />
          <button type="button" title={t("view.resim")} onClick={() => (resimulate(), setStatus(t("view.resimDone")))}>
            <Pic n="refresh" />
          </button>
          <button type="button" title={t("foot.copy")} onClick={link}>
            <Pic n="copylink" />
          </button>
          <span className="mmc-sep" />
          <button type="button" title={t("rd.about")} onClick={() => go("about")}>
            <Pic n="help" />
          </button>
          <span className="mmc-sep" />
          <button type="button" title={t("wiz.open")} aria-label={t("wiz.open")} onClick={openWizard}>
            <Pic n="setup" />
          </button>
        </div>
      </div>
      {parts.live}
      <div className={`mmc-body${treeOn ? "" : " no-tree"}`}>
        {treeOn && (
          <nav className="mmc-tree" aria-label={t("rd.tree")}>
            <div className="mmc-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === "tree"} onClick={() => setTab("tree")}>
                {t("rd.tabTree")}
              </button>
              <button type="button" role="tab" aria-selected={tab === "fav"} onClick={() => setTab("fav")}>
                {t("rd.tabFav")}
              </button>
            </div>
            <div className="mmc-tree-in">
              <ul role="tree">{tab === "tree" ? row(tree, 0) : favs.map((f) => row(f, 0))}</ul>
            </div>
          </nav>
        )}
        <main className={`mmc-pane node-${node.split(":")[0]}`} onContextMenu={(e: ReactMouseEvent) => (e.target as HTMLElement).closest("a, input, select, textarea, svg") ? undefined : openCtx(e)}>
          {content}
        </main>
      </div>
      {ctx && (
        <div className="mmc-drop mmc-ctx" role="menu" style={{ left: ctx.x, top: ctx.y }} onClick={(e) => e.stopPropagation()}>
          {drop(actions)}
          <hr />
          {drop([{ label: t(treeOn ? "rd.hideTree" : "rd.showTree"), run: () => setTreeOn(!treeOn) }])}
        </div>
      )}
      <div className="mmc-status" role="status">
        <span>{status || `${chamberName(settings)}: ${t("app.needed", { n: run.majority })}`}</span>
        <span>{run.pending > 0 ? t("map.loadingPlansShort") : <a href="https://github.com/buildershedd/electoralabomination/releases" target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>}</span>
      </div>
    </div>
    {opts && (
      <div className="rd-dialog" role="dialog" aria-label={t("ms.options")} onKeyDown={(e) => e.key === "Escape" && setOpts(false)}>
        <div className="mmc-title">
          <span>{t("ms.options")}</span>
          <button type="button" className="rd-x" aria-label={t("win.close")} onClick={() => setOpts(false)} />
        </div>
        <div className="rd-dialog-in">
          <LangPick />
          <ScriptToggles />
          <ThemePickSelect />
          <SoundToggle />
          <div className="rd-dialog-foot">
            <button type="button" className="btn primary" autoFocus onClick={() => setOpts(false)}>{t("tty.ok")}</button>
          </div>
        </div>
      </div>
    )}
    <div className="rd-taskbar">
      <button type="button" className="rd-start" aria-haspopup="menu" aria-expanded={start} onClick={(e) => (e.stopPropagation(), setMenu(null), setCtx(null), setStart(!start))}>
        <Logo size={16} />
        <b>{t("menu.start")}</b>
      </button>
      {start && (
        <div className="rd-startmenu" role="menu" aria-label={t("menu.start")}>
          <span className="rd-band" aria-hidden="true">{t("app.title")}</span>
          <div>
            {startItems.map((x, k) =>
              x ? (
                <button key={x.n} type="button" role="menuitem" onClick={() => (setStart(false), x.run())}>
                  <Pic n={x.n} />
                  {x.label}
                </button>
              ) : (
                <hr key={k} />
              ),
            )}
          </div>
        </div>
      )}
      <span className="rd-task">
        <Logo size={16} />
        <span>{title}</span>
      </span>
      <span className="rd-tray">
        {parts.seats}
        <Clock />
      </span>
    </div>
    </>
  );
}
