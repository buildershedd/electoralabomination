// Place names adapted to each language, beyond the word-by-word rules in descnames.ts:
// whole names a language translates or has its own form for (Key West → Cayo Hueso, Trois Rivieres →
// Trois-Rivières, Kingston → Regiopolis), the saints in "St. X" names, and the accents the
// source data leaves off Spanish and French names. Latin prefers attested forms (Roman names of
// English towns, the Latin names of dioceses); Old English prefers the Old English names of the
// English towns American places were named after.
import type { ReadAs } from "./core.ts";

type Row = Partial<Record<ReadAs, string>>;

/** Whole names, keyed by the English (data) spelling. */
export const ADAPTED: Record<string, Row> = {
  // ── English towns: their Roman / Old English names ───────────────────────────
  London: { fr: "London", es: "London", it: "London" },
  "New London": { es: "Nueva Londres", fr: "New London", it: "Nuova Londra", pt: "Nova Londres" },
  Cornwall: { fr: "Cornouailles" },
  "New Glasgow": { fr: "New Glasgow" },

  // ── towns named for old-world places ─────────────────────────────────────────
  Athens: { es: "Athens", fr: "Athens" },

  // ── the Latin names of American and Canadian dioceses ───────────────────────
  Montreal: { fr: "Montréal", de: "Montreal", it: "Montréal", pt: "Montreal", es: "Montreal" },

  // ── descriptive names, translated where the language translates them ────────
  "Key West": { es: "Cayo Hueso", tl: "Cayo Hueso" },
  "Thunder Bay": { ru: "Тандер-Бей", ja: "サンダーベイ", ko: "선더베이", es: "Bahía del Trueno", fr: "Baie-du-Tonnerre", it: "Baia del Tuono", pt: "Baía do Trovão", tl: "Look ng Kulog", de: "Thunder Bay", nl: "Thunder Bay" },
  "Red Deer": { ja: "レッドディア", ko: "레드디어", es: "Ciervo Rojo", fr: "Cerf-Rouge", it: "Cervo Rosso", pt: "Cervo Vermelho" },
  "Medicine Hat": { ru: "Медисин-Хат", ja: "メディシンハット", ko: "메디신햇" },
  "Moose Jaw": { ja: "ムースジョー", ko: "무스조" },
  "Swift Current": { fr: "Courant-Rapide", es: "Corriente Rápida" },
  "Grand Forks": { fr: "Grandes-Fourches", es: "Grandes Horquillas", it: "Grandi Forcelle", pt: "Grandes Forquilhas" },
  "Grand Island": { fr: "Grande-Île", es: "Isla Grande", it: "Isola Grande", pt: "Ilha Grande" },
  "Grand Junction": { fr: "Grande-Jonction", es: "Gran Confluencia" },
  "Grand Prairie": { fr: "Grande-Prairie", es: "Gran Pradera", it: "Grande Prateria", pt: "Grande Pradaria" },
  "Big Spring": { es: "Gran Manantial", fr: "Grande-Source" },
  "Rock Island": { es: "Isla de la Roca", fr: "Île-de-la-Roche", it: "Isola della Roccia", pt: "Ilha da Rocha" },
  "Rock Hill": { es: "Colina de la Roca", fr: "Colline-de-la-Roche" },
  "Rocky Mount": { es: "Monte Rocoso", fr: "Mont-Rocheux", it: "Monte Roccioso", pt: "Monte Rochoso" },
  "Iron Mountain": { ru: "Айрон-Маунтин", ja: "アイアンマウンテン", ko: "아이언마운틴", es: "Montaña de Hierro", fr: "Mont-de-Fer", it: "Monte di Ferro", pt: "Monte de Ferro" },
  "Pine Bluff": { es: "Risco de los Pinos", fr: "Escarpement-des-Pins" },
  "Poplar Bluff": { es: "Risco de los Álamos", fr: "Escarpement-des-Peupliers" },
  "Cedar Rapids": { fr: "Rapides-aux-Cèdres", es: "Rápidos del Cedro", it: "Rapide del Cedro", pt: "Corredeiras do Cedro" },
  "Cedar City": { es: "Ciudad del Cedro" },
  "Council Bluffs": { fr: "Escarpements-du-Conseil", es: "Riscos del Consejo" },
  "Battle Creek": { es: "Arroyo de la Batalla", fr: "Ruisseau-de-la-Bataille" },
  "Eagle Pass": { es: "Paso del Águila", fr: "Col-de-l'Aigle", it: "Passo dell'Aquila", pt: "Passo da Águia" },
  "Eau Claire": { es: "Agua Clara", it: "Acqua Chiara", pt: "Água Clara" },
  "Fond du Lac": { es: "Fondo del Lago", it: "Fondo del Lago", pt: "Fundo do Lago" },
  "Niagara Falls": { es: "Cataratas del Niágara", fr: "Chutes-du-Niagara", it: "Cascate del Niagara", pt: "Cataratas do Niágara", de: "Niagara Falls", nl: "Niagara Falls" },
  "International Falls": { es: "Cataratas Internacionales", fr: "Chutes-Internationales" },
  "Klamath Falls": { es: "Cataratas de Klamath" },
  "Wichita Falls": { es: "Cataratas de Wichita" },
  "Beaver Falls": { es: "Cataratas del Castor", fr: "Chutes-du-Castor" },
  "Coral Springs": { es: "Manantiales de Coral" },
  "Coral Gables": { es: "Gabletes de Coral" },
  "Cape Coral": { es: "Cabo Coral", fr: "Cap-Corail", it: "Capo Corallo", pt: "Cabo Coral" },
  "Cape Girardeau": { es: "Cabo Girardeau", fr: "Cap-Girardeau", it: "Capo Girardeau", pt: "Cabo Girardeau" },
  "Crescent City": { es: "Ciudad Creciente" },
  "Garden City": { es: "Ciudad Jardín", fr: "Cité-Jardin", it: "Città Giardino", pt: "Cidade Jardim" },
  "National City": { es: "Ciudad Nacional" },
  "Bay City": { es: "Ciudad de la Bahía" },
  "Lake City": { es: "Ciudad del Lago" },
  "Panama City": { es: "Ciudad de Panamá" },
  "Texas City": { es: "Ciudad de Texas" },
  "Iowa City": { es: "Ciudad de Iowa" },
  "Jefferson City": { es: "Ciudad de Jefferson" },
  "Carson City": { es: "Ciudad de Carson" },
  "Dodge City": { es: "Ciudad de Dodge" },
  "South Bend": { es: "Recodo del Sur", fr: "Coude-du-Sud" },
  "West Bend": { es: "Recodo del Oeste" },
  "North Bay": { es: "Bahía del Norte", fr: "Baie-du-Nord" },
  "Oak Ridge": { es: "Cresta de los Robles", fr: "Crête-des-Chênes" },
  Riverside: { es: "Ribera" },
  Oceanside: { es: "Orilla del Mar" },
  "Winter Haven": { es: "Refugio de Invierno" },
  "Spring Hill": { es: "Colina del Manantial" },
  "Palm Coast": { es: "Costa de las Palmas" },
  "Myrtle Beach": { es: "Playa del Mirto" },
  "Daytona Beach": { es: "Playa de Daytona" },
  "Miami Beach": { es: "Playa de Miami" },
  "Virginia Beach": { es: "Playa de Virginia" },
  "West Palm Beach": { es: "Playa de las Palmas del Oeste" },
  "Bullhead City": { es: "Ciudad Cabeza de Toro" },
  "Capitol Hill": { es: "Colina del Capitolio" },
  "Twin Falls": { es: "Cataratas Gemelas" },
  "Rapid City": { es: "Ciudad Rápida" },
  "Lake Havasu City": { es: "Ciudad del Lago Havasu" },
  "Prince George": { fr: "Prince-George", es: "Príncipe Jorge" },
  "Prince Albert": { fr: "Prince-Albert", es: "Príncipe Alberto", it: "Principe Alberto", pt: "Príncipe Alberto" },
  "Prince Rupert": { fr: "Prince-Rupert", es: "Príncipe Ruperto" },
  "Whitehorse": { fr: "Whitehorse", es: "Caballo Blanco" },
  "Yellowknife": { fr: "Yellowknife", es: "Cuchillo Amarillo" },
  "Labrador City": { es: "Ciudad de Labrador" },
  "Sault Ste. Marie": { ru: "Су-Сент-Мари", ja: "スーセントマリー", ko: "수세인트마리", fr: "Sault-Sainte-Marie", es: "Salto de Santa María", it: "Salto di Santa Maria", pt: "Salto de Santa Maria" },
  "St. Petersburg": { ru: "Сент-Питерсберг", ja: "セントピーターズバーグ", ko: "세인트피터즈버그", es: "San Petersburgo", fr: "Saint-Pétersbourg", it: "San Pietroburgo", pt: "São Petersburgo", de: "Sankt Petersburg", nl: "Sint-Petersburg", tl: "San Petersburgo" },
  // ── the established Russian, Japanese and Korean forms where sound-by-sound spelling goes wrong ──
  "Baton Rouge": { ru: "Батон-Руж", ja: "バトンルージュ", ko: "배턴루지", fr: "Bâton-Rouge" },
  "Bowling Green": { ru: "Боулинг-Грин", ja: "ボーリンググリーン", ko: "볼링그린" },
  Birmingham: { ru: "Бирмингем", ja: "バーミングハム", ko: "버밍햄" },
  "Green River": { ja: "グリーンリバー", ko: "그린리버" },
  "Long Beach": { ru: "Лонг-Бич", ja: "ロングビーチ", ko: "롱비치" },
  "St. Paul": { ru: "Сент-Пол", ja: "セントポール", ko: "세인트폴" },
  "St. Augustine": { ja: "セントオーガスティン", ko: "세인트오거스틴" },
  "St. George": { ja: "セントジョージ", ko: "세인트조지" },
  "St. Joseph": { ja: "セントジョセフ", ko: "세인트조지프" },
  "St. Cloud": { ko: "세인트클라우드" },
  "St. John's": { ko: "세인트존스" },
  "Saint John": { ko: "세인트존" },
  "St. Charles": { ja: "セントチャールズ", ko: "세인트찰스" },
  Manchester: { ru: "Манчестер", ko: "맨체스터" },
  "Grand Rapids": { ru: "Гранд-Рапидс", ja: "グランドラピッズ", ko: "그랜드래피즈" },
  // ── Quebec, written the way it is in French ──────────────────────────────────
  "Trois Rivieres": { fr: "Trois-Rivières", de: "Trois-Rivières", nl: "Trois-Rivières", it: "Trois-Rivières", pt: "Trois-Rivières", es: "Trois-Rivières" },
  "Riviere-du-Loup": { fr: "Rivière-du-Loup", de: "Rivière-du-Loup", nl: "Rivière-du-Loup", es: "Río del Lobo", it: "Fiume del Lupo", pt: "Rio do Lobo" },
  "Sept-Iles": { fr: "Sept-Îles", de: "Sept-Îles", nl: "Sept-Îles", es: "Siete Islas", it: "Sette Isole", pt: "Sete Ilhas" },
  "Val d'Or": { fr: "Val-d'Or", de: "Val-d'Or", nl: "Val-d'Or", es: "Valle de Oro", it: "Val d'Oro", pt: "Vale de Ouro" },
  "St.-Jerome": { fr: "Saint-Jérôme", de: "Saint-Jérôme", nl: "Saint-Jérôme", es: "San Jerónimo", it: "San Girolamo", pt: "São Jerônimo" },
  "Saint-Georges": { fr: "Saint-Georges", es: "San Jorge", it: "San Giorgio", pt: "São Jorge" },
  "Baie-Comeau": { fr: "Baie-Comeau", es: "Bahía Comeau" },
  // the Spanish of Puerto Rico, Cuba and Mexico, written in full

};

/** The saints of "St. X" names: [es, fr, it, pt, la, oe]. Latin names the town after the saint's shrine, as Fanum Sancti Ludovici. */
const SAINT: Record<string, [string, string, string, string, string, string]> = {
  paul: ["San Pablo", "Saint-Paul", "San Paolo", "São Paulo", "Fanum Sancti Pauli", "Sanct Pāwel"],
  louis: ["San Luis", "Saint-Louis", "Saint Louis", "Saint Louis", "Fanum Sancti Ludovici", "Sanct Hlūdwīg"],
  joseph: ["San José", "Saint-Joseph", "San Giuseppe", "São José", "Fanum Sancti Iosephi", "Sanct Iosep"],
  charles: ["San Carlos", "Saint-Charles", "San Carlo", "São Carlos", "Fanum Sancti Caroli", "Sanct Ceorl"],
  george: ["San Jorge", "Saint-Georges", "San Giorgio", "São Jorge", "Fanum Sancti Georgii", "Sanct Geōrius"],
  augustine: ["San Agustín", "Saint-Augustin", "Sant'Agostino", "Santo Agostinho", "Fanum Sancti Augustini", "Sanct Augustīn"],
  cloud: ["San Clodoaldo", "Saint-Cloud", "San Clodoaldo", "São Clodoaldo", "Fanum Sancti Clodoaldi", "Sanct Hlōdweald"],
  john: ["San Juan", "Saint-Jean", "San Giovanni", "São João", "Fanum Sancti Ioannis", "Sanct Iōhannes"],
  jerome: ["San Jerónimo", "Saint-Jérôme", "San Girolamo", "São Jerônimo", "Fanum Sancti Hieronymi", "Sanct Hieronimus"],
  mary: ["Santa María", "Sainte-Marie", "Santa Maria", "Santa Maria", "Fanum Sanctae Mariae", "Sancte Marīe"],
  marie: ["Santa María", "Sainte-Marie", "Santa Maria", "Santa Maria", "Fanum Sanctae Mariae", "Sancte Marīe"],
  francis: ["San Francisco", "Saint-François", "San Francesco", "São Francisco", "Fanum Sancti Francisci", "Sanct Francisc"],
  francois: ["San Francisco", "Saint-François", "San Francesco", "São Francisco", "Fanum Sancti Francisci", "Sanct Francisc"],
  clair: ["Santa Clara", "Sainte-Claire", "Santa Chiara", "Santa Clara", "Fanum Sanctae Clarae", "Sancte Clāre"],
  lucie: ["Santa Lucía", "Sainte-Lucie", "Santa Lucia", "Santa Luzia", "Fanum Sanctae Luciae", "Sancte Lūcie"],
  martin: ["San Martín", "Saint-Martin", "San Martino", "São Martinho", "Fanum Sancti Martini", "Sanct Martīn"],
  bernard: ["San Bernardo", "Saint-Bernard", "San Bernardo", "São Bernardo", "Fanum Sancti Bernardi", "Sanct Beornheard"],
  helena: ["Santa Elena", "Sainte-Hélène", "Sant'Elena", "Santa Helena", "Fanum Sanctae Helenae", "Sancte Elene"],
  james: ["Santiago", "Saint-Jacques", "San Giacomo", "São Tiago", "Fanum Sancti Iacobi", "Sanct Iācob"],
  thomas: ["Santo Tomás", "Saint-Thomas", "San Tommaso", "São Tomé", "Fanum Sancti Thomae", "Sanct Tōmas"],
  lawrence: ["San Lorenzo", "Saint-Laurent", "San Lorenzo", "São Lourenço", "Fanum Sancti Laurentii", "Sanct Lāwrentius"],
  croix: ["Santa Cruz", "Sainte-Croix", "Santa Croce", "Santa Cruz", "Fanum Sanctae Crucis", "Hālig Rōd"],
  genevieve: ["Santa Genoveva", "Sainte-Geneviève", "Santa Genoveffa", "Santa Genoveva", "Fanum Sanctae Genovefae", "Sancte Genofefe"],
  michael: ["San Miguel", "Saint-Michel", "San Michele", "São Miguel", "Fanum Sancti Michaelis", "Sanct Mihhael"],
  andrew: ["San Andrés", "Saint-André", "Sant'Andrea", "Santo André", "Fanum Sancti Andreae", "Sanct Andrēas"],
  anthony: ["San Antonio", "Saint-Antoine", "Sant'Antonio", "Santo António", "Fanum Sancti Antonii", "Sanct Antōnius"],
  albans: ["San Albano", "Saint-Alban", "Sant'Albano", "Santo Albano", "Fanum Sancti Albani", "Sanct Albān"],
  peter: ["San Pedro", "Saint-Pierre", "San Pietro", "São Pedro", "Fanum Sancti Petri", "Sanct Petrus"],
  landry: ["San Landerico", "Saint-Landry", "San Landerico", "São Landerico", "Fanum Sancti Landerici", "Sanct Landrīc"],
  tammany: ["San Tammany", "Saint-Tammany", "San Tammany", "São Tammany", "Fanum Sancti Tamanendi", "Sanct Tamanend"],
};
const SAINT_COL: Partial<Record<ReadAs, number>> = { es: 0, tl: 0, fr: 1, it: 2, pt: 3, la: 4, oe: 5 };

/** "St. Paul", "Saint John", "Ste. Genevieve", "St. John's" → the saint's name in the language, or "". */
export function saintName(name: string, id: ReadAs): string {
  const col = SAINT_COL[id];
  if (col === undefined) return "";
  const m = /^(?:St|Saint|Ste|Sainte)\.?[\s-]+(.+)$/i.exec(name.trim());
  if (!m) return "";
  const k = m[1].toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/['’]/g, "'");
  const row = SAINT[k] ?? SAINT[k.replace(/'s$/, "")] ?? SAINT[k.replace(/s$/, "")];
  return row ? row[col] : "";
}

/**
 * Spanish and French names the data writes without accents. Languages written in the Latin
 * alphabet (other than English and its varieties) write them in full.
 */
export const ACCENTED: Record<string, string> = {
  "Ciudad Juarez": "Ciudad Juárez", Mazatlan: "Mazatlán", Culiacan: "Culiacán", Torreon: "Torreón", Camaguey: "Camagüey", Holguin: "Holguín",
  Guantanamo: "Guantánamo", "Pinar del Rio": "Pinar del Río", Mayaguez: "Mayagüez", Merida: "Mérida", Cucuta: "Cúcuta", Maturin: "Maturín",
  Cumana: "Cumaná", "Gomez Palacio": "Gómez Palacio", "San Cristobal": "San Cristóbal", "Ciudad Bolivar": "Ciudad Bolívar",
  "Ciudad Obregon": "Ciudad Obregón", "Ciudad Constitucion": "Ciudad Constitución", "Nacozari de Garcia": "Nacozari de García",
  Caibarien: "Caibarién", Guines: "Güines", Moron: "Morón", "Sancti Spiritus": "Sancti Spíritus", "Ciego de Avila": "Ciego de Ávila",
  Colon: "Colón", Cuauhtemoc: "Cuauhtémoc", "Puerto Carreno": "Puerto Carreño", "San Juan De Los Morros": "San Juan de los Morros",
  Maiquetia: "Maiquetía", "La Asuncion": "La Asunción", Inirida: "Inírida", "Agana": "Agaña", "Antiguo Morelos": "Antiguo Morelos",
  "San Antonio de los Banos": "San Antonio de los Baños", Guamuchil: "Guamúchil", Mexicali: "Mexicali", Leon: "León", Queretaro: "Querétaro",
  Matamoros: "Matamoros", "Ciudad Guayana": "Ciudad Guayana", Barinas: "Barinas", Tucupita: "Tucupita", Carupano: "Carúpano",
  Chaguaramas: "Chaguaramas", Huatabampo: "Huatabampo", Calabozo: "Calabozo", Montemorelos: "Montemorelos", "Puerto la Cruz": "Puerto La Cruz",
  Chicoutimi: "Chicoutimi", "Riviere-du-Loup": "Rivière-du-Loup", "Trois Rivieres": "Trois-Rivières", "Sept-Iles": "Sept-Îles",
  "Val d'Or": "Val-d'Or", "St.-Jerome": "Saint-Jérôme", Montreal: "Montréal", Quebec: "Québec",
};
const ACCENT_LANGS = new Set<ReadAs>(["es", "fr", "it", "pt", "de", "nl", "tl"]);
export function accented(name: string, id: ReadAs): string {
  return ACCENT_LANGS.has(id) ? ACCENTED[name] ?? "" : "";
}
