import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import App from "@/ui/App.tsx";
import { loadGeo } from "@/state/geostore.ts";
import { loadInitial } from "@/state/store.ts";
import { initPrefs, usePrefs } from "@/state/prefs.ts";
import { loadPictures, loadSharedPictures } from "@/state/pictures.ts";
import { loadNightPrefs } from "@/ui/night/Night.tsx";
import { startThemeFx } from "@/theme/fx.ts";
import { Intro } from "@/ui/Intro.tsx";
import { ReleaseNotes } from "@/ui/ReleaseNotes.tsx";
import { OpenParts } from "@/ui/OpenParts.tsx";
import { DailyLayer } from "@/ui/Daily.tsx";
import { WeeklyLayer } from "@/ui/weekly/Weekly.tsx";

export const Route = createFileRoute("/")({
  component: Home,
});

/** The app is drawn in the browser alone, once what it needs is read. The server can't know the visitor's theme
 *  and language (kept in the browser) or a shared link's map (after the #, which is never sent): whatever it
 *  drew would be replaced in front of them. */
function Home() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    initPrefs();
    loadPictures();
    loadInitial();
    loadSharedPictures();
    loadNightPrefs();
    void loadGeo();
    startThemeFx();
    setReady(true);
  }, []);
  const { lang } = usePrefs();
  if (!ready) return null;
  return (
    <>
      <App key={lang} />
      <Intro />
      <ReleaseNotes />
      <OpenParts />
      <DailyLayer />
      <WeeklyLayer />
    </>
  );
}