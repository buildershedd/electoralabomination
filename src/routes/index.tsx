import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import App from "@/ui/App.tsx";
import { loadGeo } from "@/state/geostore.ts";
import { loadInitial } from "@/state/store.ts";
import { initPrefs, usePrefs } from "@/state/prefs.ts";
import { loadPictures, loadSharedPictures } from "@/state/pictures.ts";
import { loadNightPrefs } from "@/ui/night/Night.tsx";
import { startThemeFx } from "@/theme/fx.ts";
import { ReleaseNotes } from "@/ui/ReleaseNotes.tsx";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  useEffect(() => {
    initPrefs();
    loadPictures();
    loadInitial();
    loadSharedPictures();
    loadNightPrefs();
    void loadGeo();
    startThemeFx();
  }, []);
  const { lang } = usePrefs();
  return (
    <>
      <App key={lang} />
      <ReleaseNotes />
    </>
  );
}