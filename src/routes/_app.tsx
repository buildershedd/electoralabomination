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
import { atWeeklyAddress, useWeeklyOpen } from "@/state/weekly.ts";

// The one page of the site, for its addresses: / and /weekly (routes/_app/). Going from one to the other keeps it.
export const Route = createFileRoute("/_app")({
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
  // Someone who came by /weekly came to vote: the film and What's new wait until that page is closed (drawn
  // behind it, the film could be neither seen nor skipped).
  const weekly = useWeeklyOpen();
  const [held, setHeld] = useState(atWeeklyAddress);
  if (held && ready && !weekly) setHeld(false);
  if (!ready) return null;
  return (
    <>
      <App key={lang} />
      {!held && (
        <>
          <Intro />
          <ReleaseNotes />
        </>
      )}
      <OpenParts />
      <DailyLayer />
      <WeeklyLayer />
    </>
  );
}