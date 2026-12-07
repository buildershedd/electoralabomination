// Default party marks, from Wikimedia Commons (each file's page has its full licence). What ships in
// public/logos/<id>.png is a one-colour mask of that electoral symbol, so the app can fill it with
// the party's own colour. A party with no free mark on Commons keeps a plain swatch.
import { HAS_LOGO, LOGO_ASPECT } from "./logoFiles.ts";

export interface LogoSource {
  file: string;
  license: string;
  author: string;
}

const C = (file: string, license = "Public domain", author = ""): LogoSource => ({ file, license, author });
const BY_SA = (v: string, author: string) => ({ license: `CC BY-SA ${v}`, author });

export const LOGO_SOURCES: Record<string, LogoSource> = {
  D: C("Democratic Disc.svg"),
  R: C("Republican Disc.svg"),
  L: { file: "Libertarian Disc.svg", ...BY_SA("4.0", "Hdebug; original by Lance W. Haverkamp") },
  G: C("US Green Party sunflower", "Party emblem"),
  F: C("Reform Party emblem", "Party emblem"),
  P: C("Party for Socialism and Liberation Logo.svg"),
  C: C("Constitution Party emblem", "Party emblem"),
  "de-cdu": C("CDU Logo 2023.svg"),
  "de-spd": C("SPD-Logo 2022 (rot).svg"),
  "de-afd": C("AfD Logo 2021.svg"),
  "de-gru": C("Geometric sunflower", "Public domain"),
  "de-lin": C("Logo Die Linke (2023).svg"),
  "de-bsw": C("Bündnis Sahra Wagenknecht logo.svg"),
  "de-fdp": C("Logo der FDP 2026.svg"),
  "de-fw": C("FreieWählerBayernLogo2020.svg"),
  "uk-lab": C("Labour Party logo, 1966.svg"),
  "uk-con": { file: "British Conservative Party Tree Logo.png", ...BY_SA("4.0", "Danni1235") },
  "uk-ref": C("Logo of the Reform UK.svg"),
  "uk-ld": C("Liberal Democrats Example Icon.png", "Public domain", "Radixsaurus95"),
  "uk-grn": C("GPLogoStackGreenForWeb.jpg", "CC0"),
  "uk-snp": C("Scottish National Party Logo.svg"),
  "uk-pc": C("Plaid Cymru wordmark.svg"),
  "uk-dup": C("Democratic Unionist Party wordmark.svg"),
  "kr-dpk": C("2024 Logo of the Democratic Party of Korea.svg"),
  "kr-ppp": C("Logo of People Power Party of Korea.svg"),
  "kr-rkp": C("조국혁신당 로고.svg"),
  "kr-ref": C("Emblem of the New Reform Party (South Korea).svg"),
  "kr-prog": C("진보당 (2017년) 로고.svg"),
  "kr-jus": C("Jeongeuidang logo.svg"),
  "jp-ldp": C("Liberal Democratic Party of Japan logo.svg"),
  "jp-cdp": C("新・立憲民主党 ロゴ.svg"),
  "jp-ishin": C("Japan Innovation Party.svg"),
  "jp-dpfp": C("Logo of Democratic Party For the People.svg"),
  "jp-kom": C("Logo of Komeito.svg"),
  "jp-jcp": C("Japanese Communist Party logo.svg"),
  "jp-reiwa": C("Reiwa Shinsengumi logo.svg"),
  "jp-sansei": C("Sanseito Logo (2025).svg"),
  "ru-ur": C("ЕдРо (лог).svg", "CC0"),
  "ru-kprf": C("Logo of the Communist Party of the Russian Federation.svg"),
  "ru-ldpr": C("Flag of the Liberal Democratic Party of Russia.svg"),
  "ru-sr": C("A Just Russia.svg"),
  "ru-np": C("Logo of the New People (political party).svg"),
  "ru-yab": C("Logo Jabloko.svg"),
  "il-likud": C("Likud Logo.svg"),
  "il-ya": C("YeshAtidLogo.svg"),
  "il-nu": C("National Unity Party (Israel) August 2022.svg"),
  "il-shas": C("Shas logo.png"),
  "il-utj": C("United Torah Judaism Logo 2019.svg"),
  "il-rz": C("Parti sioniste religieux logo 2022.png"),
  "il-yb": C("Israel-beytenu-logo.svg"),
  "il-dem": C("The Democrats led by Yair Golan.svg"),
  "il-raam": C("Raam logo 2021.svg"),
  "il-hadash": C("Hadash.svg"),
  "es-pp": C("Logo del PP (2022).svg", "Public domain", "Partido Popular"),
  "es-psoe": { file: "PSOE OFFICIAL LOGO.png", ...BY_SA("4.0", "PSOE") },
  "es-vox": C("VOX logo.svg", "Public domain", "VOX"),
  "es-salf": C("Se acabo la fiesta wordmark.png", "Public domain", "Se Acabó La Fiesta"),
  "es-fa": C("Logo Frente Amplio España.svg", "CC0", "Frente Amplio"),
  "es-erc": C("ERC logo 2017.svg", "Public domain", "Esquerra Republicana de Catalunya"),
  "es-bildu": C("Logo de EH Bildu (2023).svg", "Public domain", "EH Bildu"),
  "es-junts": C("Junts per Catalunya (2020).svg", "Public domain", "Junts per Catalunya"),
  "es-pnv": C("Logo EAJ-PNV (2012).png", "Public domain", "AytoEru"),
  "it-ln": C("Liste 1924 - 21.svg", "Public domain", "Unknown"),
  "it-ppi": C("Liste 1924 - 05.svg", "Public domain", "Unknown"),
  "it-psu": C("Liste 1924 - 03.svg", "Public domain", "Unknown"),
  "it-psi": C("Liste 1924 - 23.svg", "Public domain", "Unknown"),
  "it-pcdi": C("Liste 1924 - 19.svg", "Public domain", "Unknown"),
  "it-lib": C("Liste 1924 - 02.svg", "Public domain", "Unknown"),
  "it-pri": C("Liste 1924 - 10.svg", "Public domain", "Unknown"),
  "it-pdsi": C("Liste 1924 - 07.svg", "Public domain", "Unknown"),
  "wm-spd": { file: "Eiserne Front Symbol.svg", ...BY_SA("3.0", "Fusslkopp; SVG by Warddr") },
  "wm-kpd": { file: "Kommunistische Partei Deutschlands, Logo um 1920.svg", ...BY_SA("3.0", "R-41") },
  "wm-nsdap": C("NSDAP-Abzeichen, Parteiabzeichen, 2002.1559H.jpg"),
  "wm-z": C("Flag of Deutsche Zentrumspartei.svg"),
  "wm-dnvp": { file: "DNVP logo (basic).svg", ...BY_SA("4.0", "Dahn") },
  "wm-dvp": C("German People's Party.svg"),
  "wm-ddp": C("Graphical detail adapted from a Deutsche Demokratische Partei poster.svg"),
  "wm-bvp": C("Coat of arms of Bavaria.svg", "Public domain", "Bayerisches Staatsministerium des Innern"),
};

export const commonsUrl = (file: string) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}`;
/** the bundled default logo for a party, if there is one */
export const defaultLogo = (id: string): string | undefined => (HAS_LOGO.has(id) ? `logos/${id}.png` : undefined);
/** width ÷ height of the mark's ink, so a wordmark is not squeezed into a square */
export const logoAspect = (id: string) => LOGO_ASPECT[id] ?? 1;
export const bundledLogos = () => [...HAS_LOGO].filter((id) => LOGO_SOURCES[id]);
