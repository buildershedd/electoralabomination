import { createRoot } from "react-dom/client";
import App from "../../src/ui/App.tsx";
import { loadInitial } from "../../src/state/store.ts";
import { loadGeo } from "../../src/state/geostore.ts";
import { initPrefs, usePrefs } from "../../src/state/prefs.ts";
import { loadPictures, loadSharedPictures } from "../../src/state/pictures.ts";
import { loadNightPrefs } from "../../src/ui/night/Night.tsx";
import { startThemeFx } from "../../src/theme/fx.ts";
import { registerPlugin } from "@capacitor/core";
import { UpdatePrompt } from "../../src/ui/UpdatePrompt.tsx";
import { Intro } from "../../src/ui/Intro.tsx";
import { ReleaseNotes } from "../../src/ui/ReleaseNotes.tsx";
import { OpenParts } from "../../src/ui/OpenParts.tsx";
import { DailyLayer } from "../../src/ui/Daily.tsx";
import { WeeklyLayer } from "../../src/ui/weekly/Weekly.tsx";

// where Weekly Elections' votes are
(globalThis as { __WEEKLY_SITE__?: string }).__WEEKLY_SITE__ = "https://electoralabomination.vercel.app";

// the native plugins the site reaches through window.Capacitor.Plugins (saving .elabs files)
registerPlugin("Filesystem");
registerPlugin("Share");
registerPlugin("Updater");
registerPlugin("SaveFile");

initPrefs();
loadPictures();
loadSharedPictures();
loadNightPrefs();
loadInitial();
void loadGeo();
startThemeFx();

/** A new language re-renders the whole page so every label and number follows it. */
function Root() {
  const { lang } = usePrefs();
  return (
    <>
      <App key={lang} />
      <Intro />
      <ReleaseNotes />
      <UpdatePrompt />
      <OpenParts />
      <DailyLayer />
      <WeeklyLayer />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
