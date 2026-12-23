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
import { openBorders } from "../Borders.tsx";
import { startLive, stopLive, useLive } from "../live/live.ts";
import { placeName, t, type Key } from "../../i18n/core.ts";
import { chamberName } from "../util.ts";
import { currentTheme, setPrefs } from "../../state/prefs.ts";
import { exportStyle, pickStyleFile } from "../../theme/elabstyle.ts";
import { openWizard } from "../Wizard.tsx";
import { Logo } from "../Logo.tsx";

export interface RedmondParts {
  head: ReactNode;
  tickets: ReactNode;
  extras: ReactNode;
  map: ReactNode;
  chamber: ReactNode;
  about: ReactNode;
  live: ReactNode;
}

type Node = { id: string; label: string; kids?: Node[]; icon: "root" | "folder" | "setting" | "result" | "place" | "night" };

const SETTINGS: { id: string; label: Key }[] = [
  { id: "decade", label: "tab.decade" },
  { id: "chamber", label: "tab.chamber" },
  { id: "size", label: "tab.size" },
  { id: "system", label: "tab.system" },
  { id: "baseline", label: "tab.baseline" },
  { id: "places", label: "tab.places" },
  { id: "parties", label: "tab.parties" },
  { id: "tickets", label: "tab.tickets" },
  { id: "leaders", label: "ld.leader" },
  { id: "issues", label: "tab.issues" },
];

/** a 16-pixel console icon, drawn in the Windows 2000 palette */
function Icon({ kind }: { kind: Node["icon"] }) {
  const d: Record<Node["icon"], ReactNode> = {
    root: (
      <>
        <rect x="1.5" y="2.5" width="13" height="9" fill="#fff" stroke="#000" />
        <rect x="3" y="4" width="10" height="6" fill="#0a246a" />
        <path d="M5 13.5h6M8 11.5v2" stroke="#000" />
      </>
    ),
    folder: (
      <>
        <path d="M1.5 4.5h5l1 1.5h7v7.5h-13z" fill="#ffe08a" stroke="#806000" />
        <path d="M1.5 6.5h13" stroke="#c0a040" />
      </>
    ),
    setting: (
      <>
        <rect x="2.5" y="1.5" width="11" height="13" fill="#fff" stroke="#404040" />
        <path d="M4.5 5h7M4.5 8h7M4.5 11h5" stroke="#0a246a" />
      </>
    ),
    result: (
      <>
        <rect x="1.5" y="1.5" width="13" height="13" fill="#fff" stroke="#404040" />
        <rect x="3.5" y="8" width="2" height="5" fill="#c00" />
        <rect x="7" y="5" width="2" height="8" fill="#0a246a" />
        <rect x="10.5" y="10" width="2" height="3" fill="#008000" />
      </>
    ),
    place: (
      <>
        <path d="M2 4.5l4-2 4 2 4-2v9l-4 2-4-2-4 2z" fill="#a6caf0" stroke="#0a246a" />
        <path d="M6 2.5v9M10 4.5v9" stroke="#0a246a" />
      </>
    ),
    night: (
      <>
        <rect x="1.5" y="2.5" width="13" height="10" rx="1" fill="#404040" stroke="#000" />
        <rect x="3" y="4" width="10" height="7" fill="#0a246a" />
        <circle cx="8" cy="7.5" r="1.7" fill="#ffe08a" />
      </>
    ),
  };
  return (
    <svg className="mmc-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      {d[kind]}
    </svg>
  );
}

/** the toolbar's 16-pixel buttons */
function Tool({ kind }: { kind: "back" | "forward" | "up" | "tree" | "refresh" | "export" | "help" | "setup" }) {
  const d = {
    back: <path d="M2 8l6-5v3h6v4H8v3z" fill="currentColor" />,
    forward: <path d="M14 8L8 3v3H2v4h6v3z" fill="currentColor" />,
    up: (
      <>
        <path d="M1.5 5.5h5l1 1.5h7v6.5h-13z" fill="#ffe08a" stroke="#806000" />
        <path d="M8 13V7.5M5.5 10L8 7.5l2.5 2.5" fill="none" stroke="#000" strokeWidth="1.4" />
      </>
    ),
    tree: (
      <>
        <rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#000" />
        <rect x="2" y="3" width="12" height="2" fill="#0a246a" />
        <rect x="2" y="5" width="4.5" height="8" fill="#d4d0c8" />
        <path d="M6.5 5v8.5" stroke="#000" />
      </>
    ),
    refresh: (
      <>
        <path d="M12.5 8A4.5 4.5 0 1 1 10.7 4.4" fill="none" stroke="#008000" strokeWidth="2" />
        <path d="M9 1.5l4.5 2-3 3.5z" fill="#008000" />
      </>
    ),
    export: (
      <>
        <path d="M2.5 1.5h7l3 3v10h-10z" fill="#fff" stroke="#404040" />
        <path d="M4.5 6h6M4.5 8.5h6M4.5 11h4" stroke="#808080" />
        <path d="M9.5 1.5v3h3" fill="none" stroke="#404040" />
      </>
    ),
    help: (
      <>
        <rect x="2.5" y="1.5" width="11" height="13" fill="#fff" stroke="#404040" />
        <text x="8" y="12" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0a246a" fontFamily="Tahoma, sans-serif">?</text>
      </>
    ),
    setup: (
      <>
        <rect x="1.5" y="2" width="13" height="12" fill="#fff" stroke="#404040" />
        <path d="M3 5.5h4.2M10.2 5.5H13M3 8h1.2M7.2 8H13M3 10.5h5.2M11.2 10.5H13" stroke="#0a246a" />
        <circle cx="9" cy="5.5" r="1.15" fill="#0a246a" />
        <circle cx="5.6" cy="8" r="1.15" fill="#0a246a" />
        <circle cx="9.8" cy="10.5" r="1.15" fill="#0a246a" />
      </>
    ),
  }[kind];
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      {d}
    </svg>
  );
}

export default function RedmondApp({ parts }: { parts: RedmondParts }) {
  const { run, settings } = useContext(RunCtx);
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
      { id: "scenario", label: t("rd.scenario"), icon: "folder", kids: SETTINGS.filter((x) => (x.id !== "tickets" || pres) && (x.id !== "leaders" || !pres) && (x.id !== "size" || settings.chamber !== "senate")).map((x) => ({ id: `set:${x.id}`, label: t(x.label), icon: "setting" })) },
      {
        id: "results",
        label: t("rd.results"),
        icon: "folder",
        kids: [
          { id: "overview", label: t("rd.overview"), icon: "result" },
          { id: "map", label: t("rd.map"), icon: "result" },
          { id: "seats", label: t("rd.seats"), icon: "result" },
        ],
      },
      { id: "placesFolder", label: t(settings.expanded ? "rd.placesX" : "rd.places"), icon: "folder", kids: places },
      ...(pres ? [{ id: "night", label: t("rd.night"), icon: "night" as const }] : []),
      { id: "about", label: t("rd.about"), icon: "result" },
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
    const f = () => (setMenu(null), setCtx(null));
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
                      <Icon kind={k.icon} /> {k.label}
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
            <Icon kind={n.icon} />
            <span>{n.label}</span>
          </button>
        </div>
        {kids.length > 0 && isOpen && <ul role="group">{kids.map((k) => row(k, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <div className="mmc">
      <div className="mmc-title">
        <Logo size={16} />
        <span>
          {t("app.title")} - [{path.map((p) => p.label).join("\\")}]
        </span>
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
            <Tool kind="back" />
          </button>
          <button type="button" title={t("rd.forward")} disabled={!ahead.length} onClick={forward}>
            <Tool kind="forward" />
          </button>
          <span className="mmc-sep" />
          <button type="button" title={t("rd.up")} disabled={path.length < 2} onClick={up}>
            <Tool kind="up" />
          </button>
          <button type="button" title={t(treeOn ? "rd.hideTree" : "rd.showTree")} aria-pressed={treeOn} onClick={() => setTreeOn(!treeOn)}>
            <Tool kind="tree" />
          </button>
          <span className="mmc-sep" />
          <button type="button" title={t("view.resim")} onClick={() => (resimulate(), setStatus(t("view.resimDone")))}>
            <Tool kind="refresh" />
          </button>
          <button type="button" title={t("foot.copy")} onClick={link}>
            <Tool kind="export" />
          </button>
          <span className="mmc-sep" />
          <button type="button" title={t("rd.about")} onClick={() => go("about")}>
            <Tool kind="help" />
          </button>
          <span className="mmc-sep" />
          <button type="button" title={t("wiz.open")} aria-label={t("wiz.open")} onClick={openWizard}>
            <Tool kind="setup" />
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
        <span>{run.pending > 0 ? t("map.loadingPlansShort") : ""}</span>
      </div>
      <footer className="site-dl">
        <a href="https://github.com/buildershedd/electoralabomination/releases" target="_blank" rel="noopener noreferrer">{t("dl.releases")}</a>
      </footer>
    </div>
  );
}
