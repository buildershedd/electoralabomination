import { createContext, useContext, useMemo, type ReactNode, createElement } from "react";
import { PARTIES, type PartyId, type PartyMeta } from "./parties";

export type Lang = "en" | "es" | "de" | "la" | "fr" | "it" | "ru" | "he" | "oe";

export const LANGUAGES: Array<{ code: Lang; label: string; flag: string }> = [
  { code: "en", label: "English",     flag: "EN" },
  { code: "es", label: "Español",     flag: "ES" },
  { code: "de", label: "Deutsch",     flag: "DE" },
  { code: "la", label: "Latina",      flag: "LA" },
  { code: "fr", label: "Français",    flag: "FR" },
  { code: "it", label: "Italiano",    flag: "IT" },
  { code: "ru", label: "Русский",     flag: "RU" },
  { code: "he", label: "עברית",       flag: "HE" },
  { code: "oe", label: "Ænglisc",     flag: "OE" },
];

const LOCALE: Record<Lang, string> = {
  en: "en-US",
  es: "es-ES",
  de: "de-DE",
  la: "en-US",
  fr: "fr-FR",
  it: "it-IT",
  ru: "ru-RU",
  he: "he-IL",
  oe: "en-US",
};

export type MessageKey =
  | "appTitle"
  | "subtitleSeats"
  | "hypothetical"
  | "tied"
  | "houseSize"
  | "houseSizeQuestion"
  | "houseSizeDesc"
  | "today"
  | "wyomingRule"
  | "compact"
  | "method"
  | "methodQuestion"
  | "methodDesc"
  | "methodPR"
  | "methodFPTP"
  | "methodMixed"
  | "methodWTA"
  | "methodPRSub"
  | "methodFPTPSub"
  | "methodMixedSub"
  | "methodWTASub"
  | "language"
  | "voteMajority"
  | "voteMinority"
  | "seatShifts"
  | "tiedStates"
  | "whatIfEditors"
  | "reshapeElectorate"
  | "reshapeDesc"
  | "active"
  | "boostShrink"
  | "boostShrinkDesc"
  | "resetAll"
  | "removedHeader"
  | "restoreLabel"
  | "allRemoved"
  | "removeFromModel"
  | "increase"
  | "decrease"
  | "shareAdjustment"
  | "geographicMap"
  | "geographicMapDesc"
  | "clearSelection"
  | "drillIntoState"
  | "drillIntoStateDesc"
  | "tip1"
  | "tip2"
  | "tip4"
  | "tip5"
  | "raceTracker"
  | "seatShiftsBaseline"
  | "demGains"
  | "noDem"
  | "gopGains"
  | "noGop"
  | "minorPartyShifts"
  | "noMinorParty"
  | "mostBalanced"
  | "pluralityNear50"
  | "noStatesQualify"
  | "seatAllocation"
  | "voteShareAndSeats"
  | "baseline"
  | "noActiveParties"
  | "hungHouse"
  | "majoritySuffix"
  | "majorityLabel"
  | "closeStatePanel"
  | "clickToDrillIn"
  | "mapAriaLabel"
  | "insetHawaii"
  | "insetEastAsia"
  | "insetPhilippines"
  | "insetVenezuela"
  | "insetGuam"
  | "insetSamoa"
  | "fullscreenEnter"
  | "fullscreenExit"
  | "expandedSection"
  | "expandedQuestion"
  | "expandedDesc"
  | "expandedTitleOn"
  | "expandedTitleOff"
  | "footer"
  | "seatSingular"
  | "seatPlural"
  | "pviPrefix"
  | "partyD"
  | "partyR"
  | "partyL"
  | "partyG"
  | "partyC"
  | "partyF"
  | "partyP"
  | "perStateSuffix"
  | "pointsSuffix"
  | "ideologyEdit"
  | "ideologyEditDesc"
  | "economicAxis"
  | "culturalAxis"
  | "abstainNote"
  | "farLeft"
  | "leftLabel"
  | "ctrLeft"
  | "ctr"
  | "ctrRight"
  | "rightLabel"
  | "farRight"
  | "coalition"
  | "opposition"
  | "coalitionSuffix"
  | "coalitionTooltip"
  | "editPartyBtn"
  | "createPartyBtn"
  | "editPartyTitle"
  | "newPartyTitle"
  | "partyNameLabel"
  | "partyNamePlaceholder"
  | "partyShortLabel"
  | "partyShortPlaceholder"
  | "colorLabel"
  | "presetsLabel"
  | "customColorLabel"
  | "econPositionLabel"
  | "diplPositionLabel"
  | "cultPositionLabel"
  | "saveBtn"
  | "cancelBtn"
  | "deletePartyBtn"
  | "noFreeSlots"
  | "closeDialog"
  | "partyNameRequired"
  | "majorPartySystem"
  | "majorPartySystemDesc"
  | "toggleMajorParty"
  | "on"
  | "off"
  | "econImpLabel"
  | "diplImpLabel"
  | "cultImpLabel"
  | "stateIdeologyHeader"
  | "positionHeader"
  | "importanceHeader"
  | "axisEcon"
  | "axisDipl"
  | "axisCult"
  | "impLow"
  | "impMedium"
  | "impHigh"
  | "copyLink"
  | "linkCopied"
  | "seatingChart"
  | "mini"
  | "rounded"
  | "electors"
  | "bigChamber"
  | "apportionSection"
  | "huntingtonHill"
  | "equalState"
  | "equalStateDesc"
  | "scenarioTitleLabel"
  | "scenarioTitlePlaceholder"
  | "scenarioNoteLabel"
  | "scenarioNotePlaceholder"
  | "editScenarioTitle"
  | "saveScenarioTitle"
  | "nationalOverview"
  | "electionMode"
  | "electionModeQuestion"
  | "electionModeDesc"
  | "modeHouse"
  | "modeSenate"
  | "modePresidential"
  | "modeHouseSub"
  | "modeSenateSub"
  | "modePresidentialSub"
  | "predictionMode"
  | "predictionModeQuestion"
  | "predModel"
  | "predFrozen"
  | "predModelSub"
  | "predFrozenSub"
  | "pureAbomination"
  | "pureAbominationSub"
  | "seats"
  | "seatingChartSkipped"
  | "meltIt"
  | "majorPartyScale"
  | "majorPartyScaleDesc"
  | "electoralVotePlural"
  | "electoralVoteAllocation"
  | "theme"
  | "themeLight"
  | "themeDark"
  | "themeRwb"
  | "themeRoma";

const en: Record<MessageKey, string> = {
  appTitle: "Electoral Abomination",
  subtitleSeats: "Each state's seats split per the chosen allocation method ·",
  hypothetical: "hypothetical seats",
  tied: "Tied",
  houseSize: "House Size",
  houseSizeQuestion: "How many seats are we apportioning?",
  houseSizeDesc:
    "Apportioned among the 50 states by Huntington–Hill (2020 Census), then split within each state by the selected allocation method.",
  today: "Today",
  wyomingRule: "Wyoming Rule × ~25",
  compact: "Compact",
  method: "Allocation Method",
  methodQuestion: "How should each state's seats be allocated?",
  methodDesc:
    "Choose how each state divides its delegation: full PR, single-member-district FPTP (cube law), a 50/50 mix, or pure winner-take-all.",
  methodPR: "Proportional",
  methodFPTP: "FPTP",
  methodMixed: "Mixed",
  methodWTA: "Winner-Take-All",
  methodPRSub: "D'Hondt PR",
  methodFPTPSub: "Cube law",
  methodMixedSub: "Half PR + half FPTP",
  methodWTASub: "Plurality wins all",
  language: "Language",
  voteMajority: "Vote Majority",
  voteMinority: "Vote Minority",
  seatShifts: "Seat shifts",
  tiedStates: "Tied states",
  whatIfEditors: "What-if editors",
  reshapeElectorate: "Reshape the electorate",
  reshapeDesc: "Boost or shrink any party, or remove parties from the model.",
  active: "active",
  boostShrink: "Boost or shrink each party's national share",
  boostShrinkDesc:
    "Each slider adds (or removes) percentage points from that party's national share. The other parties absorb the difference proportionally.",
  resetAll: "Reset all",
  removedHeader: "Removed parties · click to restore",
  restoreLabel: "+ Restore",
  allRemoved: "All parties are removed. Restore one below to start allocating seats.",
  removeFromModel: "Remove {party} from the model",
  increase: "Increase {party}",
  decrease: "Decrease {party}",
  shareAdjustment: "{party} share adjustment, percentage points",
  geographicMap: "Geographic map",
  geographicMapDesc: "States colored by plurality party · Click to drill down",
  clearSelection: "Clear selection",
  drillIntoState: "Drill into a state",
  drillIntoStateDesc:
    "Click any state to see its statewide vote shares for every active party and the resulting seat allocation.",
  tip1: "Use the per-party sliders to shift each party's national share",
  tip2: "Click the × on any row to remove that party from the model",
  tip4: "Switch to 11,048 seats — minor parties become meaningful",
  tip5: "Tied states are blended from the colors of the tied parties",
  raceTracker: "Race Tracker",
  seatShiftsBaseline: "Seat shifts vs. baseline",
  demGains: "Dem gains",
  noDem: "No Dem seat gains",
  gopGains: "GOP gains",
  noGop: "No GOP seat gains",
  minorPartyShifts: "Minor-party shifts",
  noMinorParty: "No minor-party movement",
  mostBalanced: "Most balanced",
  pluralityNear50: "Plurality near 50%",
  noStatesQualify: "No states qualify",
  seatAllocation: "Seat allocation",
  voteShareAndSeats: "Vote share & seats",
  baseline: "Baseline",
  noActiveParties: "No active parties — restore one in the editor below.",
  hungHouse: "Hung House · plurality {n}",
  majoritySuffix: "Majority · {n}",
  majorityLabel: "Majority: {n} seats",
  closeStatePanel: "Close state panel",
  clickToDrillIn: "Click to drill in",
  mapAriaLabel: "Map of US House delegations by state",
  insetHawaii: "Hawaii",
  insetEastAsia: "East Asia",
  insetPhilippines: "Philippines",
  insetVenezuela: "Venezuela",
  insetGuam: "Guam & CNMI",
  insetSamoa: "American Samoa",
  fullscreenEnter: "Fullscreen",
  fullscreenExit: "Exit fullscreen",
  expandedSection: "Expanded US",
  expandedQuestion: "Include 129 entities?",
  expandedDesc:
    "Adds 10 Canadian provinces, the merged Northern Territories, Mexico's 32 states, Puerto Rico & Virgin Islands, American Samoa, Guam & CNMI, Venezuela, Cuba, the Dominican Republic, Haiti, Jamaica, the Bahamas, South Korea, North Korea, Japan, the Philippines, Greenland, Central America, the rest of the Caribbean, Britain (England, Scotland, Wales, Northern Ireland and Cornwall), Ireland and Iceland to all modes. Wyoming Rule becomes {wyoming} seats. Frozen (2024) baseline falls back to synthetic for non-US entities.",
  expandedTitleOn: "Switch to standard 50-state mode",
  expandedTitleOff: "Switch to 129-entity Expanded US mode",
  footer:
    "Illustrative model · Statewide vote shares synthesized from each state's PVI plus regional third-party baselines. Demographic profiles are approximate.",
  seatSingular: "seat",
  seatPlural: "seats",
  pviPrefix: "PVI",
  partyD: "Democratic",
  partyR: "Republican",
  partyL: "Libertarian",
  partyG: "Green",
  partyC: "Constitution",
  partyF: "Reform",
  partyP: "Socialism & Liberation",
  perStateSuffix: "by State",
  pointsSuffix: "pts",
  ideologyEdit: "Edit Party Ideology",
  ideologyEditDesc: "Drag the sliders to reposition any party on the economic, diplomatic, and cultural axes. Removed parties redistribute by ideological proximity, so this changes how their voters flow.",
  economicAxis: "Economic",
  culturalAxis: "Cultural",
  abstainNote: "25 % of a removed party's voters abstain; 75 % flow to its 2 closest ideological neighbours.",
  farLeft: "Far Left",
  leftLabel: "Left",
  ctrLeft: "Center-Left",
  ctr: "Center",
  ctrRight: "Center-Right",
  rightLabel: "Right",
  farRight: "Far Right",
  coalition: "Coalition",
  opposition: "Opposition",
  coalitionSuffix: "Coalition · {n}",
  coalitionTooltip: "No single party holds a majority — the plurality party draws in its closest ideological neighbours to form a governing coalition.",
  editPartyBtn: "Edit {party}",
  createPartyBtn: "+ Create Party",
  editPartyTitle: "Edit Party",
  newPartyTitle: "Create New Party",
  partyNameLabel: "Party name",
  partyNamePlaceholder: "e.g. Working Families",
  partyShortLabel: "Short code",
  partyShortPlaceholder: "e.g. WFP",
  colorLabel: "Party colour",
  presetsLabel: "Presets",
  customColorLabel: "Custom",
  econPositionLabel: "Economic position",
  diplPositionLabel: "Diplomatic position",
  cultPositionLabel: "Cultural position",
  saveBtn: "Save",
  cancelBtn: "Cancel",
  deletePartyBtn: "Delete party",
  noFreeSlots: "All five user-party slots are in use. Delete an existing custom party first.",
  closeDialog: "Close",
  partyNameRequired: "Please enter a party name.",
  majorPartySystem: "Major Party System",
  majorPartySystemDesc: "Applies structural advantages to major parties and disadvantages to minor parties, reflecting real-world ballot-access and name-recognition dynamics.",
  toggleMajorParty: "Toggle major party status",
  on: "On",
  off: "Off",
  econImpLabel: "Economic axis weight",
  diplImpLabel: "Diplomatic axis weight",
  cultImpLabel: "Cultural axis weight",
  stateIdeologyHeader: "State Ideology",
  positionHeader: "Position",
  importanceHeader: "Axis Weights",
  axisEcon: "Econ",
  axisDipl: "Dipl",
  axisCult: "Cult",
  impLow: "Low",
  impMedium: "Medium",
  impHigh: "High",
  copyLink: "Copy link",
  linkCopied: "Copied!",
  seatingChart: "Seating Chart",
  mini: "Mini",
  rounded: "Rounded",
  electors: "Electors",
  bigChamber: "~2× today",
  apportionSection: "State Apportionment",
  huntingtonHill: "Huntington–Hill",
  equalState: "Equal by State",
  equalStateDesc: "Every state gets equal seats regardless of population.",
  scenarioTitleLabel: "Scenario title",
  scenarioTitlePlaceholder: "e.g. What if Democrats ran a more left-wing candidate?",
  scenarioNoteLabel: "Note",
  scenarioNotePlaceholder: "Add context or explanation…",
  editScenarioTitle: "Edit title",
  saveScenarioTitle: "Save",
  nationalOverview: "National Overview",
  electionMode: "Election",
  electionModeQuestion: "Which body are we electing?",
  electionModeDesc:
    "Switch the simulation between the U.S. House, Senate, and Electoral College.",
  modeHouse: "House",
  modeSenate: "Senate",
  modePresidential: "Presidential",
  modeHouseSub: "Apportioned by population",
  modeSenateSub: "2 per state · 100 total",
  modePresidentialSub: "House + 2 per state",
  predictionMode: "Prediction Mode",
  predictionModeQuestion: "How are vote shares decided?",
  predModel: "New",
  predFrozen: "Old",
  predModelSub: "Synthetic baseline from the 3D ideology model.",
  predFrozenSub: "Real 2024 results as the starting point. Sliders still apply.",
  pureAbomination: "Pure Abomination",
  pureAbominationSub: "100,000 seats — please don't",
  seats: "seats",
  seatingChartSkipped:
    "Seating chart skipped — {n} seats would melt your browser. See the composition bar above.",
  meltIt: "Melt it!",
  majorPartyScale: "Effect strength",
  majorPartyScaleDesc:
    "Scales how strongly the Major-Party System tilts results. 0% turns it off, 100% is the historical default, 200% doubles it.",
  electoralVotePlural: "electoral votes",
  electoralVoteAllocation: "Electoral Vote Allocation",
  theme: "Theme",
  themeLight: "Light",
  themeDark: "Dark",
  themeRwb: "Red, White & Blue",
  themeRoma: "Roma",
};

const es: Record<MessageKey, string> = {
  appTitle: "Abominación Electoral",
  subtitleSeats: "Escaños de cada estado repartidos según el método elegido ·",
  hypothetical: "escaños hipotéticos",
  tied: "Empate",
  houseSize: "Tamaño de la Cámara",
  houseSizeQuestion: "¿Cuántos escaños estamos repartiendo?",
  houseSizeDesc:
    "Repartidos entre los 50 estados por Huntington–Hill (Censo 2020), y dentro de cada estado según el método de asignación seleccionado.",
  today: "Actual",
  wyomingRule: "Regla Wyoming × ~25",
  compact: "Reducida",
  method: "Método de asignación",
  methodQuestion: "¿Cómo se reparten los escaños de cada estado?",
  methodDesc:
    "Elige cómo divide cada estado su delegación: PR pura, FPTP de distrito único (ley del cubo), una mezcla 50/50, o el ganador se lo lleva todo.",
  methodPR: "Proporcional",
  methodFPTP: "Mayoritario",
  methodMixed: "Mixto",
  methodWTA: "Ganador único",
  methodPRSub: "PR D'Hondt",
  methodFPTPSub: "Ley del cubo",
  methodMixedSub: "Mitad PR + mitad mayoritario",
  methodWTASub: "El ganador se lo lleva todo",
  language: "Idioma",
  voteMajority: "Voto Mayoría",
  voteMinority: "Voto Minoría",
  seatShifts: "Cambios de escaños",
  tiedStates: "Estados empatados",
  whatIfEditors: "Editores hipotéticos",
  reshapeElectorate: "Reconfigura el electorado",
  reshapeDesc:
    "Refuerza o reduce cualquier partido o retira partidos del modelo.",
  active: "activo(s)",
  boostShrink: "Refuerza o reduce la cuota nacional de cada partido",
  boostShrinkDesc:
    "Cada control suma o resta puntos porcentuales a ese partido. Los demás partidos absorben la diferencia proporcionalmente.",
  resetAll: "Restablecer",
  removedHeader: "Partidos retirados · pulsa para restaurar",
  restoreLabel: "+ Restaurar",
  allRemoved: "Todos los partidos están retirados. Restaura uno para asignar escaños.",
  removeFromModel: "Retirar {party} del modelo",
  increase: "Aumentar {party}",
  decrease: "Reducir {party}",
  shareAdjustment: "Ajuste de cuota de {party}, en puntos porcentuales",
  geographicMap: "Mapa geográfico",
  geographicMapDesc: "Estados coloreados por partido vencedor · Pulsa para detalles",
  clearSelection: "Quitar selección",
  drillIntoState: "Explora un estado",
  drillIntoStateDesc:
    "Pulsa cualquier estado para ver sus cuotas de voto y la asignación de escaños resultante.",
  tip1: "Usa los controles para mover la cuota nacional de cada partido",
  tip2: "Pulsa la × de cualquier fila para retirar ese partido",
  tip4: "Cambia a 11.048 escaños — los partidos pequeños cuentan",
  tip5: "Los estados empatados se pintan mezclando los colores de los líderes",
  raceTracker: "Marcador",
  seatShiftsBaseline: "Cambios de escaños vs. base",
  demGains: "Ganancia D",
  noDem: "Sin ganancia D",
  gopGains: "Ganancia R",
  noGop: "Sin ganancia R",
  minorPartyShifts: "Cambios menores",
  noMinorParty: "Sin movimiento menor",
  mostBalanced: "Más equilibrados",
  pluralityNear50: "Mayoría cerca del 50 %",
  noStatesQualify: "Ningún estado cumple",
  seatAllocation: "Asignación de escaños",
  voteShareAndSeats: "Voto y escaños",
  baseline: "Base",
  noActiveParties: "Sin partidos activos — restaura uno en el editor de abajo.",
  hungHouse: "Cámara dividida · ventaja {n}",
  majoritySuffix: "Mayoría · {n}",
  majorityLabel: "Mayoría: {n} escaños",
  closeStatePanel: "Cerrar panel del estado",
  clickToDrillIn: "Pulsa para detalles",
  mapAriaLabel: "Mapa de delegaciones de la Cámara por estado",
  insetHawaii: "Hawái",
  insetEastAsia: "Asia Oriental",
  insetPhilippines: "Filipinas",
  insetVenezuela: "Venezuela",
  insetGuam: "Guam y NMI",
  insetSamoa: "Samoa Americana",
  fullscreenEnter: "Pantalla completa",
  fullscreenExit: "Salir de pantalla completa",
  expandedSection: "EE. UU. ampliado",
  expandedQuestion: "¿Incluir 129 entidades?",
  expandedDesc:
    "Añade 10 provincias canadienses, los Territorios del Norte unificados, los 32 estados de México, Puerto Rico e Islas Vírgenes, Samoa Americana, Guam y NMI, Venezuela, Cuba, la República Dominicana, Haití, Jamaica, las Bahamas, Corea del Sur, Corea del Norte, Japón, Filipinas y Groenlandia a todos los modos. La Regla de Wyoming pasa a {wyoming} escaños. La base fija (2024) usa la sintética para entidades no estadounidenses.",
  expandedTitleOn: "Cambiar al modo estándar de 50 estados",
  expandedTitleOff: "Cambiar al modo ampliado de 129 entidades",
  footer:
    "Modelo ilustrativo · Cuotas estatales sintetizadas a partir del PVI más bases regionales de terceros partidos. Perfiles demográficos aproximados.",
  seatSingular: "escaño",
  seatPlural: "escaños",
  pviPrefix: "PVI",
  partyD: "Demócrata",
  partyR: "Republicano",
  partyL: "Libertario",
  partyG: "Verde",
  partyC: "Constitucional",
  partyF: "Reforma",
  partyP: "Socialismo y Liberación",
  perStateSuffix: "por estado",
  pointsSuffix: "pp",
  ideologyEdit: "Editar ideología del partido",
  ideologyEditDesc: "Mueve los controles para reposicionar cualquier partido en los ejes económico, diplomático y cultural. Los partidos eliminados redistribuyen sus votos por proximidad ideológica, así que esto cambia hacia dónde fluyen.",
  economicAxis: "Económico",
  culturalAxis: "Cultural",
  abstainNote: "El 25 % de los votantes de un partido retirado se abstiene; el 75 % va a sus 2 vecinos ideológicos más cercanos.",
  farLeft: "Extrema izquierda",
  leftLabel: "Izquierda",
  ctrLeft: "Centro-izquierda",
  ctr: "Centro",
  ctrRight: "Centro-derecha",
  rightLabel: "Derecha",
  farRight: "Extrema derecha",
  coalition: "Coalición",
  opposition: "Oposición",
  coalitionSuffix: "Coalición · {n}",
  coalitionTooltip: "Ningún partido tiene mayoría absoluta — el partido más votado incorpora a sus vecinos ideológicos más cercanos para formar una coalición de gobierno.",
  editPartyBtn: "Editar {party}",
  createPartyBtn: "+ Crear partido",
  editPartyTitle: "Editar partido",
  newPartyTitle: "Crear nuevo partido",
  partyNameLabel: "Nombre del partido",
  partyNamePlaceholder: "p. ej. Familias Trabajadoras",
  partyShortLabel: "Código corto",
  partyShortPlaceholder: "p. ej. WFP",
  colorLabel: "Color del partido",
  presetsLabel: "Predefinidos",
  customColorLabel: "Personalizado",
  econPositionLabel: "Posición económica",
  diplPositionLabel: "Posición diplomática",
  cultPositionLabel: "Posición cultural",
  saveBtn: "Guardar",
  cancelBtn: "Cancelar",
  deletePartyBtn: "Eliminar partido",
  noFreeSlots: "Las cinco plazas de partido personalizado están ocupadas. Elimina uno existente primero.",
  closeDialog: "Cerrar",
  partyNameRequired: "Introduce un nombre para el partido.",
  majorPartySystem: "Sistema de Partido Mayor",
  majorPartySystemDesc: "Aplica ventajas estructurales a los partidos mayores y desventajas a los menores, reflejando las dinámicas reales de acceso a boletas y reconocimiento de nombre.",
  toggleMajorParty: "Alternar estado de partido mayor",
  on: "Activado",
  off: "Desactivado",
  econImpLabel: "Peso del eje económico",
  diplImpLabel: "Peso del eje diplomático",
  cultImpLabel: "Peso del eje cultural",
  stateIdeologyHeader: "Ideología del estado",
  positionHeader: "Posición",
  importanceHeader: "Pesos de ejes",
  axisEcon: "Econ",
  axisDipl: "Dipl",
  axisCult: "Cult",
  impLow: "Bajo",
  impMedium: "Medio",
  impHigh: "Alto",
  copyLink: "Copiar enlace",
  linkCopied: "¡Copiado!",
  seatingChart: "Disposición de Escaños",
  mini: "Mini",
  rounded: "Redondeada",
  electors: "Electores",
  bigChamber: "~2× actual",
  apportionSection: "Reparto Estatal",
  huntingtonHill: "Huntington–Hill",
  equalState: "Igual por Estado",
  equalStateDesc: "Cada estado recibe el mismo número de escaños.",
  scenarioTitleLabel: "Título del escenario",
  scenarioTitlePlaceholder: "p. ej. ¿Qué pasaría si los demócratas presentaran un candidato más de izquierda?",
  scenarioNoteLabel: "Nota",
  scenarioNotePlaceholder: "Añade contexto o explicación…",
  editScenarioTitle: "Editar título",
  saveScenarioTitle: "Guardar",
  nationalOverview: "Resumen Nacional",
  electionMode: "Elección",
  electionModeQuestion: "¿Qué órgano estamos eligiendo?",
  electionModeDesc:
    "Cambia la simulación entre la Cámara, el Senado y el Colegio Electoral.",
  modeHouse: "Cámara",
  modeSenate: "Senado",
  modePresidential: "Presidencial",
  modeHouseSub: "Repartida por población",
  modeSenateSub: "2 por estado · 100 en total",
  modePresidentialSub: "Cámara + 2 por estado",
  predictionMode: "Modo de Predicción",
  predictionModeQuestion: "¿Cómo se deciden los porcentajes de voto?",
  predModel: "Nuevo",
  predFrozen: "Antiguo",
  predModelSub: "Línea base sintética del modelo ideológico 3D.",
  predFrozenSub: "Resultados reales de 2024 como punto de partida. Los deslizadores siguen activos.",
  pureAbomination: "Abominación Pura",
  pureAbominationSub: "100.000 escaños — por favor no",
  seats: "escaños",
  seatingChartSkipped:
    "Diagrama omitido — {n} escaños fundirían tu navegador. Mira la barra de composición arriba.",
  meltIt: "¡Fúndelo!",
  majorPartyScale: "Intensidad del efecto",
  majorPartyScaleDesc:
    "Ajusta cuánto inclina los resultados el Sistema de Partido Mayor. 0% lo desactiva, 100% es el valor histórico, 200% lo duplica.",
  electoralVotePlural: "votos electorales",
  electoralVoteAllocation: "Asignación de Votos Electorales",
  theme: "Tema",
  themeLight: "Claro",
  themeDark: "Oscuro",
  themeRwb: "Rojo, Blanco y Azul",
  themeRoma: "Roma",
};

const de: Record<MessageKey, string> = {
  appTitle: "Wahl-Abscheulichkeit",
  subtitleSeats: "Die Sitze jedes Staates nach gewähltem Verfahren verteilt ·",
  hypothetical: "hypothetische Sitze",
  tied: "Gleichstand",
  houseSize: "Hausgröße",
  houseSizeQuestion: "Wie viele Sitze verteilen wir?",
  houseSizeDesc:
    "Aufgeteilt auf die 50 Staaten nach Huntington–Hill (Volkszählung 2020) und dann innerhalb jedes Staates nach der gewählten Methode verteilt.",
  today: "Heute",
  wyomingRule: "Wyoming-Regel × ~25",
  compact: "Kompakt",
  method: "Sitzverteilungsmethode",
  methodQuestion: "Wie sollen die Sitze pro Staat vergeben werden?",
  methodDesc:
    "Wähle, wie jeder Staat seine Delegation aufteilt: vollständige Verhältniswahl, FPTP nach Kubikgesetz, eine 50/50-Mischung oder reines „Sieger erhält alle“.",
  methodPR: "Proportional",
  methodFPTP: "Mehrheitswahl",
  methodMixed: "Gemischt",
  methodWTA: "Sieger erhält alles",
  methodPRSub: "D'Hondt-PR",
  methodFPTPSub: "Kubikgesetz",
  methodMixedSub: "Halb PR + halb FPTP",
  methodWTASub: "Mehrheit gewinnt alles",
  language: "Sprache",
  voteMajority: "Mehrheitsstimmen",
  voteMinority: "Minderheitsstimmen",
  seatShifts: "Sitzverschiebungen",
  tiedStates: "Gleichstandstaaten",
  whatIfEditors: "Was-wäre-wenn-Editoren",
  reshapeElectorate: "Wählerschaft umformen",
  reshapeDesc:
    "Stärke oder verkleinere eine Partei oder entferne Parteien aus dem Modell.",
  active: "aktiv",
  boostShrink: "Erhöhe oder verringere den nationalen Stimmenanteil jeder Partei",
  boostShrinkDesc:
    "Jeder Regler addiert oder subtrahiert Prozentpunkte vom Anteil dieser Partei. Die übrigen Parteien gleichen die Differenz proportional aus.",
  resetAll: "Zurücksetzen",
  removedHeader: "Entfernte Parteien · zum Wiederherstellen klicken",
  restoreLabel: "+ Wiederherstellen",
  allRemoved: "Alle Parteien sind entfernt. Stelle eine wieder her, um Sitze zu vergeben.",
  removeFromModel: "{party} aus dem Modell entfernen",
  increase: "{party} erhöhen",
  decrease: "{party} verringern",
  shareAdjustment: "Anteilskorrektur für {party}, Prozentpunkte",
  geographicMap: "Geografische Karte",
  geographicMapDesc: "Staaten nach Mehrheitspartei eingefärbt · Klicken für Details",
  clearSelection: "Auswahl aufheben",
  drillIntoState: "In einen Staat eintauchen",
  drillIntoStateDesc:
    "Klicke auf einen Staat, um Stimmenanteile pro Partei und die resultierende Sitzverteilung zu sehen.",
  tip1: "Verwende die Regler, um den nationalen Anteil jeder Partei zu verschieben",
  tip2: "Klicke auf das × in einer Zeile, um die Partei zu entfernen",
  tip4: "Wechsle zu 11.048 Sitzen — kleine Parteien werden bedeutsam",
  tip5: "Gleichstandstaaten werden aus den Farben der führenden Parteien gemischt",
  raceTracker: "Rennverfolger",
  seatShiftsBaseline: "Sitzverschiebungen ggü. Basis",
  demGains: "D-Gewinne",
  noDem: "Keine D-Gewinne",
  gopGains: "R-Gewinne",
  noGop: "Keine R-Gewinne",
  minorPartyShifts: "Verschiebungen Kleinparteien",
  noMinorParty: "Keine Bewegung bei Kleinparteien",
  mostBalanced: "Am ausgeglichensten",
  pluralityNear50: "Mehrheit nahe 50 %",
  noStatesQualify: "Kein Staat erfüllt das",
  seatAllocation: "Sitzverteilung",
  voteShareAndSeats: "Stimmenanteil & Sitze",
  baseline: "Basis",
  noActiveParties: "Keine aktiven Parteien — stelle unten eine wieder her.",
  hungHouse: "Geteiltes Haus · Vorsprung {n}",
  majoritySuffix: "Mehrheit · {n}",
  majorityLabel: "Mehrheit: {n} Sitze",
  closeStatePanel: "Staaten-Panel schließen",
  clickToDrillIn: "Zum Detail klicken",
  mapAriaLabel: "Karte der Repräsentantenhausdelegationen nach Staat",
  insetHawaii: "Hawaii",
  insetEastAsia: "Ostasien",
  insetPhilippines: "Philippinen",
  insetVenezuela: "Venezuela",
  insetGuam: "Guam & NMI",
  insetSamoa: "Amerikanisch-Samoa",
  fullscreenEnter: "Vollbild",
  fullscreenExit: "Vollbild beenden",
  expandedSection: "Erweiterte USA",
  expandedQuestion: "129 Einheiten einbeziehen?",
  expandedDesc:
    "Fügt allen Modi 10 kanadische Provinzen, die zusammengelegten Nordterritorien, die 32 Bundesstaaten Mexikos, Puerto Rico und Jungferninseln, Amerikanisch-Samoa, Guam und NMI, Venezuela, Kuba, die Dominikanische Republik, Haiti, Jamaika, die Bahamas, Südkorea, Nordkorea, Japan, die Philippinen und Grönland hinzu. Die Wyoming-Regel ergibt {wyoming} Sitze. Die fixierte Basis (2024) fällt für Nicht-US-Einheiten auf die synthetische zurück.",
  expandedTitleOn: "Zum Standardmodus mit 50 Staaten wechseln",
  expandedTitleOff: "Zum erweiterten Modus mit 129 Einheiten wechseln",
  footer:
    "Illustratives Modell · Stimmenanteile aus dem PVI jedes Staates und regionalen Drittparteienbasislinien synthetisiert. Demografische Profile sind Näherungen.",
  seatSingular: "Sitz",
  seatPlural: "Sitze",
  pviPrefix: "PVI",
  partyD: "Demokraten",
  partyR: "Republikaner",
  partyL: "Libertäre",
  partyG: "Grüne",
  partyC: "Konstitutionelle",
  partyF: "Reformpartei",
  partyP: "Sozialismus & Befreiung",
  perStateSuffix: "pro Staat",
  pointsSuffix: "pp",
  ideologyEdit: "Parteiideologie bearbeiten",
  ideologyEditDesc: "Regler verschieben, um eine Partei auf den wirtschaftlichen, diplomatischen und kulturellen Achsen neu zu positionieren. Entfernte Parteien verteilen ihre Stimmen nach ideologischer Nähe — das ändert also, wohin diese Stimmen fließen.",
  economicAxis: "Wirtschaft",
  culturalAxis: "Kultur",
  abstainNote: "25 % der Wähler einer entfernten Partei enthalten sich; 75 % gehen zu den 2 ideologisch nächsten Parteien.",
  farLeft: "Ganz links",
  leftLabel: "Links",
  ctrLeft: "Mitte-links",
  ctr: "Mitte",
  ctrRight: "Mitte-rechts",
  rightLabel: "Rechts",
  farRight: "Ganz rechts",
  coalition: "Koalition",
  opposition: "Opposition",
  coalitionSuffix: "Koalition · {n}",
  coalitionTooltip: "Keine Partei hat eine absolute Mehrheit — die stärkste Partei holt ihre ideologisch nächsten Nachbarn in eine Regierungskoalition.",
  editPartyBtn: "{party} bearbeiten",
  createPartyBtn: "+ Partei anlegen",
  editPartyTitle: "Partei bearbeiten",
  newPartyTitle: "Neue Partei anlegen",
  partyNameLabel: "Parteiname",
  partyNamePlaceholder: "z. B. Arbeiterfamilien",
  partyShortLabel: "Kurzbezeichnung",
  partyShortPlaceholder: "z. B. WFP",
  colorLabel: "Parteifarbe",
  presetsLabel: "Voreinstellungen",
  customColorLabel: "Eigene",
  econPositionLabel: "Wirtschaftliche Position",
  diplPositionLabel: "Diplomatische Position",
  cultPositionLabel: "Kulturelle Position",
  saveBtn: "Speichern",
  cancelBtn: "Abbrechen",
  deletePartyBtn: "Partei löschen",
  noFreeSlots: "Alle fünf Benutzer-Parteiplätze sind belegt. Lösche zuerst eine eigene Partei.",
  closeDialog: "Schließen",
  partyNameRequired: "Bitte gib einen Parteinamen ein.",
  majorPartySystem: "Großparteiensystem",
  majorPartySystemDesc: "Verleiht großen Parteien strukturelle Vorteile und kleinen Parteien Nachteile, entsprechend den realen Zugangshürden und Bekanntheitsdynamiken.",
  toggleMajorParty: "Großparteistatus umschalten",
  on: "Ein",
  off: "Aus",
  econImpLabel: "Gewicht Wirtschaftsachse",
  diplImpLabel: "Gewicht Diplomachse",
  cultImpLabel: "Gewicht Kulturachse",
  stateIdeologyHeader: "Staatsideologie",
  positionHeader: "Position",
  importanceHeader: "Achsengewichte",
  axisEcon: "Wirt",
  axisDipl: "Dipl",
  axisCult: "Kult",
  impLow: "Niedrig",
  impMedium: "Mittel",
  impHigh: "Hoch",
  copyLink: "Link kopieren",
  linkCopied: "Kopiert!",
  seatingChart: "Sitzverteilung",
  mini: "Mini",
  rounded: "Gerundet",
  electors: "Wahlleute",
  bigChamber: "~2× heute",
  apportionSection: "Staatsaufteilung",
  huntingtonHill: "Huntington–Hill",
  equalState: "Gleich pro Staat",
  equalStateDesc: "Jeder Staat erhält dieselbe Sitzanzahl.",
  scenarioTitleLabel: "Szenariotitel",
  scenarioTitlePlaceholder: "z. B. Was wäre, wenn die Demokraten einen weiter links stehenden Kandidaten aufstellten?",
  scenarioNoteLabel: "Notiz",
  scenarioNotePlaceholder: "Kontext oder Erklärung hinzufügen…",
  editScenarioTitle: "Titel bearbeiten",
  saveScenarioTitle: "Speichern",
  nationalOverview: "Nationale Übersicht",
  electionMode: "Wahl",
  electionModeQuestion: "Welches Gremium wählen wir?",
  electionModeDesc:
    "Wechseln Sie zwischen Repräsentantenhaus, Senat und Wahlmännerkollegium.",
  modeHouse: "Repräsentantenhaus",
  modeSenate: "Senat",
  modePresidential: "Präsidial",
  modeHouseSub: "Nach Bevölkerung verteilt",
  modeSenateSub: "2 pro Staat · 100 insgesamt",
  modePresidentialSub: "Haus + 2 pro Staat",
  predictionMode: "Vorhersagemodus",
  predictionModeQuestion: "Wie werden Stimmenanteile bestimmt?",
  predModel: "Neu",
  predFrozen: "Alt",
  predModelSub: "Synthetische Basis aus dem 3D-Ideologiemodell.",
  predFrozenSub: "Tatsächliches Wahlergebnis 2024 als Ausgangspunkt. Regler bleiben aktiv.",
  pureAbomination: "Reine Abscheulichkeit",
  pureAbominationSub: "100.000 Sitze — bitte nicht",
  seats: "Sitze",
  seatingChartSkipped:
    "Sitzplan übersprungen — {n} Sitze würden Ihren Browser zum Schmelzen bringen. Siehe Verteilungsbalken oben.",
  meltIt: "Lass schmelzen!",
  majorPartyScale: "Effektstärke",
  majorPartyScaleDesc:
    "Regelt, wie stark das Großparteiensystem die Ergebnisse beeinflusst. 0% schaltet es aus, 100% ist der historische Wert, 200% verdoppelt es.",
  electoralVotePlural: "Wahlleute­stimmen",
  electoralVoteAllocation: "Verteilung der Wahlleute­stimmen",
  theme: "Thema",
  themeLight: "Hell",
  themeDark: "Dunkel",
  themeRwb: "Rot, Weiß & Blau",
  themeRoma: "Roma",
};

const la: Record<MessageKey, string> = {
  appTitle: "Abominatio Comitiorum",
  subtitleSeats: "Sedes cuiusque civitatis modo electo divisæ ·",
  hypothetical: "sedes hypotheticæ",
  tied: "Æquales",
  houseSize: "Magnitudo Cameræ",
  houseSizeQuestion: "Quot sedes distribuimus?",
  houseSizeDesc:
    "Inter quinquaginta civitates per methodum Huntington–Hill (Census MMXX) divisæ, deinde intra quamque civitatem secundum modum allocationis electum.",
  today: "Hodie",
  wyomingRule: "Regula Wyomingia × ~XXV",
  compact: "Brevis",
  method: "Methodus Allocationis",
  methodQuestion: "Quomodo sedes cuiusque civitatis distribuantur?",
  methodDesc:
    "Elige quomodo civitas legationem suam dividat: tota proportionalis, FPTP per legem cubicam, mixtio dimidia, aut victor omnia capit.",
  methodPR: "Proportionalis",
  methodFPTP: "Plurimis Vincens",
  methodMixed: "Mixta",
  methodWTA: "Victor Omnia Capit",
  methodPRSub: "D'Hondt PR",
  methodFPTPSub: "Lex cubica",
  methodMixedSub: "Dimidium PR + dimidium FPTP",
  methodWTASub: "Plurimis omnia",
  language: "Lingua",
  voteMajority: "Suffragia Maioris",
  voteMinority: "Suffragia Minoris",
  seatShifts: "Mutationes sedium",
  tiedStates: "Civitates æquales",
  whatIfEditors: "Editores Hypothetici",
  reshapeElectorate: "Reformatio populi",
  reshapeDesc:
    "Auge vel minue partem cuiusque factionis aut remove factiones de modello.",
  active: "activæ",
  boostShrink: "Auge vel minue partem nationalem cuiusque factionis",
  boostShrinkDesc:
    "Quisque regulator addit aut detrahit puncta percentualia. Cæteræ factiones differentiam proportionaliter absorbent.",
  resetAll: "Reficere",
  removedHeader: "Factiones remotæ · pulsa ad restituendum",
  restoreLabel: "+ Restituere",
  allRemoved: "Omnes factiones remotæ sunt. Restitue unam ad sedes distribuendas.",
  removeFromModel: "Removere {party} de modello",
  increase: "Augere {party}",
  decrease: "Minuere {party}",
  shareAdjustment: "Adjustamentum partis {party}, puncta percentualia",
  geographicMap: "Mappa Geographica",
  geographicMapDesc: "Civitates coloratæ secundum factionem victricem · Pulsa ad detegendum",
  clearSelection: "Tollere selectionem",
  drillIntoState: "Inspicere civitatem",
  drillIntoStateDesc:
    "Pulsa quamlibet civitatem ad videndas partes suffragiorum cuiusque factionis activæ et resultantem distributionem sedium.",
  tip1: "Utere regulatores ad transferendam partem nationalem cuiusque factionis",
  tip2: "Pulsa × in linea ad removendam factionem de modello",
  tip4: "Muta ad XI mille XLVIII sedes — factiones minores fiunt momentosæ",
  tip5: "Civitates æquales coloribus factionum æqualium miscentur",
  raceTracker: "Indicator Certaminis",
  seatShiftsBaseline: "Mutationes sedium contra basim",
  demGains: "Lucra D",
  noDem: "Nulla lucra D",
  gopGains: "Lucra R",
  noGop: "Nulla lucra R",
  minorPartyShifts: "Mutationes minores",
  noMinorParty: "Nullus motus factionum minorum",
  mostBalanced: "Maxime æquilibratæ",
  pluralityNear50: "Pluralitas prope L%",
  noStatesQualify: "Nulla civitas qualificat",
  seatAllocation: "Distributio sedium",
  voteShareAndSeats: "Suffragia & sedes",
  baseline: "Basis",
  noActiveParties: "Nullæ factiones activæ — restitue unam in editore infra.",
  hungHouse: "Camera Suspensa · pluralitas {n}",
  majoritySuffix: "Maioritas · {n}",
  majorityLabel: "Maioritas: {n} sedes",
  closeStatePanel: "Claudere tabulam civitatis",
  clickToDrillIn: "Pulsa ad inspiciendum",
  mapAriaLabel: "Mappa legationum Cameræ per civitates",
  insetHawaii: "Havaium",
  insetEastAsia: "Asia Orientalis",
  insetPhilippines: "Philippinae",
  insetVenezuela: "Venetiola",
  insetGuam: "Guama et CNMI",
  insetSamoa: "Samoa Americana",
  fullscreenEnter: "Tota Tabula",
  fullscreenExit: "Tabulam Relinquere",
  expandedSection: "Civitates Ampliatae",
  expandedQuestion: "CXXIX res includere?",
  expandedDesc:
    "Addit omnibus modis X provincias Canadenses, Territoria Septentrionalia coniuncta, XXXII civitates Mexici, Portum Divitem et Insulas Virginum, Samoam Americanam, Guamam et CNMI, Venetiolam, Cubam, Rempublicam Dominicanam, Haitiam, Iamaicam, Bahamas, Coream Australem, Coream Septentrionalem, Iaponiam, Philippinas, et Groenlandiam. Regula Vyomingiae fit {wyoming} sedes. Fundamentum fixum (MMXXIV) ad syntheticum recurrit pro rebus non Americanis.",
  expandedTitleOn: "Ad modum normalem L civitatum mutare",
  expandedTitleOff: "Ad modum ampliatum CVII rerum mutare",
  footer:
    "Modellum illustrativum · Partes suffragiorum ex PVI cuiusque civitatis et basibus regionalibus partium tertiarum syntheticæ sunt. Profilia demographica approximata sunt.",
  seatSingular: "sedes",
  seatPlural: "sedes",
  pviPrefix: "PVI",
  partyD: "Democratici",
  partyR: "Republicani",
  partyL: "Libertarii",
  partyG: "Viridis",
  partyC: "Constitutionalis",
  partyF: "Reformator",
  partyP: "Socialismus et Liberatio",
  perStateSuffix: "per civitates",
  pointsSuffix: "pp",
  ideologyEdit: "Factionis Sententiam Emendare",
  ideologyEditDesc: "Regulatores trahe ut factionem in axibus oeconomico, diplomatico et culturali repones. Factiones remotae suffragia sua secundum proximitatem ideologicam dispertiuntur — ergo hoc mutat quo defluant.",
  economicAxis: "Oeconomicus",
  culturalAxis: "Culturalis",
  abstainNote: "XXV% suffragantium factionis remotæ abstinent; LXXV% ad II factions proximas transeunt.",
  farLeft: "Extrema Sinistra",
  leftLabel: "Sinistra",
  ctrLeft: "Centrum-Sinistra",
  ctr: "Centrum",
  ctrRight: "Centrum-Dextra",
  rightLabel: "Dextra",
  farRight: "Extrema Dextra",
  coalition: "Coalitio",
  opposition: "Oppositio",
  coalitionSuffix: "Coalitio · {n}",
  coalitionTooltip: "Nulla factio maioritate potitur — factio plurima vicinos ideologicos proximos in coalitionem regendi cooptat.",
  editPartyBtn: "Emendare {party}",
  createPartyBtn: "+ Factionem creare",
  editPartyTitle: "Factionem emendare",
  newPartyTitle: "Factionem novam creare",
  partyNameLabel: "Nomen factionis",
  partyNamePlaceholder: "exempli gratia Familiae Laborantes",
  partyShortLabel: "Sigla brevis",
  partyShortPlaceholder: "exempli gratia FAL",
  colorLabel: "Color factionis",
  presetsLabel: "Praeparati",
  customColorLabel: "Proprius",
  econPositionLabel: "Positio oeconomica",
  diplPositionLabel: "Positio diplomatica",
  cultPositionLabel: "Positio culturalis",
  saveBtn: "Servare",
  cancelBtn: "Abrogare",
  deletePartyBtn: "Factionem delere",
  noFreeSlots: "Omnes quinque sedes factionis utentis occupatae. Dele prius factionem propriam.",
  closeDialog: "Claudere",
  partyNameRequired: "Inscribe nomen factionis.",
  majorPartySystem: "Systema Factionum Maiorum",
  majorPartySystemDesc: "Commoda structuralia factionibus maioribus et incommoda minoribus tribuit, condiciones reales accessus ad comitia et notitiae nominis simulans.",
  toggleMajorParty: "Statum factionis maioris commutare",
  on: "Activum",
  off: "Inactivum",
  econImpLabel: "Pondus axis oeconomici",
  diplImpLabel: "Pondus axis diplomatici",
  cultImpLabel: "Pondus axis culturalis",
  stateIdeologyHeader: "Sententia Civitatis",
  positionHeader: "Positio",
  importanceHeader: "Pondera Axium",
  axisEcon: "Oec",
  axisDipl: "Dipl",
  axisCult: "Cult",
  impLow: "Parvum",
  impMedium: "Medium",
  impHigh: "Magnum",
  copyLink: "Copiam nexus facere",
  linkCopied: "Exscriptum!",
  seatingChart: "Dispositio Sedium",
  mini: "Minimalis",
  rounded: "Rotunda",
  electors: "Electores",
  bigChamber: "~2× hodie",
  apportionSection: "Distributio per Civitates",
  huntingtonHill: "Huntington–Hill",
  equalState: "Aequalis per Civitatem",
  equalStateDesc: "Omnes civitates parem numerum sedium accipiunt.",
  scenarioTitleLabel: "Titulus Scenarii",
  scenarioTitlePlaceholder: "exempli gratia Quid si Democratici candidatum magis sinistrum proponerent?",
  scenarioNoteLabel: "Nota",
  scenarioNotePlaceholder: "Contextum vel explicationem adde…",
  editScenarioTitle: "Titulum emendare",
  saveScenarioTitle: "Servare",
  nationalOverview: "Conspectus Nationalis",
  electionMode: "Comitia",
  electionModeQuestion: "Quem ordinem eligimus?",
  electionModeDesc:
    "Inter Cameram, Senatum, et Collegium Electorale muta simulationem.",
  modeHouse: "Camera",
  modeSenate: "Senatus",
  modePresidential: "Praesidialis",
  modeHouseSub: "Pro multitudine distributi",
  modeSenateSub: "Bini per civitatem · centum in summa",
  modePresidentialSub: "Camera + bini per civitatem",
  predictionMode: "Modus Praedictionis",
  predictionModeQuestion: "Quomodo partes suffragiorum statuuntur?",
  predModel: "Novum",
  predFrozen: "Vetus",
  predModelSub: "Fundamentum syntheticum ex exemplari ideologiae 3D.",
  predFrozenSub: "Acta vera anni MMXXIV pro initio. Cursores adhuc valent.",
  pureAbomination: "Abominatio Pura",
  pureAbominationSub: "Centum milia sedium — quaeso, noli",
  seats: "sedes",
  seatingChartSkipped:
    "Schema sedium omissum — {n} sedes navigatorem tuum liquefacerent. Vide vinculum compositionis supra.",
  meltIt: "Liquefac!",
  majorPartyScale: "Vis effectus",
  majorPartyScaleDesc:
    "Mensurat quantum systema factionum maiorum eventus inclinet. 0% extinguit, 100% est mensura historica, 200% duplicat.",
  electoralVotePlural: "suffragia electoralia",
  electoralVoteAllocation: "Distributio Suffragiorum Electoralium",
  theme: "Color",
  themeLight: "Lūx",
  themeDark: "Tenebrae",
  themeRwb: "Ruber, Albus, Caeruleus",
  themeRoma: "Rōma",
};

const fr: Record<MessageKey, string> = {
  appTitle: "L'Abomination Électorale",
  subtitleSeats: "Les sièges de chaque État répartis selon la méthode choisie ·",
  hypothetical: "sièges hypothétiques",
  tied: "Égalité",
  houseSize: "Taille de la Chambre",
  houseSizeQuestion: "Combien de sièges répartissons-nous ?",
  houseSizeDesc:
    "Répartis entre les 50 États par la méthode Huntington–Hill (Recensement 2020), puis ventilés au sein de chaque État selon la méthode d'attribution choisie.",
  today: "Actuel",
  wyomingRule: "Règle du Wyoming × ~25",
  compact: "Compacte",
  mini: "Mini",
  rounded: "Arrondie",
  electors: "Électeurs",
  bigChamber: "~2× aujourd'hui",
  method: "Méthode d'attribution",
  methodQuestion: "Comment attribuer les sièges de chaque État ?",
  methodDesc:
    "Choisissez comment chaque État divise sa délégation : RP intégrale, scrutin uninominal FPTP (loi du cube), un mix 50/50, ou pur gagnant-prend-tout.",
  methodPR: "Proportionnelle",
  methodFPTP: "Uninominal",
  methodMixed: "Mixte",
  methodWTA: "Gagnant-prend-tout",
  methodPRSub: "RP de D'Hondt",
  methodFPTPSub: "Loi du cube",
  methodMixedSub: "Moitié RP + moitié FPTP",
  methodWTASub: "La pluralité emporte tout",
  language: "Langue",
  voteMajority: "Vote Majorité",
  voteMinority: "Vote Minorité",
  seatShifts: "Variations de sièges",
  tiedStates: "États à égalité",
  whatIfEditors: "Éditeurs « et si »",
  reshapeElectorate: "Remodeler l'électorat",
  reshapeDesc: "Boostez ou réduisez n'importe quel parti, ou retirez des partis du modèle.",
  active: "actif",
  boostShrink: "Augmenter ou réduire la part nationale de chaque parti",
  boostShrinkDesc:
    "Chaque curseur ajoute (ou enlève) des points de pourcentage à la part nationale de ce parti. Les autres partis absorbent la différence proportionnellement.",
  resetAll: "Tout réinitialiser",
  removedHeader: "Partis supprimés · cliquer pour restaurer",
  restoreLabel: "+ Restaurer",
  allRemoved: "Tous les partis ont été supprimés. Restaurez-en un ci-dessous pour commencer l'attribution.",
  removeFromModel: "Retirer {party} du modèle",
  increase: "Augmenter {party}",
  decrease: "Diminuer {party}",
  shareAdjustment: "Ajustement de la part {party}, points de pourcentage",
  geographicMap: "Carte géographique",
  geographicMapDesc: "États colorés par le parti en tête · Cliquer pour approfondir",
  clearSelection: "Effacer la sélection",
  drillIntoState: "Explorer un État",
  drillIntoStateDesc:
    "Cliquez sur n'importe quel État pour voir ses parts de vote et l'attribution de sièges pour chaque parti actif.",
  tip1: "Utilisez les curseurs par parti pour modifier la part nationale de chaque parti",
  tip2: "Cliquez sur × pour retirer un parti du modèle",
  tip4: "Passez à 11 048 sièges — les petits partis deviennent significatifs",
  tip5: "Les États à égalité sont colorés en mélangeant les couleurs des partis ex æquo",
  raceTracker: "Suivi de course",
  seatShiftsBaseline: "Variations vs. référence",
  demGains: "Gains Dém.",
  noDem: "Aucun gain Dém.",
  gopGains: "Gains GOP",
  noGop: "Aucun gain GOP",
  minorPartyShifts: "Variations des petits partis",
  noMinorParty: "Aucun mouvement des petits partis",
  mostBalanced: "Plus équilibré",
  pluralityNear50: "Pluralité proche de 50 %",
  noStatesQualify: "Aucun État ne remplit les critères",
  seatAllocation: "Attribution des sièges",
  voteShareAndSeats: "Part des votes et sièges",
  baseline: "Référence",
  noActiveParties: "Aucun parti actif — restaurez-en un dans l'éditeur ci-dessous.",
  hungHouse: "Chambre sans majorité · pluralité {n}",
  majoritySuffix: "Majorité · {n}",
  majorityLabel: "Majorité : {n} sièges",
  closeStatePanel: "Fermer le panneau État",
  clickToDrillIn: "Cliquer pour approfondir",
  mapAriaLabel: "Carte des délégations de la Chambre des représentants des États-Unis",
  insetHawaii: "Hawaï",
  insetEastAsia: "Asie de l'Est",
  insetPhilippines: "Philippines",
  insetVenezuela: "Venezuela",
  insetGuam: "Guam et CNMI",
  insetSamoa: "Samoa américaines",
  fullscreenEnter: "Plein écran",
  fullscreenExit: "Quitter le plein écran",
  expandedSection: "États-Unis élargis",
  expandedQuestion: "Inclure 129 entités ?",
  expandedDesc:
    "Ajoute à tous les modes 10 provinces canadiennes, les Territoires du Nord fusionnés, les 32 États du Mexique, Porto Rico et Îles Vierges, Samoa américaines, Guam et CNMI, Venezuela, Cuba, la République dominicaine, Haïti, la Jamaïque, les Bahamas, Corée du Sud, Corée du Nord, Japon, Philippines et Groenland. La règle du Wyoming devient {wyoming} sièges. La base figée (2024) revient à la base synthétique pour les entités non américaines.",
  expandedTitleOn: "Passer au mode standard à 50 États",
  expandedTitleOff: "Passer au mode élargi à 129 entités",
  footer:
    "Modèle illustratif · Parts de vote calculées à partir du PVI de chaque État et des bases régionales des tiers partis. Les profils démographiques sont approximatifs.",
  seatSingular: "siège",
  seatPlural: "sièges",
  pviPrefix: "PVI",
  partyD: "Démocrate",
  partyR: "Républicain",
  partyL: "Libertarien",
  partyG: "Vert",
  partyC: "Constitution",
  partyF: "Réforme",
  partyP: "Socialisme & Libération",
  perStateSuffix: "par État",
  pointsSuffix: "pts",
  ideologyEdit: "Modifier l'idéologie du parti",
  ideologyEditDesc:
    "Faites glisser les curseurs pour repositionner un parti sur les axes économique, diplomatique et culturel. Les partis supprimés redistribuent selon la proximité idéologique.",
  economicAxis: "Économique",
  culturalAxis: "Culturel",
  abstainNote:
    "25 % des électeurs d'un parti supprimé s'abstiennent ; 75 % vont vers les 2 voisins idéologiques les plus proches.",
  farLeft: "Extrême gauche",
  leftLabel: "Gauche",
  ctrLeft: "Centre-gauche",
  ctr: "Centre",
  ctrRight: "Centre-droit",
  rightLabel: "Droite",
  farRight: "Extrême droite",
  coalition: "Coalition",
  opposition: "Opposition",
  coalitionSuffix: "Coalition · {n}",
  coalitionTooltip:
    "Aucun parti ne détient la majorité — le parti en tête recrute ses voisins idéologiques les plus proches pour former une coalition gouvernementale.",
  editPartyBtn: "Modifier {party}",
  createPartyBtn: "+ Créer un parti",
  editPartyTitle: "Modifier le parti",
  newPartyTitle: "Créer un nouveau parti",
  partyNameLabel: "Nom du parti",
  partyNamePlaceholder: "ex. Familles ouvrières",
  partyShortLabel: "Code court",
  partyShortPlaceholder: "ex. FO",
  colorLabel: "Couleur du parti",
  presetsLabel: "Préréglages",
  customColorLabel: "Personnalisé",
  econPositionLabel: "Position économique",
  diplPositionLabel: "Position diplomatique",
  cultPositionLabel: "Position culturelle",
  saveBtn: "Enregistrer",
  cancelBtn: "Annuler",
  deletePartyBtn: "Supprimer le parti",
  noFreeSlots:
    "Les cinq emplacements de partis utilisateurs sont occupés. Supprimez d'abord un parti personnalisé.",
  closeDialog: "Fermer",
  partyNameRequired: "Veuillez saisir un nom de parti.",
  majorPartySystem: "Système des grands partis",
  majorPartySystemDesc:
    "Applique des avantages structurels aux grands partis et des désavantages aux petits, reflétant l'accès aux scrutins et la notoriété réels.",
  toggleMajorParty: "Basculer le statut de grand parti",
  on: "Activé",
  off: "Désactivé",
  econImpLabel: "Poids de l'axe économique",
  diplImpLabel: "Poids de l'axe diplomatique",
  cultImpLabel: "Poids de l'axe culturel",
  stateIdeologyHeader: "Idéologie de l'État",
  positionHeader: "Position",
  importanceHeader: "Poids des axes",
  axisEcon: "Écon.",
  axisDipl: "Dipl.",
  axisCult: "Cult.",
  impLow: "Faible",
  impMedium: "Moyen",
  impHigh: "Élevé",
  copyLink: "Copier le lien",
  linkCopied: "Copié !",
  seatingChart: "Plan de séance",
  apportionSection: "Répartition par État",
  huntingtonHill: "Huntington–Hill",
  equalState: "Égal par État",
  equalStateDesc: "Chaque État reçoit le même nombre de sièges quelle que soit sa population.",
  scenarioTitleLabel: "Titre du scénario",
  scenarioTitlePlaceholder: "ex. Et si les Démocrates avaient proposé un candidat plus à gauche ?",
  scenarioNoteLabel: "Note",
  scenarioNotePlaceholder: "Ajouter du contexte ou une explication…",
  editScenarioTitle: "Modifier le titre",
  saveScenarioTitle: "Enregistrer",
  nationalOverview: "Vue Nationale",
  electionMode: "Scrutin",
  electionModeQuestion: "Quelle assemblée élisons-nous ?",
  electionModeDesc:
    "Bascule la simulation entre la Chambre, le Sénat et le Collège électoral.",
  modeHouse: "Chambre",
  modeSenate: "Sénat",
  modePresidential: "Présidentielle",
  modeHouseSub: "Répartition par population",
  modeSenateSub: "2 par État · 100 au total",
  modePresidentialSub: "Chambre + 2 par État",
  predictionMode: "Mode de Prédiction",
  predictionModeQuestion: "Comment décider des parts de vote ?",
  predModel: "Nouveau",
  predFrozen: "Ancien",
  predModelSub: "Base synthétique issue du modèle idéologique 3D.",
  predFrozenSub: "Résultats réels de 2024 comme point de départ. Les curseurs restent actifs.",
  pureAbomination: "Abomination Pure",
  pureAbominationSub: "100 000 sièges — non, vraiment",
  seats: "sièges",
  seatingChartSkipped:
    "Hémicycle ignoré — {n} sièges feraient fondre votre navigateur. Voir la barre de composition ci-dessus.",
  meltIt: "Faites fondre !",
  majorPartyScale: "Intensité de l'effet",
  majorPartyScaleDesc:
    "Règle l'ampleur de l'effet du système des grands partis. 0 % le désactive, 100 % est la valeur historique, 200 % le double.",
  electoralVotePlural: "voix électorales",
  electoralVoteAllocation: "Répartition des voix électorales",
  theme: "Thème",
  themeLight: "Clair",
  themeDark: "Sombre",
  themeRwb: "Rouge, Blanc & Bleu",
  themeRoma: "Rome",
};

const it: Record<MessageKey, string> = {
  appTitle: "L'Abominazione Elettorale",
  subtitleSeats: "I seggi di ogni stato divisi secondo il metodo scelto ·",
  hypothetical: "seggi ipotetici",
  tied: "Pareggio",
  houseSize: "Dimensione della Camera",
  houseSizeQuestion: "Quanti seggi stiamo assegnando?",
  houseSizeDesc:
    "Assegnati tra i 50 stati tramite Huntington–Hill (Censimento 2020), poi ripartiti all'interno di ogni stato secondo il metodo di allocazione scelto.",
  today: "Attuale",
  wyomingRule: "Regola del Wyoming × ~25",
  compact: "Compatta",
  mini: "Mini",
  rounded: "Arrotondata",
  electors: "Elettori",
  bigChamber: "~2× oggi",
  method: "Metodo di allocazione",
  methodQuestion: "Come assegnare i seggi di ogni stato?",
  methodDesc:
    "Scegli come ogni stato divide la propria delegazione: RP piena, FPTP con circoscrizioni uninominali (legge del cubo), un mix 50/50, o puro tutto-al-vincitore.",
  methodPR: "Proporzionale",
  methodFPTP: "Uninominale",
  methodMixed: "Misto",
  methodWTA: "Tutto al vincitore",
  methodPRSub: "RP D'Hondt",
  methodFPTPSub: "Legge del cubo",
  methodMixedSub: "Metà RP + metà FPTP",
  methodWTASub: "La pluralità vince tutto",
  language: "Lingua",
  voteMajority: "Voto Maggioranza",
  voteMinority: "Voto Minoranza",
  seatShifts: "Variazioni di seggi",
  tiedStates: "Stati in pareggio",
  whatIfEditors: "Editor ipotetici",
  reshapeElectorate: "Ridisegnare l'elettorato",
  reshapeDesc: "Potenzia o riduci qualsiasi partito, o rimuovilo dal modello.",
  active: "attivo",
  boostShrink: "Aumenta o riduci la quota nazionale di ciascun partito",
  boostShrinkDesc:
    "Ogni cursore aggiunge (o rimuove) punti percentuali alla quota nazionale di quel partito. Gli altri partiti assorbono la differenza proporzionalmente.",
  resetAll: "Ripristina tutto",
  removedHeader: "Partiti rimossi · clicca per ripristinare",
  restoreLabel: "+ Ripristina",
  allRemoved: "Tutti i partiti sono stati rimossi. Ripristinane uno sotto per iniziare ad assegnare seggi.",
  removeFromModel: "Rimuovi {party} dal modello",
  increase: "Aumenta {party}",
  decrease: "Riduci {party}",
  shareAdjustment: "Regolazione quota {party}, punti percentuali",
  geographicMap: "Mappa geografica",
  geographicMapDesc: "Stati colorati per partito in testa · Clicca per approfondire",
  clearSelection: "Cancella selezione",
  drillIntoState: "Esplora uno stato",
  drillIntoStateDesc:
    "Clicca su qualsiasi stato per vedere le quote di voto e l'allocazione dei seggi per ogni partito attivo.",
  tip1: "Usa i cursori per partito per modificare la quota nazionale di ciascun partito",
  tip2: "Clicca sulla × per rimuovere un partito dal modello",
  tip4: "Passa a 11.048 seggi — i partiti minori diventano significativi",
  tip5: "Gli stati in pareggio sono colorati fondendo i colori dei partiti in parità",
  raceTracker: "Monitor di gara",
  seatShiftsBaseline: "Variazioni vs. riferimento",
  demGains: "Guadagni Dem.",
  noDem: "Nessun guadagno Dem.",
  gopGains: "Guadagni GOP",
  noGop: "Nessun guadagno GOP",
  minorPartyShifts: "Variazioni dei partiti minori",
  noMinorParty: "Nessun movimento dei partiti minori",
  mostBalanced: "Più equilibrato",
  pluralityNear50: "Pluralità vicina al 50%",
  noStatesQualify: "Nessuno stato idoneo",
  seatAllocation: "Allocazione dei seggi",
  voteShareAndSeats: "Quota voti e seggi",
  baseline: "Riferimento",
  noActiveParties: "Nessun partito attivo — ripristinane uno nell'editor sottostante.",
  hungHouse: "Camera senza maggioranza · pluralità {n}",
  majoritySuffix: "Maggioranza · {n}",
  majorityLabel: "Maggioranza: {n} seggi",
  closeStatePanel: "Chiudi pannello stato",
  clickToDrillIn: "Clicca per approfondire",
  mapAriaLabel: "Mappa delle delegazioni della Camera dei rappresentanti degli Stati Uniti",
  insetHawaii: "Hawaii",
  insetEastAsia: "Asia orientale",
  insetPhilippines: "Filippine",
  insetVenezuela: "Venezuela",
  insetGuam: "Guam e CNMI",
  insetSamoa: "Samoa Americane",
  fullscreenEnter: "Schermo intero",
  fullscreenExit: "Esci da schermo intero",
  expandedSection: "USA estesi",
  expandedQuestion: "Includere 129 entità?",
  expandedDesc:
    "Aggiunge a tutte le modalità 10 province canadesi, i Territori del Nord unificati, i 32 stati del Messico, Porto Rico e Isole Vergini, Samoa Americane, Guam e CNMI, Venezuela, Cuba, la Repubblica Dominicana, Haiti, la Giamaica, le Bahamas, Corea del Sud, Corea del Nord, Giappone, Filippine e Groenlandia. La Regola del Wyoming diventa {wyoming} seggi. La base fissa (2024) ripiega su quella sintetica per le entità non statunitensi.",
  expandedTitleOn: "Passa alla modalità standard a 50 stati",
  expandedTitleOff: "Passa alla modalità estesa a 129 entità",
  footer:
    "Modello illustrativo · Quote di voto statewide sintetizzate dal PVI di ogni stato più le basi regionali dei partiti terzi. I profili demografici sono approssimativi.",
  seatSingular: "seggio",
  seatPlural: "seggi",
  pviPrefix: "PVI",
  partyD: "Democratico",
  partyR: "Repubblicano",
  partyL: "Libertario",
  partyG: "Verde",
  partyC: "Costituzione",
  partyF: "Riforma",
  partyP: "Socialismo & Liberazione",
  perStateSuffix: "per Stato",
  pointsSuffix: "pp",
  ideologyEdit: "Modifica ideologia del partito",
  ideologyEditDesc:
    "Trascina i cursori per riposizionare un partito sugli assi economico, diplomatico e culturale. I partiti rimossi redistribuiscono per prossimità ideologica.",
  economicAxis: "Economico",
  culturalAxis: "Culturale",
  abstainNote:
    "Il 25% degli elettori di un partito rimosso si astiene; il 75% va verso i 2 vicini ideologici più prossimi.",
  farLeft: "Estrema sinistra",
  leftLabel: "Sinistra",
  ctrLeft: "Centro-sinistra",
  ctr: "Centro",
  ctrRight: "Centro-destra",
  rightLabel: "Destra",
  farRight: "Estrema destra",
  coalition: "Coalizione",
  opposition: "Opposizione",
  coalitionSuffix: "Coalizione · {n}",
  coalitionTooltip:
    "Nessun partito ha la maggioranza — il partito in testa coinvolge i vicini ideologici più prossimi per formare una coalizione di governo.",
  editPartyBtn: "Modifica {party}",
  createPartyBtn: "+ Crea partito",
  editPartyTitle: "Modifica partito",
  newPartyTitle: "Crea nuovo partito",
  partyNameLabel: "Nome del partito",
  partyNamePlaceholder: "es. Famiglie lavoratrici",
  partyShortLabel: "Codice breve",
  partyShortPlaceholder: "es. FL",
  colorLabel: "Colore del partito",
  presetsLabel: "Preimpostazioni",
  customColorLabel: "Personalizzato",
  econPositionLabel: "Posizione economica",
  diplPositionLabel: "Posizione diplomatica",
  cultPositionLabel: "Posizione culturale",
  saveBtn: "Salva",
  cancelBtn: "Annulla",
  deletePartyBtn: "Elimina partito",
  noFreeSlots:
    "Tutti e cinque gli slot per partiti utente sono in uso. Elimina prima un partito personalizzato.",
  closeDialog: "Chiudi",
  partyNameRequired: "Inserisci un nome per il partito.",
  majorPartySystem: "Sistema dei partiti principali",
  majorPartySystemDesc:
    "Applica vantaggi strutturali ai partiti principali e svantaggi ai partiti minori, riflettendo la dinamica reale di accesso alle schede e riconoscimento del nome.",
  toggleMajorParty: "Attiva/disattiva stato di partito principale",
  on: "Attivo",
  off: "Inattivo",
  econImpLabel: "Peso dell'asse economico",
  diplImpLabel: "Peso dell'asse diplomatico",
  cultImpLabel: "Peso dell'asse culturale",
  stateIdeologyHeader: "Ideologia statale",
  positionHeader: "Posizione",
  importanceHeader: "Pesi degli assi",
  axisEcon: "Econ.",
  axisDipl: "Dipl.",
  axisCult: "Cult.",
  impLow: "Basso",
  impMedium: "Medio",
  impHigh: "Alto",
  copyLink: "Copia link",
  linkCopied: "Copiato!",
  seatingChart: "Schema della Camera",
  apportionSection: "Ripartizione per stato",
  huntingtonHill: "Huntington–Hill",
  equalState: "Uguale per stato",
  equalStateDesc: "Ogni stato riceve lo stesso numero di seggi indipendentemente dalla popolazione.",
  scenarioTitleLabel: "Titolo dello scenario",
  scenarioTitlePlaceholder: "es. E se i Democratici avessero proposto un candidato più a sinistra?",
  scenarioNoteLabel: "Nota",
  scenarioNotePlaceholder: "Aggiungi contesto o spiegazione…",
  editScenarioTitle: "Modifica titolo",
  saveScenarioTitle: "Salva",
  nationalOverview: "Panoramica Nazionale",
  electionMode: "Elezione",
  electionModeQuestion: "Quale organo stiamo eleggendo?",
  electionModeDesc:
    "Passa la simulazione tra Camera, Senato e Collegio Elettorale.",
  modeHouse: "Camera",
  modeSenate: "Senato",
  modePresidential: "Presidenziale",
  modeHouseSub: "Ripartita per popolazione",
  modeSenateSub: "2 per stato · 100 in totale",
  modePresidentialSub: "Camera + 2 per stato",
  predictionMode: "Modalità Previsione",
  predictionModeQuestion: "Come si decidono le quote di voto?",
  predModel: "Nuovo",
  predFrozen: "Vecchio",
  predModelSub: "Base sintetica dal modello ideologico 3D.",
  predFrozenSub: "Risultati reali del 2024 come punto di partenza. I cursori restano attivi.",
  pureAbomination: "Pura Abominazione",
  pureAbominationSub: "100.000 seggi — per favore no",
  seats: "seggi",
  seatingChartSkipped:
    "Schema dei seggi saltato — {n} seggi farebbero sciogliere il tuo browser. Vedi la barra di composizione sopra.",
  meltIt: "Sciogli!",
  majorPartyScale: "Intensità dell'effetto",
  majorPartyScaleDesc:
    "Regola quanto il sistema dei partiti principali influenzi i risultati. 0% lo disattiva, 100% è il valore storico, 200% lo raddoppia.",
  electoralVotePlural: "voti elettorali",
  electoralVoteAllocation: "Ripartizione dei voti elettorali",
  theme: "Tema",
  themeLight: "Chiaro",
  themeDark: "Scuro",
  themeRwb: "Rosso, Bianco e Blu",
  themeRoma: "Roma",
};

const ru: Record<MessageKey, string> = {
  appTitle: "Избирательное безобразие",
  subtitleSeats: "Места каждого штата, распределённые выбранным методом ·",
  hypothetical: "гипотетических мест",
  tied: "Ничья",
  houseSize: "Размер Палаты",
  houseSizeQuestion: "Сколько мест мы распределяем?",
  houseSizeDesc:
    "Распределяется между 50 штатами по методу Хантингтона–Хилла (перепись 2020 г.), затем делится внутри каждого штата выбранным методом.",
  today: "Сейчас",
  wyomingRule: "Правило Вайоминга × ~25",
  compact: "Компактная",
  mini: "Мини",
  rounded: "Округлённая",
  electors: "Выборщики",
  bigChamber: "~2× сегодня",
  method: "Метод распределения",
  methodQuestion: "Как распределять места каждого штата?",
  methodDesc:
    "Выберите, как каждый штат делит свою делегацию: полная ПР, одномандатная FPTP (закон куба), смесь 50/50 или чистый «победитель получает всё».",
  methodPR: "Пропорциональный",
  methodFPTP: "Мажоритарный",
  methodMixed: "Смешанный",
  methodWTA: "Победитель берёт всё",
  methodPRSub: "ПР по д'Ондту",
  methodFPTPSub: "Закон куба",
  methodMixedSub: "Половина ПР + половина FPTP",
  methodWTASub: "Большинство берёт всё",
  language: "Язык",
  voteMajority: "Голоса большинства",
  voteMinority: "Голоса меньшинства",
  seatShifts: "Изменения мест",
  tiedStates: "Штаты с ничьёй",
  whatIfEditors: "Редакторы «что если»",
  reshapeElectorate: "Изменить электорат",
  reshapeDesc: "Усильте или ослабьте любую партию, или уберите её из модели.",
  active: "активна",
  boostShrink: "Усилить или ослабить национальную долю каждой партии",
  boostShrinkDesc:
    "Каждый ползунок добавляет (или убирает) процентные пункты к национальной доле партии. Остальные партии пропорционально компенсируют разницу.",
  resetAll: "Сбросить всё",
  removedHeader: "Удалённые партии · нажмите для восстановления",
  restoreLabel: "+ Восстановить",
  allRemoved:
    "Все партии удалены. Восстановите одну ниже, чтобы начать распределение мест.",
  removeFromModel: "Удалить {party} из модели",
  increase: "Усилить {party}",
  decrease: "Ослабить {party}",
  shareAdjustment: "Корректировка доли {party}, процентных пунктов",
  geographicMap: "Географическая карта",
  geographicMapDesc: "Штаты окрашены по лидирующей партии · Нажмите для подробностей",
  clearSelection: "Снять выделение",
  drillIntoState: "Перейти к штату",
  drillIntoStateDesc:
    "Нажмите на любой штат, чтобы увидеть доли голосов и распределение мест для каждой активной партии.",
  tip1: "Используйте ползунки по партиям для изменения национальной доли",
  tip2: "Нажмите × на любой строке, чтобы удалить партию из модели",
  tip4: "Переключитесь на 11 048 мест — малые партии становятся значимыми",
  tip5: "Штаты с ничьёй окрашены смешением цветов партий",
  raceTracker: "Трекер гонки",
  seatShiftsBaseline: "Изменения мест относительно базовой линии",
  demGains: "Прирост Дем.",
  noDem: "Нет прироста Дем.",
  gopGains: "Прирост Рес.",
  noGop: "Нет прироста Рес.",
  minorPartyShifts: "Изменения малых партий",
  noMinorParty: "Нет движения малых партий",
  mostBalanced: "Наиболее сбалансировано",
  pluralityNear50: "Большинство близко к 50 %",
  noStatesQualify: "Нет подходящих штатов",
  seatAllocation: "Распределение мест",
  voteShareAndSeats: "Доля голосов и места",
  baseline: "Базовая линия",
  noActiveParties: "Нет активных партий — восстановите одну в редакторе ниже.",
  hungHouse: "Подвешенная Палата · большинство {n}",
  majoritySuffix: "Большинство · {n}",
  majorityLabel: "Большинство: {n} мест",
  closeStatePanel: "Закрыть панель штата",
  clickToDrillIn: "Нажмите для подробностей",
  mapAriaLabel: "Карта делегаций Палаты представителей США по штатам",
  insetHawaii: "Гавайи",
  insetEastAsia: "Восточная Азия",
  insetPhilippines: "Филиппины",
  insetVenezuela: "Венесуэла",
  insetGuam: "Гуам и СМО",
  insetSamoa: "Американское Самоа",
  fullscreenEnter: "Полный экран",
  fullscreenExit: "Выйти из полного экрана",
  expandedSection: "Расширенные США",
  expandedQuestion: "Включить 129 субъектов?",
  expandedDesc:
    "Добавляет во все режимы 10 канадских провинций, объединённые Северные территории, 32 штата Мексики, Пуэрто-Рико и Виргинские острова, Американское Самоа, Гуам и СМО, Венесуэлу, Кубу, Доминиканскую Республику, Гаити, Ямайку, Багамы, Южную Корею, Северную Корею, Японию, Филиппины и Гренландию. Правило Вайоминга становится {wyoming} мест. Фиксированная база (2024) для не-американских субъектов использует синтетическую.",
  expandedTitleOn: "Переключить на стандартный режим 50 штатов",
  expandedTitleOff: "Переключить на расширенный режим 129 субъектов",
  footer:
    "Иллюстративная модель · Доли голосов синтезированы по PVI каждого штата с региональными базами третьих партий. Демографические профили приближённые.",
  seatSingular: "место",
  seatPlural: "мест",
  pviPrefix: "PVI",
  partyD: "Демократическая",
  partyR: "Республиканская",
  partyL: "Либертарианская",
  partyG: "Зелёная",
  partyC: "Конституционная",
  partyF: "Реформа",
  partyP: "Социализм и освобождение",
  perStateSuffix: "по штатам",
  pointsSuffix: "пп",
  ideologyEdit: "Редактировать идеологию партии",
  ideologyEditDesc:
    "Перетащите ползунки, чтобы изменить позицию партии на экономическом, дипломатическом и культурном осях. Удалённые партии перераспределяются по идеологической близости.",
  economicAxis: "Экономика",
  culturalAxis: "Культура",
  abstainNote:
    "25 % избирателей удалённой партии воздерживаются; 75 % переходят к 2 ближайшим идеологическим соседям.",
  farLeft: "Крайне левые",
  leftLabel: "Левые",
  ctrLeft: "Центр-левые",
  ctr: "Центр",
  ctrRight: "Центр-правые",
  rightLabel: "Правые",
  farRight: "Крайне правые",
  coalition: "Коалиция",
  opposition: "Оппозиция",
  coalitionSuffix: "Коалиция · {n}",
  coalitionTooltip:
    "Ни одна партия не имеет большинства — лидирующая партия привлекает ближайших идеологических соседей для формирования правящей коалиции.",
  editPartyBtn: "Редактировать {party}",
  createPartyBtn: "+ Создать партию",
  editPartyTitle: "Редактировать партию",
  newPartyTitle: "Создать новую партию",
  partyNameLabel: "Название партии",
  partyNamePlaceholder: "напр. Рабочие семьи",
  partyShortLabel: "Краткий код",
  partyShortPlaceholder: "напр. РС",
  colorLabel: "Цвет партии",
  presetsLabel: "Пресеты",
  customColorLabel: "Пользовательский",
  econPositionLabel: "Экономическая позиция",
  diplPositionLabel: "Дипломатическая позиция",
  cultPositionLabel: "Культурная позиция",
  saveBtn: "Сохранить",
  cancelBtn: "Отмена",
  deletePartyBtn: "Удалить партию",
  noFreeSlots:
    "Все пять слотов для партий пользователей заняты. Сначала удалите существующую партию.",
  closeDialog: "Закрыть",
  partyNameRequired: "Пожалуйста, введите название партии.",
  majorPartySystem: "Система крупных партий",
  majorPartySystemDesc:
    "Применяет структурные преимущества к крупным партиям и недостатки к малым, отражая реальную динамику доступа к выборам и узнаваемости.",
  toggleMajorParty: "Переключить статус крупной партии",
  on: "Вкл",
  off: "Выкл",
  econImpLabel: "Вес экономической оси",
  diplImpLabel: "Вес дипломатической оси",
  cultImpLabel: "Вес культурной оси",
  stateIdeologyHeader: "Идеология штата",
  positionHeader: "Позиция",
  importanceHeader: "Веса осей",
  axisEcon: "Экон.",
  axisDipl: "Дипл.",
  axisCult: "Культ.",
  impLow: "Низкий",
  impMedium: "Средний",
  impHigh: "Высокий",
  copyLink: "Копировать ссылку",
  linkCopied: "Скопировано!",
  seatingChart: "Схема заседания",
  apportionSection: "Распределение по штатам",
  huntingtonHill: "Хантингтон–Хилл",
  equalState: "Равномерно по штатам",
  equalStateDesc:
    "Каждый штат получает одинаковое число мест независимо от численности населения.",
  scenarioTitleLabel: "Название сценария",
  scenarioTitlePlaceholder: "напр. Что если Демократы выдвинули более левого кандидата?",
  scenarioNoteLabel: "Примечание",
  scenarioNotePlaceholder: "Добавьте контекст или пояснение…",
  editScenarioTitle: "Редактировать заголовок",
  saveScenarioTitle: "Сохранить",
  nationalOverview: "Национальный обзор",
  electionMode: "Выборы",
  electionModeQuestion: "Какой орган мы избираем?",
  electionModeDesc:
    "Переключайте симуляцию между Палатой, Сенатом и Коллегией выборщиков.",
  modeHouse: "Палата",
  modeSenate: "Сенат",
  modePresidential: "Президентские",
  modeHouseSub: "Распределение по населению",
  modeSenateSub: "2 на штат · всего 100",
  modePresidentialSub: "Палата + 2 на штат",
  predictionMode: "Режим Прогноза",
  predictionModeQuestion: "Как определяются доли голосов?",
  predModel: "Новый",
  predFrozen: "Старый",
  predModelSub: "Синтетическая база из 3D-модели идеологии.",
  predFrozenSub: "Реальные результаты 2024 как стартовая точка. Ползунки остаются активны.",
  pureAbomination: "Чистая Мерзость",
  pureAbominationSub: "100 000 мест — пожалуйста, нет",
  seats: "мест",
  seatingChartSkipped:
    "Схема мест пропущена — {n} мест расплавят ваш браузер. Смотрите полосу состава выше.",
  meltIt: "Расплавь!",
  majorPartyScale: "Сила эффекта",
  majorPartyScaleDesc:
    "Настраивает, насколько сильно система крупных партий влияет на результаты. 0% — отключено, 100% — историческое значение, 200% — удваивает.",
  electoralVotePlural: "голосов выборщиков",
  electoralVoteAllocation: "Распределение голосов выборщиков",
  theme: "Тема",
  themeLight: "Светлая",
  themeDark: "Тёмная",
  themeRwb: "Красно-бело-синяя",
  themeRoma: "Рим",
};

const he: Record<MessageKey, string> = {
  appTitle: "הזוועה הבחירתית",
  subtitleSeats: "מושבי כל מדינה מחולקים לפי שיטת ההקצאה הנבחרת ·",
  hypothetical: "מושבים היפותטיים",
  tied: "תיקו",
  houseSize: "גודל הבית",
  houseSizeQuestion: "כמה מושבים אנו מקצים?",
  houseSizeDesc:
    "מחולקים בין 50 המדינות לפי שיטת הנטינגטון–היל (מפקד 2020), ואז מחולקים בתוך כל מדינה לפי שיטת ההקצאה הנבחרת.",
  today: "כיום",
  wyomingRule: "כלל ויומינג × ~25",
  compact: "קומפקטי",
  mini: "מיני",
  rounded: "מעוגל",
  electors: "בוחרים",
  bigChamber: "~2× היום",
  method: "שיטת הקצאה",
  methodQuestion: "כיצד להקצות את מושבי כל מדינה?",
  methodDesc:
    "בחר כיצד כל מדינה מחלקת את משלחתה: ייצוג יחסי מלא, FPTP עם מושב יחיד (חוק הקוביה), תמהיל 50/50, או הכל לזוכה.",
  methodPR: "פרופורציונלי",
  methodFPTP: "רוב יחסי",
  methodMixed: "מעורב",
  methodWTA: "הכל לזוכה",
  methodPRSub: "ייצוג יחסי ד'הונדט",
  methodFPTPSub: "חוק הקוביה",
  methodMixedSub: "מחצית ייצוג יחסי + מחצית FPTP",
  methodWTASub: "הרוב מנצח הכל",
  language: "שפה",
  voteMajority: "הצבעה לרוב",
  voteMinority: "הצבעה למיעוט",
  seatShifts: "שינויי מושבים",
  tiedStates: "מדינות בתיקו",
  whatIfEditors: "עורכי 'מה אם'",
  reshapeElectorate: "עיצוב מחדש של הבוחרים",
  reshapeDesc: "חזק או הקטן כל מפלגה, או הסר מפלגות מהמודל.",
  active: "פעיל",
  boostShrink: "חזק או הקטן את הנתח הלאומי של כל מפלגה",
  boostShrinkDesc:
    "כל מחוון מוסיף (או מסיר) נקודות אחוז מהנתח הלאומי של המפלגה. שאר המפלגות סופגות את ההפרש באופן יחסי.",
  resetAll: "איפוס הכל",
  removedHeader: "מפלגות שהוסרו · לחץ לשחזור",
  restoreLabel: "+ שחזר",
  allRemoved: "כל המפלגות הוסרו. שחזר אחת למטה כדי להתחיל בהקצאת מושבים.",
  removeFromModel: "הסר את {party} מהמודל",
  increase: "חזק את {party}",
  decrease: "הקטן את {party}",
  shareAdjustment: "התאמת נתח {party}, נקודות אחוז",
  geographicMap: "מפה גאוגרפית",
  geographicMapDesc: "מדינות צבועות לפי מפלגת הרוב · לחץ להרחבה",
  clearSelection: "נקה בחירה",
  drillIntoState: "כנס למדינה",
  drillIntoStateDesc:
    "לחץ על כל מדינה לצפייה בנתחי ההצבעה והקצאת המושבים לכל מפלגה פעילה.",
  tip1: "השתמש במחוונים כדי לשנות את הנתח הלאומי של כל מפלגה",
  tip2: "לחץ על × בכל שורה להסרת המפלגה מהמודל",
  tip4: "עבור ל-11,048 מושבים — המפלגות הקטנות הופכות משמעותיות",
  tip5: "מדינות בתיקו צבועות בשילוב צבעי המפלגות",
  raceTracker: "מעקב מרוץ",
  seatShiftsBaseline: "שינויי מושבים לעומת הבסיס",
  demGains: "רווחי דמ'",
  noDem: "אין רווחי דמ'",
  gopGains: "רווחי ריפ'",
  noGop: "אין רווחי ריפ'",
  minorPartyShifts: "שינויי מפלגות קטנות",
  noMinorParty: "אין תנועה במפלגות קטנות",
  mostBalanced: "הכי מאוזן",
  pluralityNear50: "רוב יחסי קרוב ל-50%",
  noStatesQualify: "אין מדינות מתאימות",
  seatAllocation: "הקצאת מושבים",
  voteShareAndSeats: "נתח הצבעות ומושבים",
  baseline: "בסיס",
  noActiveParties: "אין מפלגות פעילות — שחזר אחת בעורך למטה.",
  hungHouse: "בית תלוי · רוב {n}",
  majoritySuffix: "רוב · {n}",
  majorityLabel: "רוב: {n} מושבים",
  closeStatePanel: "סגור לוח מדינה",
  clickToDrillIn: "לחץ להרחבה",
  mapAriaLabel: "מפת משלחות בית הנבחרים האמריקני לפי מדינות",
  insetHawaii: "הוואי",
  insetEastAsia: "מזרח אסיה",
  insetPhilippines: "הפיליפינים",
  insetVenezuela: "ונצואלה",
  insetGuam: "גואם ואיי מריאנה",
  insetSamoa: "סמואה האמריקנית",
  fullscreenEnter: "מסך מלא",
  fullscreenExit: "יציאה ממסך מלא",
  expandedSection: "ארה״ב מורחבת",
  expandedQuestion: "לכלול 129 ישויות?",
  expandedDesc:
    "מוסיף לכל המצבים 10 פרובינציות קנדיות, הטריטוריות הצפוניות המאוחדות, 32 מדינות של מקסיקו, פוארטו ריקו ואיי הבתולה, סמואה האמריקנית, גואם ואיי מריאנה, ונצואלה, קובה, הרפובליקה הדומיניקנית, האיטי, ג׳מייקה, איי בהאמה, קוריאה הדרומית, קוריאה הצפונית, יפן, הפיליפינים וגרינלנד. כלל ויומינג הופך ל-{wyoming} מושבים. בסיס 2024 הקבוע חוזר לסינתטי עבור ישויות שאינן אמריקניות.",
  expandedTitleOn: "מעבר למצב הרגיל של 50 מדינות",
  expandedTitleOff: "מעבר למצב המורחב של 129 ישויות",
  footer:
    "מודל המחשה · נתחי ההצבעה הממלכתיים מסונתזים מה-PVI של כל מדינה בתוספת בסיסות אזוריות של מפלגות שלישיות. הפרופילים הדמוגרפיים הם קירוביים.",
  seatSingular: "מושב",
  seatPlural: "מושבים",
  pviPrefix: "PVI",
  partyD: "דמוקרטי",
  partyR: "רפובליקני",
  partyL: "ליברטריאני",
  partyG: "ירוק",
  partyC: "חוקה",
  partyF: "רפורמה",
  partyP: "סוציאליזם ושחרור",
  perStateSuffix: "לפי מדינה",
  pointsSuffix: "נ\"א",
  ideologyEdit: "ערוך אידיאולוגיית מפלגה",
  ideologyEditDesc:
    "גרור את המחוונים כדי לשנות מיקום מפלגה על הצירים הכלכלי, הדיפלומטי והתרבותי. מפלגות שהוסרו מחולקות מחדש לפי קרבה אידיאולוגית.",
  economicAxis: "כלכלי",
  culturalAxis: "תרבותי",
  abstainNote:
    "25% ממצביעי מפלגה שהוסרה נמנעים; 75% עוברים ל-2 השכנים האידיאולוגיים הקרובים ביותר.",
  farLeft: "שמאל קיצוני",
  leftLabel: "שמאל",
  ctrLeft: "מרכז-שמאל",
  ctr: "מרכז",
  ctrRight: "מרכז-ימין",
  rightLabel: "ימין",
  farRight: "ימין קיצוני",
  coalition: "קואליציה",
  opposition: "אופוזיציה",
  coalitionSuffix: "קואליציה · {n}",
  coalitionTooltip:
    "אף מפלגה אינה מחזיקה ברוב — מפלגת הרוב היחסי מגייסת את שכניה האידיאולוגיים הקרובים ביותר ליצירת קואליציה שלטת.",
  editPartyBtn: "ערוך {party}",
  createPartyBtn: "+ צור מפלגה",
  editPartyTitle: "ערוך מפלגה",
  newPartyTitle: "צור מפלגה חדשה",
  partyNameLabel: "שם המפלגה",
  partyNamePlaceholder: "למשל: משפחות עובדות",
  partyShortLabel: "קוד קצר",
  partyShortPlaceholder: "למשל: מ.ע",
  colorLabel: "צבע המפלגה",
  presetsLabel: "הגדרות מוכנות",
  customColorLabel: "מותאם אישית",
  econPositionLabel: "עמדה כלכלית",
  diplPositionLabel: "עמדה דיפלומטית",
  cultPositionLabel: "עמדה תרבותית",
  saveBtn: "שמור",
  cancelBtn: "בטל",
  deletePartyBtn: "מחק מפלגה",
  noFreeSlots: "כל חמשת משבצות מפלגות המשתמש תפוסות. מחק תחילה מפלגה מותאמת קיימת.",
  closeDialog: "סגור",
  partyNameRequired: "אנא הזן שם מפלגה.",
  majorPartySystem: "מערכת מפלגות גדולות",
  majorPartySystemDesc:
    "מעניקה יתרונות מבניים למפלגות גדולות וחסרונות למפלגות קטנות, המשקפים את הדינמיקה האמיתית של גישה לפתקי הצבעה ותעמולה.",
  toggleMajorParty: "שנה סטטוס מפלגה גדולה",
  on: "פועל",
  off: "כבוי",
  econImpLabel: "משקל הציר הכלכלי",
  diplImpLabel: "משקל הציר הדיפלומטי",
  cultImpLabel: "משקל הציר התרבותי",
  stateIdeologyHeader: "אידיאולוגיית המדינה",
  positionHeader: "עמדה",
  importanceHeader: "משקלי הצירים",
  axisEcon: "כלכ'",
  axisDipl: "דיפ'",
  axisCult: "תרב'",
  impLow: "נמוך",
  impMedium: "בינוני",
  impHigh: "גבוה",
  copyLink: "העתק קישור",
  linkCopied: "הועתק!",
  seatingChart: "תרשים מושבים",
  apportionSection: "חלוקה לפי מדינה",
  huntingtonHill: "הנטינגטון–היל",
  equalState: "שוויוני לפי מדינה",
  equalStateDesc: "כל מדינה מקבלת מספר זהה של מושבים ללא קשר לאוכלוסייה.",
  scenarioTitleLabel: "כותרת תרחיש",
  scenarioTitlePlaceholder: "למשל: מה אם הדמוקרטים הציגו מועמד שמאלני יותר?",
  scenarioNoteLabel: "הערה",
  scenarioNotePlaceholder: "הוסף הקשר או הסבר…",
  editScenarioTitle: "ערוך כותרת",
  saveScenarioTitle: "שמור",
  nationalOverview: "סקירה לאומית",
  electionMode: "בחירות",
  electionModeQuestion: "איזה גוף אנו בוחרים?",
  electionModeDesc:
    "החלף בין בית הנבחרים, הסנאט וחבר האלקטורים.",
  modeHouse: "בית הנבחרים",
  modeSenate: "סנאט",
  modePresidential: "נשיאותיות",
  modeHouseSub: "מחולק לפי אוכלוסייה",
  modeSenateSub: "2 לכל מדינה · 100 בסך הכל",
  modePresidentialSub: "בית הנבחרים + 2 לכל מדינה",
  predictionMode: "מצב חיזוי",
  predictionModeQuestion: "איך נקבעים נתחי ההצבעה?",
  predModel: "חדש",
  predFrozen: "ישן",
  predModelSub: "בסיס סינתטי ממודל האידיאולוגיה התלת-ממדי.",
  predFrozenSub: "תוצאות אמיתיות של 2024 כנקודת התחלה. המחוונים עדיין פעילים.",
  pureAbomination: "תועבה טהורה",
  pureAbominationSub: "100,000 מושבים — בבקשה לא",
  seats: "מושבים",
  seatingChartSkipped:
    "תרשים המושבים דולג — {n} מושבים יקפיאו את הדפדפן שלך. ראה את סרגל ההרכב למעלה.",
  meltIt: "המס!",
  majorPartyScale: "עוצמת האפקט",
  majorPartyScaleDesc:
    "מכוון עד כמה מערכת המפלגות הגדולות מטה את התוצאות. 0% מבטל, 100% הוא הערך ההיסטורי, 200% מכפיל.",
  electoralVotePlural: "קולות אלקטורליים",
  electoralVoteAllocation: "חלוקת קולות אלקטורליים",
  theme: "ערכת נושא",
  themeLight: "בהיר",
  themeDark: "כהה",
  themeRwb: "אדום, לבן וכחול",
  themeRoma: "רומא",
};

const oe: Record<MessageKey, string> = {
  appTitle: "Þe Abrōcene Þēodmōt",
  subtitleSeats: "Ǣlcre scīre setlu be gecorene wīsan dǣled ·",
  hypothetical: "setlu gewilnodlice",
  tied: "Efenlic",
  houseSize: "Hūses Micelnes",
  houseSizeQuestion: "Hū fela setla dǣliaþ wē?",
  houseSizeDesc:
    "Dǣled betweonan þǣm fēowertīgum scīrum be Huntingtones wīsan (2020 talu), þonne gēscead binnan ǣlcre scīre be gecorenum mǣðe.",
  today: "Tōdæg",
  wyomingRule: "Wyomingmǣð × ~XXV",
  compact: "Geþrungenlic",
  mini: "Lǣslic",
  rounded: "Gerotundod",
  electors: "Cēoseras",
  bigChamber: "~II× tōdæg",
  method: "Dǣlungwīse",
  methodQuestion: "Hū sceal ǣlc scīr hire setlu dǣlan?",
  methodDesc:
    "Gecēos hū ǣlc scīr hire geferrǣdene dǣleþ: full efenlic dǣlung, āngemetlic gesecg (cubus-ǣ), healfhealflic gemengednes, oþþe se sigend nim eall.",
  methodPR: "Efenlic",
  methodFPTP: "Āngemetlic",
  methodMixed: "Gemenged",
  methodWTA: "Sigend Nim Eall",
  methodPRSub: "D'Hondtes dǣlung",
  methodFPTPSub: "Cubus-ǣ",
  methodMixedSub: "Healf efenlic + healf āngemetlic",
  methodWTASub: "Yldra nim eall",
  language: "Gereord",
  voteMajority: "Māstdǣles Cwis",
  voteMinority: "Lǣsses Cwis",
  seatShifts: "Setla Hwyrft",
  tiedStates: "Efenscīra",
  whatIfEditors: "Gif-Hwæt Editoras",
  reshapeElectorate: "Þēodscipe Ednīwian",
  reshapeDesc: "Gyfan oþþe lǣsian ǣnig geferrǣden, oþþe hig of þǣm gemete āwurpan.",
  active: "ēadig",
  boostShrink: "Mārian oþþe lǣsian ǣlces geferrǣdenes þēodscipe dǣl",
  boostShrinkDesc:
    "Ǣlc slidor geīēceþ (oþþe nimeþ) hundreddǣlas fram þǣm geferrǣdenes þēodscipe dǣle. Þā ōþre geferrǣdena nimað þone tōdǣl efenlic.",
  resetAll: "Eall Ednīwian",
  removedHeader: "Āwurpene geferrǣdena · clyppan tō edstaþolian",
  restoreLabel: "+ Edstaþolian",
  allRemoved:
    "Ealle geferrǣdena āwurpene. Ān ōþerne neoþan edstaþola tō setla dǣlunge onginnanne.",
  removeFromModel: "{party} of þǣm gemete āwurpan",
  increase: "{party} mārian",
  decrease: "{party} lǣsian",
  shareAdjustment: "{party} dǣl ēmettung, hundreddǣlas",
  geographicMap: "Eorþlic Mæp",
  geographicMapDesc: "Scīra be yldran geferrǣdene gegearwed · Clyppan tō innefaranne",
  clearSelection: "Cēosung Āclǣnsian",
  drillIntoState: "Scīre Innefarigan",
  drillIntoStateDesc:
    "Clyppan ǣnige scīre tō gesēonne hire cwiscuras and setla dǣlung for ǣlcre ēadigan geferrǣdene.",
  tip1: "Brūc þā slidoras tō ǣlces geferrǣdenes þēodscipe cwis tō wendanne",
  tip2: "Clyppan × tō geferrǣdene of þǣm gemete āwurpanne",
  tip4: "Hworfan tō XI,XLVIII setlum — lǣsra geferrǣdena micelra wyrþaþ",
  tip5: "Efenscīra bēoþ gemenged of þǣm geferrǣdena blegum",
  raceTracker: "Rǣs Gescēawere",
  seatShiftsBaseline: "Setla Hwyrft wið grūnd",
  demGains: "Dem. Geyppan",
  noDem: "Nān Dem. Geyppan",
  gopGains: "GOP Geyppan",
  noGop: "Nān GOP Geyppan",
  minorPartyShifts: "Lǣsra Geferrǣdena Hwyrft",
  noMinorParty: "Nān lǣsra geferrǣdena fær",
  mostBalanced: "Mǣst Efenlic",
  pluralityNear50: "Yldra neah L%",
  noStatesQualify: "Nān scīra wyrþaþ",
  seatAllocation: "Setla Dǣlung",
  voteShareAndSeats: "Cwis-dǣl and Setlu",
  baseline: "Grūnd",
  noActiveParties: "Nān ēadigan geferrǣdena — ān neoþan edstaþola.",
  hungHouse: "Geswenced Hūs · yldra {n}",
  majoritySuffix: "Māst dǣl · {n}",
  majorityLabel: "Māst dǣl: {n} setlu",
  closeStatePanel: "Scīre Bord Betȳnan",
  clickToDrillIn: "Clyppan tō innefaranne",
  mapAriaLabel: "Eorþlic Mæp US Hūses geferrǣdena be scīrum",
  insetHawaii: "Havaige",
  insetEastAsia: "Ēast Asia",
  insetPhilippines: "Filippinas",
  insetVenezuela: "Venesuela",
  insetGuam: "Guam and CNMI",
  insetSamoa: "Americanisc Samoa",
  fullscreenEnter: "Fulle Brǣdu",
  fullscreenExit: "Fulle Brǣdu forlǣtan",
  expandedSection: "Geīecte US",
  expandedQuestion: "Befōn 129 þing?",
  expandedDesc:
    "Īecþ tō eallum wīsum 10 Canadisce scīra, þā geanlǣhtan Norþernan Land, XXXII Mexica rīcu, Rīce Port and Mædenīegland, Americanisc Samoa, Guam and CNMI, Venesuela, Cuba, Dominicanisce Cynewīsan, Haiti, Iamaican, Bahamaīeg, Sūþ Corea, Norþ Corea, Iapan, Filippinas, and Grēnland. Wyoming-regol wierþ {wyoming} setl. Þæt fæste (2024) grund gæþ tō þām cræftlican for un-Americaniscum þingum.",
  expandedTitleOn: "Hweorfan tō þām gewunelican 50-scīr-wīsan",
  expandedTitleOff: "Hweorfan tō þām geīecten 107-þing-wīsan",
  footer:
    "Gescēawunglic gemete · Scīra cwiscuras of ǣlcre scīre PVI and scīrgemǣru þriddan geferrǣdena grundum geworht. Mennisclic gemetu synd tōweardlic.",
  seatSingular: "setl",
  seatPlural: "setlu",
  pviPrefix: "PVI",
  partyD: "Þēodfōlcisc",
  partyR: "Þēodrædenlic",
  partyL: "Frēodomlic",
  partyG: "Grēne",
  partyC: "Ǣ-Gryndelic",
  partyF: "Ednīwunglic",
  partyP: "Ēofolscipe and Frēodōm",
  perStateSuffix: "be Scīrum",
  pointsSuffix: "ptas",
  ideologyEdit: "Þēaw Geferrǣdene Awendan",
  ideologyEditDesc:
    "Slidoras dōn tō geferrǣdene on þǣm ēhtelīcum, ūteodlīcum, and þēawlīcum axum tō gewendanne. Āwurpene geferrǣdena bēoþ be þēawlicre nēhðe ednīwod.",
  economicAxis: "Weolcenlic",
  culturalAxis: "Þēawlic",
  abstainNote:
    "XXV% āwurpenes geferrǣdenes cwiscuras wanderaþ; LXXV% fareþ tō þǣm II nēhstum þēawlīcum nēahgeburum.",
  farLeft: "Ealswīðe Winsterhealfe",
  leftLabel: "Winsterhealfe",
  ctrLeft: "Middel-Winster",
  ctr: "Middel",
  ctrRight: "Middel-Swīðhealfe",
  rightLabel: "Swīðhealfe",
  farRight: "Ealswīðe Swīðhealfe",
  coalition: "Gederung",
  opposition: "Wīðersacca",
  coalitionSuffix: "Gederung · {n}",
  coalitionTooltip:
    "Nān geferrǣden ne hæfð māstdǣl — sēo yldra geferrǣden hire nēhstan þēawlīcan nēahgeburas gegaderað tō ēacniende gederunge.",
  editPartyBtn: "{party} Awendan",
  createPartyBtn: "+ Geferrǣden Wyrcan",
  editPartyTitle: "Geferrǣden Awendan",
  newPartyTitle: "Nīwe Geferrǣden Wyrcan",
  partyNameLabel: "Geferrǣdenes Nama",
  partyNamePlaceholder: "t.b. Weorcende Hīwscipes",
  partyShortLabel: "Sceort Tācen",
  partyShortPlaceholder: "t.b. WH",
  colorLabel: "Geferrǣdenes Blēo",
  presetsLabel: "Forgesceapen",
  customColorLabel: "Sylfgecoren",
  econPositionLabel: "Weolcenlic Stede",
  diplPositionLabel: "Ūteodlic Stede",
  cultPositionLabel: "Þēawlic Stede",
  saveBtn: "Gehealdan",
  cancelBtn: "Forlǣtan",
  deletePartyBtn: "Geferrǣden Ādelian",
  noFreeSlots:
    "Ealle fīf notendgeferrǣdena stōwas bēoþ numen. Ādelian ǣrest ān sylfgewyrced geferrǣden.",
  closeDialog: "Betȳnan",
  partyNameRequired: "Ic þe benne geferrǣdenes naman settan.",
  majorPartySystem: "Ealda Geferrǣdena Geset",
  majorPartySystemDesc:
    "Structurlic fremsumnes tō mārum geferrǣdenum and unfremsumnes tō lǣsrum, þe rēalworlde ballotgæng and namcūðness andwyrde.",
  toggleMajorParty: "Ealda Geferrǣdenes Hād Wendan",
  on: "On",
  off: "Of",
  econImpLabel: "Weolcenlic Axis Wǣg",
  diplImpLabel: "Ūteodlic Axis Wǣg",
  cultImpLabel: "Þēawlic Axis Wǣg",
  stateIdeologyHeader: "Scīres Þēaw",
  positionHeader: "Stede",
  importanceHeader: "Axis Wǣgas",
  axisEcon: "Weolc",
  axisDipl: "Ūteod",
  axisCult: "Þēaw",
  impLow: "Lǣg",
  impMedium: "Midlic",
  impHigh: "Hēah",
  copyLink: "Bend Afandian",
  linkCopied: "Afandod!",
  seatingChart: "Setla Teafor",
  apportionSection: "Scīra Dǣlung",
  huntingtonHill: "Huntington–Hill",
  equalState: "Efenlic be Scīrum",
  equalStateDesc: "Ǣlc scīr nigelaþ þone ylcan setla getæl, ungemetted þǣm folce.",
  scenarioTitleLabel: "Scenarii Heafod",
  scenarioTitlePlaceholder: "t.b. Hwæt gif Democracias mǣran winstrene coren hæfdan?",
  scenarioNoteLabel: "Notu",
  scenarioNotePlaceholder: "Hrycg oþþe gescēadwīsnes ecan…",
  editScenarioTitle: "Heafod Awendan",
  saveScenarioTitle: "Gehealdan",
  nationalOverview: "Þēodlīc Ofersēon",
  electionMode: "Cyre",
  electionModeQuestion: "Hwilcne ēadiglīcan we cēosaþ?",
  electionModeDesc:
    "Wendaþ betweonan Hūses, Senates, and Cyre-collegiums.",
  modeHouse: "Hūs",
  modeSenate: "Senate",
  modePresidential: "Cynelīc",
  modeHouseSub: "Be folce gesceadod",
  modeSenateSub: "Twēgen on þēode · hund eallinga",
  modePresidentialSub: "Hūs + twēgen on þēode",
  predictionMode: "Wītegungweg",
  predictionModeQuestion: "Hū bēoþ atelan dǣles gesetede?",
  predModel: "Nīwe",
  predFrozen: "Eald",
  predModelSub: "Synþetic grundstaþol of þām þrīfealdan idēologíe-bysne.",
  predFrozenSub: "Sōþlīce dōmas of MMXXIV swā ongin. Slǣderas wyrcaþ giet.",
  pureAbomination: "Clǣne Æbylignes",
  pureAbominationSub: "Hund þūsend setla — ne dō, biddes",
  seats: "setla",
  seatingChartSkipped:
    "Setla-tācen forlǣten — {n} setla þīnne brūcend āmeltaþ. Sēoþ þæs gemǣnscipes bēam ufan.",
  meltIt: "Āmelt hit!",
  majorPartyScale: "Mægen þæs Cræftes",
  majorPartyScaleDesc:
    "Stīereþ hū strang þæs Ealdra Geferrǣdena Geset þā gefremmunga onhwierfeþ. 0% āweg, 100% is se ealda mæþ, 200% twīwealdaþ.",
  electoralVotePlural: "cyrenes",
  electoralVoteAllocation: "Cyrenes Dǣlung",
  theme: "Hīw",
  themeLight: "Lēoht",
  themeDark: "Þīestre",
  themeRwb: "Rēad, Hwīt, Blǣwe",
  themeRoma: "Rōm",
};

const DICTIONARIES: Record<Lang, Record<MessageKey, string>> = { en, es, de, la, fr, it, ru, he, oe };

/**
 * Translation keys for the seven canonical fixed parties. User-slot parties
 * (U1–U5) are deliberately omitted: their display name is supplied directly
 * by the user via the Create / Edit Party dialog and read out of
 * `effectiveParties[p].name` by `partyName`.
 */
const PARTY_KEY: Partial<Record<PartyId, MessageKey>> = {
  D: "partyD",
  R: "partyR",
  L: "partyL",
  G: "partyG",
  C: "partyC",
  F: "partyF",
  P: "partyP",
};

export type Translator = {
  lang: Lang;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /**
   * `tx(s)` post-processes an already-built string for the active language.
   * In Latin it Romanises (uppercase + interpunct join); in every other
   * language it is the identity. Use it to wrap JSX-level concatenations
   * such as `tx(`${a} · ${b}`)` so that literal separators outside `t()`
   * still render in the Roman style.
   */
  tx: (s: string) => string;
  fmt: (n: number) => string;
  num: (n: number, fractionDigits?: number) => string;
  pct: (n: number, fractionDigits?: number) => string;
  pp: (n: number, fractionDigits?: number) => string;
  partyName: (p: PartyId) => string;
  /**
   * Translate a US state name. Returns the Latin form (Romanised) when the
   * active language is Latin and a Latin entry exists in `LATIN_STATE_NAMES`;
   * otherwise returns the supplied English fallback unchanged. The English
   * name is required as a fallback for the few abbrs not in the Latin map.
   */
  stateName: (abbr: string, englishName: string) => string;
  /**
   * Return the effective `PartyMeta` for a party, respecting any custom-party
   * overrides injected via `LangProvider`'s `effectiveParties` prop. Components
   * should use this instead of importing `PARTIES` directly so that custom
   * party names and colours are reflected everywhere.
   */
  getParty: (p: PartyId) => PartyMeta;
  /**
   * The full effective-parties record. Exposed for callers (e.g. USMap) that
   * need to thread the live colour palette into helpers like
   * `tiedPartiesColor` so user-chosen colours feed map blends.
   */
  effectiveParties: Record<PartyId, PartyMeta>;
};

/**
 * Latin output is rendered in the ancient Roman epigraphic style:
 * ALL CAPS with interpuncts (·) substituted for word-separating spaces.
 * Applied to every translated string after variable substitution so that
 * party names, headlines, and substituted values are all uniformly styled.
 *
 * The regex collapses runs of *whitespace OR existing interpuncts* into a
 * single "·" so the function is idempotent — safe to apply twice (e.g. to
 * a value that itself contains an already-romanised t() call), and safe
 * against literal " · " separators baked into dictionary strings or JSX
 * concatenations.
 *
 * After uppercasing we apply the classical orthographic substitutions the
 * user requested: the medieval/modern letters U and J had no place in the
 * Roman alphabet (V doubled as both consonant and vowel; I doubled as I
 * and J), and the Æ ligature is decomposed into its component letters.
 */
function romanise(s: string): string {
  return s
    .replace(/[\s·]+/g, "·")
    .toUpperCase()
    .replace(/Æ/g, "AE")
    .replace(/Œ/g, "OE")
    .replace(/U/g, "V")
    .replace(/J/g, "I");
}

/**
 * Convert a non-negative integer in [1, 3999] to a standard Roman numeral.
 */
function romanIntBase(n: number): string {
  const map: Array<[number, string]> = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let r = "";
  let x = n;
  for (const [v, sym] of map) {
    while (x >= v) {
      r += sym;
      x -= v;
    }
  }
  return r;
}

/**
 * Convert a non-negative integer to a Roman numeral. Romans had no symbol
 * for zero, so we use "N" (nulla) as a placeholder. Above MMMCMXCIX (3999)
 * we use the classical *vinculum* notation: a horizontal bar above a numeral
 * multiplies its value by 1000 (so V̄ = 5000, X̄ = 10 000). We render the
 * bar with the Unicode combining overline (U+0305) appended to each letter
 * of the thousands part. Examples:
 *   4 000  → "I̅V̅"
 *   5 525  → "V̅DXXV"
 *   11 048 → "X̅I̅XLVIII"
 * This lets the 11 048-seat house option render fully Romanised totals
 * (e.g. major-party totals around 5 500 in that mode).
 */
function romanInt(n: number): string {
  if (n < 0) return "−" + romanInt(-n);
  if (n === 0) return "N";
  if (n < 4000) return romanIntBase(n);
  const thousands = Math.floor(n / 1000);
  const remainder = n % 1000;
  const overlined = romanIntBase(thousands)
    .split("")
    .map((c) => c + "\u0305")
    .join("");
  return overlined + (remainder > 0 ? romanIntBase(remainder) : "");
}

/**
 * Render a (possibly fractional, possibly negative) number in Roman style.
 * Half-integers are expressed with the classical "S" abbreviation for
 * semis (one half) — e.g. 2.5 becomes "II·S", 0.5 becomes "S".
 * The value is snapped to the nearest 0.5 so the slider stepper output
 * stays within the Roman vocabulary.
 */
function romanNum(n: number): string {
  const sign = n < 0 ? "−" : "";
  const abs = Math.abs(n);
  const snapped = Math.round(abs * 2) / 2;
  const intPart = Math.floor(snapped);
  const hasHalf = snapped - intPart >= 0.25;
  if (intPart === 0 && hasHalf) return sign + "S";
  const head = romanInt(intPart);
  return sign + (hasHalf ? `${head}·S` : head);
}

/**
 * Latin state names. Sources: la.wikipedia.org and standard ecclesiastical
 * Latin usage. Where no settled Latin form exists, the anglicised name is
 * lightly Latinised (e.g. "Visconsinia" for Wisconsin, "Idahoa" for Idaho).
 * These are stored with U/J/Æ intact — `romanise()` performs the classical
 * orthographic substitutions at render time.
 */
const LATIN_STATE_NAMES: Record<string, string> = {
  AK: "Alascia",
  AL: "Alabama",
  AR: "Arcansia",
  AZ: "Arizona",
  CA: "California",
  CO: "Colorada",
  CT: "Connecticuta",
  DE: "Delavaria",
  FL: "Florida",
  GA: "Georgia",
  HI: "Havaium",
  IA: "Ioua",
  ID: "Idahoa",
  IL: "Illinoesia",
  IN: "Indiana",
  KS: "Kansia",
  KY: "Kentukia",
  LA: "Ludoviciana",
  MA: "Massachusetta",
  MD: "Terra Mariae",
  ME: "Maina",
  MI: "Michigania",
  MN: "Minnesota",
  MO: "Missuria",
  MS: "Mississippia",
  MT: "Montania",
  NC: "Carolina Septentrionalis",
  ND: "Dacota Septentrionalis",
  NE: "Nebrasca",
  NH: "Nova Hantonia",
  NJ: "Nova Caesarea",
  NM: "Novum Mexicum",
  NV: "Nevada",
  NY: "Novum Eboracum",
  OH: "Ohium",
  OK: "Oclahoma",
  OR: "Oregonia",
  PA: "Pennsylvania",
  RI: "Insula Rhodensis",
  SC: "Carolina Australis",
  SD: "Dacota Australis",
  TN: "Tennessea",
  TX: "Texia",
  UT: "Utahia",
  VA: "Virginia",
  VT: "Viridimontium",
  WA: "Vasingtonia",
  WI: "Visconsinia",
  WV: "Virginia Occidentalis",
  WY: "Vyomingia",
  // Expanded-mode entities (Canada, US territories, foreign states)
  AB: "Alberta", BC: "Columbia Britannica", MB: "Manitoba",
  NB: "Novum Brunsvicum", NL: "Terra Nova et Labrador", NS: "Nova Scotia",
  ON: "Ontaria", PE: "Insula Principis Eduardi", QC: "Quebecum",
  SK: "Saskatcheuania", NT: "Territoria Septentrionalia",
  PR: "Portus Dives et Insulae Virginum", AS: "Samoa Americana",
  GU: "Guama et Insulae Marianae Septentrionales", VE: "Venetiola",
  CU: "Cuba", KR: "Corea Australis", JP: "Iaponia",
  KP: "Corea Septentrionalis", PH: "Philippinae", GL: "Groenlandia",
};

const ES_STATE_NAMES: Record<string, string> = {
  AK: "Alaska", AL: "Alabama", AR: "Arkansas", AZ: "Arizona",
  CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  FL: "Florida", GA: "Georgia", HI: "Hawái", IA: "Iowa", ID: "Idaho",
  IL: "Illinois", IN: "Indiana", KS: "Kansas", KY: "Kentucky",
  LA: "Luisiana", MA: "Massachusetts", MD: "Maryland", ME: "Maine",
  MI: "Míchigan", MN: "Minnesota", MO: "Misuri", MS: "Misisipi",
  MT: "Montana", NC: "Carolina del Norte", ND: "Dakota del Norte",
  NE: "Nebraska", NH: "Nuevo Hampshire", NJ: "Nueva Jersey",
  NM: "Nuevo México", NV: "Nevada", NY: "Nueva York", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregón", PA: "Pensilvania", RI: "Rhode Island",
  SC: "Carolina del Sur", SD: "Dakota del Sur", TN: "Tennessee",
  TX: "Texas", UT: "Utah", VA: "Virginia", VT: "Vermont",
  WA: "Washington", WI: "Wisconsin", WV: "Virginia Occidental",
  WY: "Wyoming",
  // Expanded-mode entities
  AB: "Alberta", BC: "Columbia Británica", MB: "Manitoba",
  NB: "Nuevo Brunswick", NL: "Terranova y Labrador", NS: "Nueva Escocia",
  ON: "Ontario", PE: "Isla del Príncipe Eduardo", QC: "Quebec",
  SK: "Saskatchewan", NT: "Territorios del Norte",
  PR: "Puerto Rico e Islas Vírgenes", AS: "Samoa Americana",
  GU: "Guam e Islas Marianas del Norte", VE: "Venezuela", CU: "Cuba",
  KR: "Corea del Sur", JP: "Japón", KP: "Corea del Norte",
  PH: "Filipinas", GL: "Groenlandia",
};

const DE_STATE_NAMES: Record<string, string> = {
  AK: "Alaska", AL: "Alabama", AR: "Arkansas", AZ: "Arizona",
  CA: "Kalifornien", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", IA: "Iowa", ID: "Idaho",
  IL: "Illinois", IN: "Indiana", KS: "Kansas", KY: "Kentucky",
  LA: "Louisiana", MA: "Massachusetts", MD: "Maryland", ME: "Maine",
  MI: "Michigan", MN: "Minnesota", MO: "Missouri", MS: "Mississippi",
  MT: "Montana", NC: "North Carolina", ND: "North Dakota",
  NE: "Nebraska", NH: "New Hampshire", NJ: "New Jersey",
  NM: "Neu-Mexiko", NV: "Nevada", NY: "New York", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "South Carolina", SD: "South Dakota", TN: "Tennessee",
  TX: "Texas", UT: "Utah", VA: "Virginia", VT: "Vermont",
  WA: "Washington", WI: "Wisconsin", WV: "West Virginia", WY: "Wyoming",
  // Expanded-mode entities
  AB: "Alberta", BC: "Britisch-Kolumbien", MB: "Manitoba",
  NB: "New Brunswick", NL: "Neufundland und Labrador", NS: "Neuschottland",
  ON: "Ontario", PE: "Prinz-Edward-Insel", QC: "Québec",
  SK: "Saskatchewan", NT: "Nordterritorien",
  PR: "Puerto Rico und Jungferninseln", AS: "Amerikanisch-Samoa",
  GU: "Guam und Nördliche Marianen", VE: "Venezuela", CU: "Kuba",
  KR: "Südkorea", JP: "Japan", KP: "Nordkorea",
  PH: "Philippinen", GL: "Grönland",
};

const FR_STATE_NAMES: Record<string, string> = {
  AK: "Alaska", AL: "Alabama", AR: "Arkansas", AZ: "Arizona",
  CA: "Californie", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  FL: "Floride", GA: "Géorgie", HI: "Hawaï", IA: "Iowa", ID: "Idaho",
  IL: "Illinois", IN: "Indiana", KS: "Kansas", KY: "Kentucky",
  LA: "Louisiane", MA: "Massachusetts", MD: "Maryland", ME: "Maine",
  MI: "Michigan", MN: "Minnesota", MO: "Missouri", MS: "Mississippi",
  MT: "Montana", NC: "Caroline du Nord", ND: "Dakota du Nord",
  NE: "Nebraska", NH: "New Hampshire", NJ: "New Jersey",
  NM: "Nouveau-Mexique", NV: "Nevada", NY: "New York", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvanie", RI: "Rhode Island",
  SC: "Caroline du Sud", SD: "Dakota du Sud", TN: "Tennessee",
  TX: "Texas", UT: "Utah", VA: "Virginie", VT: "Vermont",
  WA: "Washington", WI: "Wisconsin", WV: "Virginie-Occidentale",
  WY: "Wyoming",
  // Expanded-mode entities
  AB: "Alberta", BC: "Colombie-Britannique", MB: "Manitoba",
  NB: "Nouveau-Brunswick", NL: "Terre-Neuve-et-Labrador", NS: "Nouvelle-Écosse",
  ON: "Ontario", PE: "Île-du-Prince-Édouard", QC: "Québec",
  SK: "Saskatchewan", NT: "Territoires du Nord",
  PR: "Porto Rico et Îles Vierges", AS: "Samoa américaines",
  GU: "Guam et Îles Mariannes du Nord", VE: "Venezuela", CU: "Cuba",
  KR: "Corée du Sud", JP: "Japon", KP: "Corée du Nord",
  PH: "Philippines", GL: "Groenland",
};

const IT_STATE_NAMES: Record<string, string> = {
  AK: "Alaska", AL: "Alabama", AR: "Arkansas", AZ: "Arizona",
  CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", IA: "Iowa", ID: "Idaho",
  IL: "Illinois", IN: "Indiana", KS: "Kansas", KY: "Kentucky",
  LA: "Louisiana", MA: "Massachusetts", MD: "Maryland", ME: "Maine",
  MI: "Michigan", MN: "Minnesota", MO: "Missouri", MS: "Mississippi",
  MT: "Montana", NC: "Carolina del Nord", ND: "Dakota del Nord",
  NE: "Nebraska", NH: "New Hampshire", NJ: "New Jersey",
  NM: "Nuovo Messico", NV: "Nevada", NY: "New York", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "Carolina del Sud", SD: "Dakota del Sud", TN: "Tennessee",
  TX: "Texas", UT: "Utah", VA: "Virginia", VT: "Vermont",
  WA: "Washington", WI: "Wisconsin", WV: "Virginia Occidentale",
  WY: "Wyoming",
  // Expanded-mode entities
  AB: "Alberta", BC: "Columbia Britannica", MB: "Manitoba",
  NB: "Nuovo Brunswick", NL: "Terranova e Labrador", NS: "Nuova Scozia",
  ON: "Ontario", PE: "Isola del Principe Edoardo", QC: "Québec",
  SK: "Saskatchewan", NT: "Territori del Nord",
  PR: "Porto Rico e Isole Vergini", AS: "Samoa Americane",
  GU: "Guam e Isole Marianne Settentrionali", VE: "Venezuela", CU: "Cuba",
  KR: "Corea del Sud", JP: "Giappone", KP: "Corea del Nord",
  PH: "Filippine", GL: "Groenlandia",
};

const RU_STATE_NAMES: Record<string, string> = {
  AK: "Аляска", AL: "Алабама", AR: "Арканзас", AZ: "Аризона",
  CA: "Калифорния", CO: "Колорадо", CT: "Коннектикут", DE: "Делавэр",
  FL: "Флорида", GA: "Джорджия", HI: "Гавайи", IA: "Айова",
  ID: "Айдахо", IL: "Иллинойс", IN: "Индиана", KS: "Канзас",
  KY: "Кентукки", LA: "Луизиана", MA: "Массачусетс", MD: "Мэриленд",
  ME: "Мэн", MI: "Мичиган", MN: "Миннесота", MO: "Миссури",
  MS: "Миссисипи", MT: "Монтана", NC: "Северная Каролина",
  ND: "Северная Дакота", NE: "Небраска", NH: "Нью-Гэмпшир",
  NJ: "Нью-Джерси", NM: "Нью-Мексико", NV: "Невада", NY: "Нью-Йорк",
  OH: "Огайо", OK: "Оклахома", OR: "Орегон", PA: "Пенсильвания",
  RI: "Род-Айленд", SC: "Южная Каролина", SD: "Южная Дакота",
  TN: "Теннесси", TX: "Техас", UT: "Юта", VA: "Виргиния",
  VT: "Вермонт", WA: "Вашингтон", WI: "Висконсин",
  WV: "Западная Виргиния", WY: "Вайоминг",
  // Expanded-mode entities
  AB: "Альберта", BC: "Британская Колумбия", MB: "Манитоба",
  NB: "Нью-Брансуик", NL: "Ньюфаундленд и Лабрадор", NS: "Новая Шотландия",
  ON: "Онтарио", PE: "Остров Принца Эдуарда", QC: "Квебек",
  SK: "Саскачеван", NT: "Северные территории",
  PR: "Пуэрто-Рико и Виргинские острова", AS: "Американское Самоа",
  GU: "Гуам и Северные Марианские острова", VE: "Венесуэла", CU: "Куба",
  KR: "Южная Корея", JP: "Япония", KP: "Северная Корея",
  PH: "Филиппины", GL: "Гренландия",
};

const HE_STATE_NAMES: Record<string, string> = {
  AK: "אלסקה", AL: "אלבמה", AR: "ארקנסו", AZ: "אריזונה",
  CA: "קליפורניה", CO: "קולורדו", CT: "קונטיקט", DE: "דלאוור",
  FL: "פלורידה", GA: "ג׳ורג׳יה", HI: "הוואי", IA: "איווה",
  ID: "איידהו", IL: "אילינוי", IN: "אינדיאנה", KS: "קנזס",
  KY: "קנטקי", LA: "לואיזיאנה", MA: "מסצ׳וסטס", MD: "מרילנד",
  ME: "מיין", MI: "מישיגן", MN: "מינסוטה", MO: "מיזורי",
  MS: "מיסיסיפי", MT: "מונטנה", NC: "צפון קרוליינה",
  ND: "צפון דקוטה", NE: "נברסקה", NH: "ניו המפשייר",
  NJ: "ניו ג׳רזי", NM: "ניו מקסיקו", NV: "נבדה", NY: "ניו יורק",
  OH: "אוהיו", OK: "אוקלהומה", OR: "אורגון", PA: "פנסילבניה",
  RI: "רוד איילנד", SC: "דרום קרוליינה", SD: "דרום דקוטה",
  TN: "טנסי", TX: "טקסס", UT: "יוטה", VA: "וירג׳יניה",
  VT: "ורמונט", WA: "וושינגטון", WI: "ויסקונסין",
  WV: "מערב וירג׳יניה", WY: "ויומינג",
  // Expanded-mode entities
  AB: "אלברטה", BC: "קולומביה הבריטית", MB: "מניטובה",
  NB: "ניו ברנזוויק", NL: "ניופאונדלנד ולברדור", NS: "נובה סקוטיה",
  ON: "אונטריו", PE: "האי הנסיך אדוארד", QC: "קוויבק",
  SK: "סקצ׳ואן", NT: "הטריטוריות הצפוניות",
  PR: "פוארטו ריקו ואיי הבתולה", AS: "סמואה האמריקנית",
  GU: "גואם ואיי מריאנה הצפוניים", VE: "ונצואלה", CU: "קובה",
  KR: "קוריאה הדרומית", JP: "יפן", KP: "קוריאה הצפונית",
  PH: "הפיליפינים", GL: "גרינלנד",
};

const OE_STATE_NAMES: Record<string, string> = {
  AK: "Alasca", AL: "Alabama", AR: "Arcansæs", AZ: "Arizona",
  CA: "Californea", CO: "Colorada", CT: "Connecticuta", DE: "Delewarwia",
  FL: "Florida", GA: "Georgia", HI: "Havaige", IA: "Iowa",
  ID: "Idahoa", IL: "Illinoesia", IN: "Indiana", KS: "Cansia",
  KY: "Kentuccia", LA: "Luisian", MA: "Massecusett", MD: "Mǣrelond",
  ME: "Mægen", MI: "Michigania", MN: "Minnesōta", MO: "Missuri",
  MS: "Mississippia", MT: "Montania", NC: "Norþ Carolin",
  ND: "Norþ Dacota", NE: "Nebraska", NH: "Nīwe Hamtunscīr",
  NJ: "Nīwe Iorcscīr", NM: "Nīwe Mexic", NV: "Nevada",
  NY: "Nīwe Eoforwīc", OH: "Ohium", OK: "Oclahom", OR: "Oregon",
  PA: "Pennsylvania", RI: "Rōd Ieg", SC: "Sūð Carolin",
  SD: "Sūð Dacota", TN: "Tennessea", TX: "Texas", UT: "Utahia",
  VA: "Virginia", VT: "Grēnmontania", WA: "Wæscingtūn",
  WI: "Visconsinia", WV: "Westran Virginia", WY: "Wyominga",
  // Expanded-mode entities
  AB: "Albeorta", BC: "Brytisc Columbia", MB: "Manitoba",
  NB: "Nīwe Brunswīc", NL: "Nīwfundland and Labrador", NS: "Nīwe Scotland",
  ON: "Ontario", PE: "Æþelinges Īeg", QC: "Cwebec",
  SK: "Saskatcewan", NT: "Norþerne Land",
  PR: "Rīce Port and Mædenīegland", AS: "Americanisc Samoa",
  GU: "Guam and Norþ Marianan", VE: "Venesuela", CU: "Cuba",
  KR: "Sūþ Corea", JP: "Iapan", KP: "Norþ Corea",
  PH: "Filippinas", GL: "Grēnland",
};

const STATE_NAME_MAPS: Partial<Record<Lang, Record<string, string>>> = {
  es: ES_STATE_NAMES,
  de: DE_STATE_NAMES,
  la: LATIN_STATE_NAMES,
  fr: FR_STATE_NAMES,
  it: IT_STATE_NAMES,
  ru: RU_STATE_NAMES,
  he: HE_STATE_NAMES,
  oe: OE_STATE_NAMES,
};

function makeTranslator(
  lang: Lang,
  customPartyNames: Partial<Record<PartyId, string>> = {},
  effectiveParties: Record<PartyId, PartyMeta> = PARTIES,
): Translator {
  const dict = DICTIONARIES[lang];
  const formatter = new Intl.NumberFormat(LOCALE[lang]);
  const t = (key: MessageKey, vars?: Record<string, string | number>) => {
    let s = dict[key] ?? en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        s = s.replaceAll(`{${k}}`, String(v));
      }
    }
    if (lang === "la") s = romanise(s);
    return s;
  };
  const tx = (s: string) => (lang === "la" ? romanise(s) : s);
  const isLa = lang === "la";
  // Latin number rendering: integers become Roman numerals (with "S"
  // = semis for half-units), percentages round to whole values, and
  // every other locale falls back to native Intl.NumberFormat output.
  const fmt = (n: number) =>
    isLa ? romanInt(Math.round(n)) : formatter.format(n);
  const pctFmtCache: Record<number, Intl.NumberFormat> = {};
  const getPctFmt = (digits: number) =>
    (pctFmtCache[digits] ??= new Intl.NumberFormat(LOCALE[lang], {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }));
  const num = (n: number, fractionDigits = 1) =>
    isLa ? romanNum(n) : getPctFmt(fractionDigits).format(n);
  const pct = (n: number, fractionDigits = 1) =>
    isLa
      ? `${romanInt(Math.round(n))}%`
      : `${getPctFmt(fractionDigits).format(n)}%`;
  const pp = (n: number, fractionDigits = 1) =>
    isLa
      ? `${romanNum(n)}${t("pointsSuffix")}`
      : `${getPctFmt(fractionDigits).format(n)}${t("pointsSuffix")}`;
  const partyName = (p: PartyId) => {
    const override = customPartyNames[p];
    if (override) return isLa ? romanise(override) : override;
    // If the user edited this party via the Create / Edit Party dialog, the
    // live name in `effectiveParties` will diverge from the static default —
    // prefer that over the translated dictionary entry. This works for both
    // user-slot parties (no PARTY_KEY entry) and fixed parties whose name
    // the user has rewritten.
    const liveMeta = effectiveParties[p];
    const staticDefault = PARTIES[p]?.name;
    if (liveMeta && liveMeta.name !== staticDefault) {
      return isLa ? romanise(liveMeta.name) : liveMeta.name;
    }
    const key = PARTY_KEY[p];
    if (key) return t(key);
    // User-slot parties without an explicit override: fall back to the
    // static default placeholder ("Party 1" / "Party 2" / …) so a slot
    // referenced before instantiation still renders something.
    const liveName = liveMeta?.name ?? staticDefault ?? p;
    return isLa ? romanise(liveName) : liveName;
  };
  const stateNameMap = STATE_NAME_MAPS[lang];
  const stateName = (abbr: string, englishName: string) => {
    const translated = stateNameMap?.[abbr] ?? englishName;
    return lang === "la" ? romanise(translated) : translated;
  };
  const getParty = (p: PartyId): PartyMeta => effectiveParties[p] ?? PARTIES[p];
  return {
    lang,
    t,
    tx,
    fmt,
    num,
    pct,
    pp,
    partyName,
    stateName,
    getParty,
    effectiveParties,
  };
}

const LangContext = createContext<Translator>(makeTranslator("en"));

export function LangProvider({
  lang,
  customPartyNames,
  effectiveParties,
  children,
}: {
  lang: Lang;
  customPartyNames?: Partial<Record<PartyId, string>>;
  effectiveParties?: Record<PartyId, PartyMeta>;
  children: ReactNode;
}) {
  const value = useMemo(
    () => makeTranslator(lang, customPartyNames, effectiveParties),
    [lang, customPartyNames, effectiveParties],
  );
  return createElement(LangContext.Provider, { value }, children);
}

export function useT(): Translator {
  return useContext(LangContext);
}
