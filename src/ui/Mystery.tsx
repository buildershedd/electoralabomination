import { t } from "../i18n/core.ts";
import { setMystery, useMystery } from "../state/mystery.ts";
import { Noted } from "./Tip.tsx";

/** Mystery: keep the results hidden until election night is over */
export function MysteryToggle() {
  const m = useMystery();
  return (
    <Noted as="label" className="mystery-toggle" tip={t("mys.note")}>
      <input type="checkbox" checked={m.on} onChange={(e) => setMystery(e.target.checked)} />
      <b>{t("mys.label")}</b>
    </Noted>
  );
}
