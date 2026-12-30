// A file that differs from the scenario on screen in more than one part: which of them to open.
import { useState, useSyncExternalStore } from "react";
import { PopWindow } from "./PopWindow.tsx";
import { answerParts, asking, onAsking } from "./scenarioFile.ts";
import type { Part } from "../state/parts.ts";
import { t, type Key } from "../i18n/core.ts";

export function OpenParts() {
  const ask = useSyncExternalStore(onAsking, asking, () => null);
  return ask ? <Choose key={ask.id} parts={ask.parts} /> : null;
}

function Choose({ parts }: { parts: { part: Part; note: string }[] }) {
  const [off, setOff] = useState<ReadonlySet<Part>>(new Set());
  const open = () => answerParts(new Set(parts.map((p) => p.part).filter((p) => !off.has(p))));
  return (
    <PopWindow title={t("part.title")} onClose={() => answerParts(null)}>
      <form
        className="editor open-parts"
        onSubmit={(e) => {
          e.preventDefault();
          if (off.size < parts.length) open();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.currentTarget.requestSubmit();
        }}
      >
        <ul>
          {parts.map(({ part, note }) => (
            <li key={part}>
              <label>
                <input
                  type="checkbox"
                  checked={!off.has(part)}
                  onChange={() => setOff((was) => {
                    const next = new Set(was);
                    if (!next.delete(part)) next.add(part);
                    return next;
                  })}
                />
                <span>{t(`part.${part}` as Key)}</span>
                {note && <small>{note}</small>}
              </label>
            </li>
          ))}
        </ul>
        <div className="ed-actions">
          <button type="button" onClick={() => answerParts(null)}>{t("wiz.cancel")}</button>
          <button type="submit" disabled={off.size === parts.length}>{t("part.open")}</button>
        </div>
      </form>
    </PopWindow>
  );
}
