// Redmond: the whole page as a Windows 2000 management console. A title bar, a menu bar and a
// toolbar over three panes: the console tree on the left (the scenario's settings, the results and
// every place), the results pane in the middle (whatever node is selected) and the Actions pane on
// the right, with a status bar along the bottom.
import { useContext, useEffect, useState, type ReactNode } from "react";
import { RunCtx } from "../context.ts";
import Ballot, { openBallotTab } from "../Ballot.tsx";
import { select, resimulate, undo, resetAll, shareHash, useApp } from "../../state/store.ts";
import { whenPicturesReady } from "../../state/pictures.ts";
import { openNight } from "../night/Night.tsx";
import { openInfobox } from "../Infobox.tsx";
import { startLive, stopLive, useLive } from "../live/live.ts";
import { placeName, t, type Key } from "../../i18n/core.ts";
import { chamberName } from "../util.ts";
import { setPrefs } from "../../state/prefs.ts";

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

export default function RedmondApp({ parts }: { parts: RedmondParts }) {
  const { run, settings } = useContext(RunCtx);
  const selected = useApp((s) => s.selected);
  const live = useLive();
  const [node, setNode] = useState("map");
  const [open, setOpenSet] = useState<Set<string>>(() => new Set(["root", "scenario", "results"]));
  const [past, setPast] = useState<string[]>([]);
  const [ahead, setAhead] = useState<string[]>([]);
  const [menu, setMenu] = useState<string | null>(null);
  const [treeOn, setTreeOn] = useState(true);
  const [status, setStatus] = useState("");
  const pres = settings.chamber === "president";

  const places: Node[] = [...run.entities]
    .sort((a, b) => placeName(a.id, a.name).localeCompare(placeName(b.id, b.name)))
    .map((e) => ({ id: `place:${e.id}`, label: placeName(e.id, e.name), icon: "place" }));
  const tree: Node = {
    id: "root",
    label: t("rd.root"),
    icon: "root",
    kids: [
      { id: "scenario", label: t("rd.scenario"), icon: "folder", kids: SETTINGS.filter((x) => (x.id !== "tickets" || pres) && (x.id !== "size" || settings.chamber !== "senate")).map((x) => ({ id: `set:${x.id}`, label: t(x.label), icon: "setting" })) },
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
    const f = () => setMenu(null);
    window.addEventListener("click", f);
    return () => window.removeEventListener("click", f);
  }, []);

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
    { label: t("foot.undo"), run: undo },
    { label: t("foot.copy"), run: link },
  ];
  const menus: Record<string, { label: string; run: () => void }[]> = {
    file: [
      { label: t("foot.copy"), run: link },
      { label: t("foot.reset"), run: resetAll },
      { label: t("rd.exit"), run: () => setPrefs({ theme: "ballot" }) },
    ],
    action: actions,
    view: [
      { label: t(treeOn ? "rd.hideTree" : "rd.showTree"), run: () => setTreeOn(!treeOn) },
      { label: t("rd.map"), run: () => go("map") },
      { label: t("rd.seats"), run: () => go("seats") },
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

  const row = (n: Node, depth: number): ReactNode => {
    const kids = n.kids ?? [];
    const isOpen = open.has(n.id);
    return (
      <li key={n.id} role="treeitem" aria-expanded={kids.length ? isOpen : undefined} aria-selected={node === n.id}>
        <div className="mmc-row" style={{ paddingInlineStart: depth * 19 }}>
          {kids.length ? (
            <button type="button" className="mmc-pm" aria-label={n.label} onClick={() => toggle(n.id)}>
              {isOpen ? "−" : "+"}
            </button>
          ) : (
            <span className="mmc-pm none" />
          )}
          <button type="button" className={`mmc-node${node === n.id ? " on" : ""}`} onClick={() => go(n.id)} onDoubleClick={() => kids.length && toggle(n.id)}>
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
        <Icon kind="root" />
        <span>
          {t("app.title")} - [{path.map((p) => p.label).join("\\")}]
        </span>
        <span className="mmc-caps" aria-hidden="true">
          <i>_</i>
          <i>□</i>
          <i>×</i>
        </span>
      </div>
      <div className="mmc-menu" role="menubar" onClick={(e) => e.stopPropagation()}>
        {(["file", "action", "view", "help"] as const).map((m) => (
          <div key={m} className="mmc-menu-item">
            <button type="button" role="menuitem" aria-haspopup="true" aria-expanded={menu === m} onClick={() => setMenu(menu === m ? null : m)} onMouseEnter={() => menu && setMenu(m)}>
              {t(`rd.m.${m}` as Key)}
            </button>
            {menu === m && (
              <div className="mmc-drop" role="menu">
                {menus[m].map((x) => (
                  <button
                    key={x.label}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(null);
                      x.run();
                    }}
                  >
                    {x.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mmc-tools" role="toolbar">
        <button type="button" title={t("rd.back")} disabled={!past.length} onClick={back}>
          ◀
        </button>
        <button type="button" title={t("rd.forward")} disabled={!ahead.length} onClick={forward}>
          ▶
        </button>
        <span className="mmc-sep" />
        <button type="button" title={t("rd.up")} disabled={path.length < 2} onClick={up}>
          ⇧
        </button>
        <button type="button" title={t(treeOn ? "rd.hideTree" : "rd.showTree")} aria-pressed={treeOn} onClick={() => setTreeOn(!treeOn)}>
          ▤
        </button>
        <span className="mmc-sep" />
        <button type="button" title={t("view.resim")} onClick={() => (resimulate(), setStatus(t("view.resimDone")))}>
          ⟳
        </button>
        <button type="button" title={t("foot.copy")} onClick={link}>
          ⎘
        </button>
        <button type="button" title={t("rd.about")} onClick={() => go("about")}>
          ?
        </button>
      </div>
      {parts.live}
      <div className={`mmc-body${treeOn ? "" : " no-tree"}`}>
        {treeOn && (
          <nav className="mmc-tree" aria-label={t("rd.tree")}>
            <ul role="tree">{row(tree, 0)}</ul>
          </nav>
        )}
        <main className={`mmc-pane node-${node.split(":")[0]}`}>{content}</main>
        <aside className="mmc-actions" aria-label={t("rd.actions")}>
          <h2>{t("rd.actions")}</h2>
          <h3>{cur.label}</h3>
          <ul>
            {actions.map((a) => (
              <li key={a.label}>
                <button type="button" onClick={a.run}>
                  {a.label}
                </button>
              </li>
            ))}
          </ul>
          {node.startsWith("place:") && (
            <>
              <h3>{placeName(node.slice(6), cur.label)}</h3>
              <ul>
                <li>
                  <button type="button" onClick={() => select(null)}>
                    {t("rd.closePlace")}
                  </button>
                </li>
              </ul>
            </>
          )}
        </aside>
      </div>
      <div className="mmc-status" role="status">
        <span>{status || `${chamberName(settings)}: ${t("app.needed", { n: run.majority })}`}</span>
        <span>{run.pending > 0 ? t("map.loadingPlansShort") : ""}</span>
      </div>
    </div>
  );
}
