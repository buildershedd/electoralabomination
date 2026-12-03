import { createRoot } from "react-dom/client";
import App from "./ui/App.tsx";
import { loadInitial } from "./state/store.ts";
import { loadGeo } from "./state/geostore.ts";
import { initPrefs, usePrefs } from "./state/prefs.ts";

initPrefs();
loadInitial();
loadGeo();

/** A new language re-renders the whole page so every label and number follows it. */
function Root() {
  const { lang } = usePrefs();
  return <App key={lang} />;
}
createRoot(document.getElementById("root")!).render(<Root />);
