import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import appCss from "../styles.css?url";
import ballotCss from "../ballot.css?url";
import layoutsCss from "../layouts.css?url";
import themesPrefsCss from "../themes-prefs.css?url";
import themesLayoutsCss from "../themes-layouts.css?url";
import introCss from "../intro.css?url";
import themesCss from "../themes.css?url";
import themesPlatformCss from "../themes-platform.css?url";
import themesRetroCss from "../themes-retro.css?url";
import themesKitCss from "../themes-kit.css?url";
import themesHigCss from "../themes-hig.css?url";
import themesWinCss from "../themes-win.css?url";
import themesWizardCss from "../themes-wizard.css?url";
import themesEditorCss from "../themes-editor.css?url";
import themesMobileCss from "../themes-mobile.css?url";
import themesChromeCss from "../themes-chrome.css?url";
import themesAndroidCss from "../themes-android.css?url";
import themesMenusCss from "../themes-menus.css?url";
import themesStageCss from "../themes-stage.css?url";
import themesNightCss from "../themes-night.css?url";
import themesAltnetCss from "../themes-altnet.css?url";
import themesAeroCss from "../themes-aero.css?url";
import themesBarsCss from "../themes-bars.css?url";
import themesRedmondCss from "../themes-redmond.css?url";
import themesMaterialCss from "../themes-material.css?url";
import themesMarshmallowCss from "../themes-marshmallow.css?url";
import themesHoloCss from "../themes-holo.css?url";
import themesFluentCss from "../themes-fluent.css?url";
import themesMetroCss from "../themes-metro.css?url";
import themesAquaCss from "../themes-aqua.css?url";
import themesLiquidCss from "../themes-liquid.css?url";
import themesCarbonCss from "../themes-carbon.css?url";

const APP_NAME = "elabs";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: APP_NAME },
      { name: "theme-color", content: "#111111" },
      {
        name: "description",
        content:
          "Rebuild American elections: any chamber size, any voting system, any parties, with gerrymandered districts.",
      },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: ballotCss },
      { rel: "stylesheet", href: themesCss },
      { rel: "stylesheet", href: themesPlatformCss },
      { rel: "stylesheet", href: themesRetroCss },
      { rel: "stylesheet", href: themesKitCss },
      { rel: "stylesheet", href: themesHigCss },
      { rel: "stylesheet", href: themesWinCss },
      { rel: "stylesheet", href: themesWizardCss },
      { rel: "stylesheet", href: themesEditorCss },
      { rel: "stylesheet", href: themesMobileCss },
      { rel: "stylesheet", href: themesChromeCss },
      { rel: "stylesheet", href: themesAndroidCss },
      { rel: "stylesheet", href: themesMenusCss },
      { rel: "stylesheet", href: themesStageCss },
      { rel: "stylesheet", href: themesNightCss },
      { rel: "stylesheet", href: themesAltnetCss },
      { rel: "stylesheet", href: themesAeroCss },
      { rel: "stylesheet", href: themesBarsCss },
      { rel: "stylesheet", href: themesRedmondCss },
      { rel: "stylesheet", href: themesMaterialCss },
      { rel: "stylesheet", href: themesMarshmallowCss },
      { rel: "stylesheet", href: themesHoloCss },
      { rel: "stylesheet", href: themesFluentCss },
      { rel: "stylesheet", href: themesMetroCss },
      { rel: "stylesheet", href: themesAquaCss },
      { rel: "stylesheet", href: themesLiquidCss },
      { rel: "stylesheet", href: themesCarbonCss },
      { rel: "stylesheet", href: layoutsCss },
      { rel: "stylesheet", href: themesPrefsCss },
      { rel: "stylesheet", href: themesLayoutsCss },
      { rel: "stylesheet", href: introCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <AuthProvider>
          <Outlet />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
