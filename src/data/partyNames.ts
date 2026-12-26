// Names for the parties in a country template, in every interface language.
// English is the name stored on the party. Any name in this table still counts as
// unedited, so the label follows the language and a share link stays short.
import type { PartyDef } from "../engine/types.ts";
import { NATIVE, TEMPLATES } from "./templates.ts";

export type PartyTrio = readonly [name: string, short: string, plural?: string];
type LangId = "es" | "de" | "fr" | "it" | "ru" | "he" | "la" | "oe" | "ko" | "ja" | "tl" | "haw" | "zh" | "py" | "pt" | "nl" | "sco" | "chr" | "jam" | "gul" | "aave";

const T = (x: Record<LangId, PartyTrio>) => x;

/** Home-language rows match the native labels. Russian carries stress marks (U+0301). */
const TR: Record<string, Record<LangId, PartyTrio>> = {
  "de-cdu": T({
    es: ["CDU/CSU", "Unión", "la Unión"], de: ["CDU/CSU", "Union", "die Union"], fr: ["CDU/CSU", "Union", "l’Union"], it: ["CDU/CSU", "Unione", "l’Unione"],
    ru: ["ХДС/ХСС", "Сою́з", "Сою́з"], he: ["CDU/CSU", "האיחוד", "האיחוד"], la: ["CDU/CSU", "Unio", "Unio"], oe: ["CDU/CSU", "Geþoft", "sēo Geþoft"],
    ko: ["기민련/기사련", "기민", "기민련"], ja: ["CDU/CSU", "連合", "連合"], tl: ["CDU/CSU", "Unyon", "ang Unyon"], haw: ["CDU/CSU", "Hui", "ka Hui"], zh: ["基民盟/基社盟", "联盟", "联盟"],
    py: ["Jī mín méng / jī shè méng", "Liánméng", "Lián méng"], pt: ["CDU/CSU", "União", "a União"], nl: ["CDU/CSU", "Unie", "de Unie"], sco: ["CDU/CSU", "Union", "the Union"],
    chr: ["ᏥᏌᏱ ᎢᏧᎳ", "ᎢᏧᎳ", "Ꮎ ᎢᏧᎳ"],
    jam: ["CDU/CSU", "Yuunyan", "di Yuunyan"], gul: ["CDU/CSU", "Union", "de Union"], aave: ["CDU/CSU", "Union", "the Union"],
  }),
  "de-spd": T({
    es: ["Partido Socialdemócrata", "SPD", "los socialdemócratas"], de: ["Sozialdemokratische Partei Deutschlands", "SPD", "die Sozialdemokraten"], fr: ["Parti social-démocrate", "SPD", "les sociaux-démocrates"], it: ["Partito Socialdemocratico", "SPD", "i socialdemocratici"],
    ru: ["Социал-демократи́ческая па́ртия", "SPD", "социал-демокра́ты"], he: ["המפלגה הסוציאל-דמוקרטית", "SPD", "הסוציאל-דמוקרטים"], la: ["Factio socialis democratica", "SPD", "Socialdemocratae"], oe: ["Folclic wealdendgeferrǣden", "SPD", "þā wealdendan"],
    ko: ["사회민주당", "SPD", "사민당"], ja: ["社会民主党", "SPD", "社民党"], tl: ["Partido Sosyal-Demokrata", "SPD", "ang mga sosyal-demokrata"], haw: ["ʻAoʻao Demokalaka Kaiāulu", "SPD", "nā demokalaka kaiāulu"], zh: ["社会民主党", "SPD", "社民党"],
    py: ["Shè huì mín zhǔ dǎng", "SPD", "Shè mín dǎng"], pt: ["Partido Social-Democrata", "SPD", "os social-democratas"], nl: ["Sociaaldemocratische Partij", "SPD", "de sociaaldemocraten"], sco: ["Social Democratic Pairty", "SPD", "the Social Democrats"],
    chr: ["ᎢᏧᎳ ᏴᏫ ᎤᎾᏙᏢᎯ", "SPD", "ᎢᏧᎳ ᎠᏂᏴᏫ"],
    jam: ["Suoshal Demakratik Paati", "SPD", "di Suoshal Demakrat dem"], gul: ["De Social Democrat Paaty", "SPD", "de Social Democrat dem"], aave: ["Social Democratic Party", "SPD", "the Social Democrats"],
  }),
  "de-afd": T({
    es: ["Alternativa para Alemania", "AfD"], de: ["Alternative für Deutschland", "AfD"], fr: ["Alternative pour l’Allemagne", "AfD"], it: ["Alternativa per la Germania", "AfD"],
    ru: ["Альтернати́ва для Герма́нии", "AfD"], he: ["אלטרנטיבה לגרמניה", "AfD"], la: ["Optio pro Germania", "AfD"], oe: ["Ōþerweg for Germanian", "AfD"],
    ko: ["독일을 위한 대안", "AfD"], ja: ["ドイツのための選択肢", "AfD"], tl: ["Alternatibo para sa Alemanya", "AfD"], haw: ["Koho ʻē no Kelemānia", "AfD"], zh: ["德国选择党", "AfD"],
    py: ["Dé guó xuǎn zé dǎng", "AfD"], pt: ["Alternativa para a Alemanha", "AfD"], nl: ["Alternatief voor Duitsland", "AfD"], sco: ["Alternative for Duitsland", "AfD"],
    chr: ["ᏣᎹᏂ ᏐᎢ ᎢᎬᏱ", "AfD"],
    jam: ["Altornativ fi Joermani", "AfD"], gul: ["Alternative fuh Germany", "AfD"], aave: ["Alternative for Germany", "AfD"],
  }),
  "de-gru": T({
    es: ["Alianza 90/Los Verdes", "Verdes", "los verdes"], de: ["Bündnis 90/Die Grünen", "Grüne", "die Grünen"], fr: ["Alliance 90/Les Verts", "Verts", "les Verts"], it: ["Alleanza 90/I Verdi", "Verdi", "i Verdi"],
    ru: ["Сою́з 90/«Зелёные»", "Зелёные", "«Зелёные»"], he: ["ברית 90/הירוקים", "ירוקים", "הירוקים"], la: ["Foedus XC et Virides", "Virides", "Virides"], oe: ["Geþoft 90 and þā Grēnan", "Grēne", "þā Grēnan"],
    ko: ["동맹 90/녹색당", "녹색", "녹색당"], ja: ["同盟90/緑の党", "緑", "緑の党"], tl: ["Alyansa 90/Ang mga Berde", "Berde", "ang mga berde"], haw: ["Hui 90 a me nā ʻŌmaʻomaʻo", "ʻŌmaʻo", "nā ʻōmaʻomaʻo"], zh: ["联盟90/绿党", "绿党", "绿党"],
    py: ["Lián méng 90/ lǜ dǎng", "Lǜdǎng", "Lǜ dǎng"], pt: ["Aliança 90/Os Verdes", "Verdes", "os verdes"], nl: ["Alliantie 90/De Groenen", "Groen", "de Groenen"], sco: ["Allyance 90/The Greens", "Green", "the Greens"],
    chr: ["ᏐᏁᎳᏍᎪᎯ ᎢᏧᎳ ᎠᎴ ᎢᏤ ᎠᏂᏴᏫ", "ᎢᏤ", "ᎢᏤ ᎠᏂᏴᏫ"],
    jam: ["Alyans 90/Di Griin dem", "Griin", "di Griin dem"], gul: ["Alliance 90/De Green dem", "Green", "de Green dem"], aave: ["Alliance 90/The Greens", "Grüne", "the Greens"],
  }),
  "de-lin": T({
    es: ["La Izquierda", "Izqda"], de: ["Die Linke", "Linke"], fr: ["La Gauche", "Gauche"], it: ["La Sinistra", "Sinistra"],
    ru: ["Ле́вая", "Левая"], he: ["השמאל", "שמאל"], la: ["Sinistra", "Sinistra"], oe: ["sēo Winstre", "Winstre"],
    ko: ["좌파당", "좌파"], ja: ["左翼党", "左翼"], tl: ["Ang Kaliwa", "Kaliwa"], haw: ["Ka Hema", "Hema"], zh: ["左翼党", "左翼"],
    py: ["Zuǒ yì dǎng", "Zuǒyì"], pt: ["A Esquerda", "Esquerda"], nl: ["De Linkse", "Links"], sco: ["The Left", "Left"],
    chr: ["ᎠᎦᏍᎦᏂ", "ᎠᎦᏍᎦᏂ"],
    jam: ["Di Lef", "Lef"], gul: ["De Lef", "Lef"], aave: ["The Left", "Linke"],
  }),
  "de-bsw": T({
    es: ["Alianza Sahra Wagenknecht", "BSW"], de: ["Bündnis Sahra Wagenknecht", "BSW"], fr: ["Alliance Sahra Wagenknecht", "BSW"], it: ["Alleanza Sahra Wagenknecht", "BSW"],
    ru: ["Алья́нс Са́ры Вагенкне́хт", "BSW"], he: ["ברית סארה וגנקנכט", "BSW"], la: ["Foedus Sahrae Wagenknecht", "BSW"], oe: ["Geþoft Sahran Wagenknecht", "BSW"],
    ko: ["자라 바겐크네히트 동맹", "BSW"], ja: ["ザーラ・ヴァーゲンクネヒト同盟", "BSW"], tl: ["Alyansa ni Sahra Wagenknecht", "BSW"], haw: ["Hui ʻo Sahra Wagenknecht", "BSW"], zh: ["莎拉·瓦根克内希特联盟", "BSW"],
    py: ["Shā lā · wǎ gēn kè nèi xī tè lián méng", "BSW"], pt: ["Aliança Sahra Wagenknecht", "BSW"], nl: ["Alliantie Sahra Wagenknecht", "BSW"], sco: ["Sahra Wagenknecht Allyance", "BSW"],
    chr: ["ᏌᎭᎳ ᏩᎨᏂᎨᏁᏥ ᎢᏧᎳ", "BSW"],
    jam: ["Sara Wagenknecht Alyans", "BSW"], gul: ["De Sahra Wagenknecht Alliance", "BSW"], aave: ["Sahra Wagenknecht Alliance", "BSW"],
  }),
  "de-fdp": T({
    es: ["Partido Democrático Libre", "FDP", "los demócratas libres"], de: ["Freie Demokratische Partei", "FDP", "die Freien Demokraten"], fr: ["Parti libéral-démocrate", "FDP", "les libéraux-démocrates"], it: ["Partito Liberale Democratico", "FDP", "i liberaldemocratici"],
    ru: ["Свобо́дная демократи́ческая па́ртия", "FDP", "свобо́дные демокра́ты"], he: ["המפלגה הדמוקרטית החופשית", "FDP", "הדמוקרטים החופשיים"], la: ["Factio democratica libera", "FDP", "Democratici liberi"], oe: ["Frēo folcwealdendgeferrǣden", "FDP", "þā frēowan"],
    ko: ["자유민주당", "FDP", "자민당"], ja: ["自由民主党（ドイツ）", "FDP", "自由民主党"], tl: ["Malayang Partido Demokrata", "FDP", "ang malayang demokrata"], haw: ["ʻAoʻao Demokalaka Kūʻokoʻa", "FDP", "nā demokalaka kūʻokoʻa"], zh: ["德国自由民主党", "FDP", "自民党"],
    py: ["Dé guó zì yóu mín zhǔ dǎng", "FDP", "Zì mín dǎng"], pt: ["Partido Democrático Liberal", "FDP", "os democratas livres"], nl: ["Vrije Democratische Partij", "FDP", "de vrije democraten"], sco: ["Free Democratic Pairty", "FDP", "the Free Democrats"],
    chr: ["ᎤᏓᏅᏛ ᏴᏫ ᎤᎾᏙᏢᎯ", "FDP", "ᎤᏓᏅᏛ ᎠᏂᏴᏫ"],
    jam: ["Frii Demakratik Paati", "FDP", "di Frii Demakrat dem"], gul: ["De Free Democrat Paaty", "FDP", "de Free Democrat dem"], aave: ["Free Democratic Party", "FDP", "the Free Democrats"],
  }),
  "de-fw": T({
    es: ["Votantes Libres", "FW"], de: ["Freie Wähler", "FW"], fr: ["Électeurs libres", "FW"], it: ["Elettori Liberi", "FW"],
    ru: ["Свобо́дные избира́тели", "FW"], he: ["בוחרים חופשיים", "FW"], la: ["Electores liberi", "FW"], oe: ["Frēo cēosendas", "FW"],
    ko: ["자유유권자", "FW"], ja: ["自由選挙人", "FW"], tl: ["Malayang Botante", "FW"], haw: ["Nā Mea Koho Kūʻokoʻa", "FW"], zh: ["自由选民", "FW"],
    py: ["Zì yóu xuǎn mín", "FW"], pt: ["Eleitores Livres", "FW"], nl: ["Vrije Kiezers", "FW"], sco: ["Free Voters", "FW"],
    chr: ["ᎤᏓᏅᏛ ᎠᏂᏓᏑᏰᏍᎩ", "FW"],
    jam: ["Frii Vuota dem", "FW"], gul: ["De Free Vota dem", "FW"], aave: ["Free Voters", "FW"],
  }),
  "uk-lab": T({
    es: ["Laborista", "Lab", "los laboristas"], de: ["Labour", "Lab", "Labour"], fr: ["Parti travailliste", "Lab", "les travaillistes"], it: ["Laburisti", "Lab", "i laburisti"],
    ru: ["Лейбори́стская па́ртия", "Lab", "лейбори́сты"], he: ["הלייבור", "Lab", "הלייבור"], la: ["Factio laboris", "Lab", "Laboratores"], oe: ["Weorcgeferrǣden", "Lab", "þā weorcendan"],
    ko: ["노동당", "Lab", "노동당"], ja: ["労働党", "Lab", "労働党"], tl: ["Partido Laborista", "Lab", "ang mga laborista"], haw: ["ʻAoʻao Hana", "Lab", "ka ʻaoʻao hana"], zh: ["工党", "Lab", "工党"],
    py: ["Gōng dǎng", "Lab", "Gōng dǎng"], pt: ["Trabalhista", "Lab", "os trabalhistas"], nl: ["Labour", "Lab", "Labour"], sco: ["Labour", "Lab", "Labour"],
    chr: ["ᎠᏂᎵᏍᏕᎵᏍᎩ", "Lab", "ᎠᏂᎵᏍᏕᎵᏍᎩ"],
    jam: ["Lieba", "Lab", "Lieba"], gul: ["De Wok Paaty", "Lab", "de Wok dem"], aave: ["Labour", "Lab", "Labour"],
  }),
  "uk-con": T({
    es: ["Conservador", "Con", "los conservadores"], de: ["Konservative", "Con", "die Konservativen"], fr: ["Parti conservateur", "Con", "les conservateurs"], it: ["Conservatore", "Con", "i conservatori"],
    ru: ["Консервати́вная па́ртия", "Con", "консерва́торы"], he: ["המפלגה השמרנית", "Con", "השמרנים"], la: ["Factio conservativa", "Con", "Conservativi"], oe: ["Healdendgeferrǣden", "Con", "þā healdendan"],
    ko: ["보수당", "Con", "보수당"], ja: ["保守党", "Con", "保守党"], tl: ["Konserbatibo", "Con", "ang mga konserbatibo"], haw: ["ʻAoʻao Mālama", "Con", "nā mālama"], zh: ["保守党", "Con", "保守党"],
    py: ["Bǎo shǒu dǎng", "Con", "Bǎo shǒu dǎng"], pt: ["Conservador", "Con", "os conservadores"], nl: ["Conservatief", "Con", "de conservatieven"], sco: ["Conservative", "Con", "the Conservatives"],
    chr: ["ᎠᎦᏴᎵ ᎤᎬᏩᎵ", "Con", "ᎠᎦᏴᎵ ᎠᏂᏴᏫ"],
    jam: ["Kansavativ", "Con", "di Kansavativ dem"], gul: ["De Conservative Paaty", "Con", "de Conservative dem"], aave: ["Conservative", "Con", "the Conservatives"],
  }),
  "uk-ref": T({
    es: ["Reform UK", "Reform"], de: ["Reform UK", "Reform"], fr: ["Reform UK", "Reform"], it: ["Reform UK", "Reform"],
    ru: ["«Рефо́рм UK»", "Reform"], he: ["רפורם בריטניה", "Reform"], la: ["Reformatio Britanniae", "Reform"], oe: ["Ednīwung Brytene", "Reform"],
    ko: ["리폼 UK", "Reform"], ja: ["リフォームUK", "Reform"], tl: ["Reform UK", "Reform"], haw: ["Hoʻoponopono UK", "Reform"], zh: ["英国改革党", "Reform"],
    py: ["Yīng guó gǎi gé dǎng", "Reform"], pt: ["Reforma Reino Unido", "Reforma"], nl: ["Reform UK", "Reform"], sco: ["Reform UK", "Reform"],
    chr: ["ᎢᏤᎠᏁᎸ ᏳᎨ", "ᎢᏤᎢᏳ"],
    jam: ["Rifoorm UK", "Rifoorm"], gul: ["Reform UK", "Reform"], aave: ["Reform UK", "Reform"],
  }),
  "uk-ld": T({
    es: ["Liberal Demócratas", "LD", "los liberaldemócratas"], de: ["Liberaldemokraten", "LD", "die Liberaldemokraten"], fr: ["Libéraux-démocrates", "LD", "les libéraux-démocrates"], it: ["Liberal Democratici", "LD", "i liberaldemocratici"],
    ru: ["Либерал-демокра́ты", "LD", "либерал-демокра́ты"], he: ["הליברל-דמוקרטים", "LD", "הליברל-דמוקרטים"], la: ["Democratici liberales", "LD", "Democratici liberales"], oe: ["Frēolīce folcwealdendan", "LD", "þā frēolīcan"],
    ko: ["자유민주당", "LD", "자민당"], ja: ["自由民主党（英国）", "LD", "自由民主党"], tl: ["Liberal Demokrata", "LD", "ang mga liberal demokrata"], haw: ["Demokalaka Līberala", "LD", "nā demokalaka līberala"], zh: ["自由民主党", "LD", "自民党"],
    py: ["Zì yóu mín zhǔ dǎng", "LD", "Zì mín dǎng"], pt: ["Liberais Democratas", "LD", "os liberal-democratas"], nl: ["Liberaal-Democraten", "LD", "de liberaal-democraten"], sco: ["Liberal Democrats", "LD", "the Liberal Democrats"],
    chr: ["ᎤᏓᏅᏛ ᎠᏂᏯᏖᎾ", "LD", "ᎤᏓᏅᏛ ᎠᏂᏯᏖᎾ"],
    jam: ["Libaral Demakrat dem", "LD", "di Libaral Demakrat dem"], gul: ["De Liberal Democrat dem", "LD", "de Liberal Democrat dem"], aave: ["Liberal Democrats", "LD", "the Liberal Democrats"],
  }),
  "uk-grn": T({
    es: ["Partido Verde", "Verde", "los verdes"], de: ["Grüne", "Grün", "die Grünen"], fr: ["Parti vert", "Vert", "les Verts"], it: ["Partito Verde", "Verdi", "i Verdi"],
    ru: ["Па́ртия зелёных", "Зелёные", "зелёные"], he: ["המפלגה הירוקה", "ירוק", "הירוקים"], la: ["Factio viridis", "Viridis", "Virides"], oe: ["Grēne geferrǣden", "Grēne", "þā Grēnan"],
    ko: ["녹색당", "녹색", "녹색당"], ja: ["緑の党", "緑", "緑の党"], tl: ["Partido Berde", "Berde", "ang mga berde"], haw: ["ʻAoʻao ʻŌmaʻomaʻo", "ʻŌmaʻo", "nā ʻōmaʻomaʻo"], zh: ["绿党", "绿党", "绿党"],
    py: ["Lǜ dǎng", "Lǜdǎng", "Lǜ dǎng"], pt: ["Partido Verde", "Verde", "os verdes"], nl: ["Groene Partij", "Groen", "de Groenen"], sco: ["Green Pairty", "Green", "the Greens"],
    chr: ["ᎢᏤ ᎤᎾᏙᏢᎯ", "ᎢᏤ", "ᎢᏤ ᎠᏂᏴᏫ"],
    jam: ["Griin Paati", "Griin", "di Griin dem"], gul: ["De Green Paaty", "Green", "de Green dem"], aave: ["Green Party", "Green", "the Greens"],
  }),
  "uk-snp": T({
    es: ["Partido Nacional Escocés", "SNP"], de: ["Schottische Nationalpartei", "SNP"], fr: ["Parti national écossais", "SNP"], it: ["Partito Nazionale Scozzese", "SNP"],
    ru: ["Шотла́ндская национа́льная па́ртия", "SNP"], he: ["המפלגה הלאומית הסקוטית", "SNP"], la: ["Factio nationalis Scotica", "SNP"], oe: ["Scyttisc þēodgeferrǣden", "SNP"],
    ko: ["스코틀랜드 국민당", "SNP"], ja: ["スコットランド国民党", "SNP"], tl: ["Partido Nasyonal ng Eskosya", "SNP"], haw: ["ʻAoʻao Lāhui o Kekokia", "SNP"], zh: ["苏格兰民族党", "SNP"],
    py: ["Sū gé lán mín zú dǎng", "SNP"], pt: ["Partido Nacional Escocês", "SNP"], nl: ["Schotse Nationale Partij", "SNP"], sco: ["Scots Naitional Pairty", "SNP"],
    chr: ["ᏍᎪᏘᎳᏂᏗ ᎠᏰᎵ ᎤᎾᏙᏢᎯ", "SNP"],
    jam: ["Skatish Nashinal Paati", "SNP"], gul: ["De Scottish Nation Paaty", "SNP"], aave: ["Scottish National Party", "SNP"],
  }),
  "uk-pc": T({
    es: ["Plaid Cymru", "PC"], de: ["Plaid Cymru", "PC"], fr: ["Plaid Cymru", "PC"], it: ["Plaid Cymru", "PC"],
    ru: ["Плайд Ка́мри", "PC"], he: ["פלייד קמרי", "PC"], la: ["Factio Cambriae", "PC"], oe: ["Wēalisc geferrǣden", "PC"],
    ko: ["플라이드 컴리", "PC"], ja: ["プライド・カムリ", "PC"], tl: ["Plaid Cymru", "PC"], haw: ["Plaid Cymru", "PC"], zh: ["威尔士党", "PC"],
    py: ["Wēi ěr shì dǎng", "PC"], pt: ["Plaid Cymru", "PC"], nl: ["Plaid Cymru", "PC"], sco: ["Plaid Cymru", "PC"],
    chr: ["ᏪᎵᏍ ᎤᎾᏙᏢᎯ", "PC"],
    jam: ["Plaid Cymru", "PC"], gul: ["Plaid Cymru", "PC"], aave: ["Plaid Cymru", "PC"],
  }),
  "uk-dup": T({
    es: ["Partido Unionista Democrático", "DUP"], de: ["Demokratische Unionisten", "DUP"], fr: ["Parti unioniste démocrate", "DUP"], it: ["Partito Unionista Democratico", "DUP"],
    ru: ["Демократи́ческая юниони́стская па́ртия", "DUP"], he: ["המפלגה היוניוניסטית הדמוקרטית", "DUP"], la: ["Factio unionis democratica", "DUP"], oe: ["Folcwealdendlic geānlǣhtend", "DUP"],
    ko: ["민주연합당", "DUP"], ja: ["民主統一党", "DUP"], tl: ["Partido Demokratikong Unyonista", "DUP"], haw: ["ʻAoʻao Hui Demokalaka", "DUP"], zh: ["民主统一党", "DUP"],
    py: ["Mín zhǔ tǒng yī dǎng", "DUP"], pt: ["Partido Unionista Democrático", "DUP"], nl: ["Democratische Unionistische Partij", "DUP"], sco: ["Democratic Unionist Pairty", "DUP"],
    chr: ["ᏴᏫ ᎠᏯᏖᎾ ᎢᏧᎳ ᎤᎾᏙᏢᎯ", "DUP"],
    jam: ["Demakratik Yuunyanis Paati", "DUP"], gul: ["De Democrat Union Paaty", "DUP"], aave: ["Democratic Unionist Party", "DUP"],
  }),
  "kr-dpk": T({
    es: ["Partido Democrático de Corea", "DPK", "los demócratas"], de: ["Demokratische Partei Koreas", "DPK", "die Demokraten"], fr: ["Parti démocrate de Corée", "DPK", "les démocrates"], it: ["Partito Democratico di Corea", "DPK", "i democratici"],
    ru: ["Демократи́ческая па́ртия Коре́и", "DPK", "демокра́ты"], he: ["המפלגה הדמוקרטית של קוריאה", "DPK", "הדמוקרטים"], la: ["Factio democratica Coreae", "DPK", "Democratici"], oe: ["Folcwealdendgeferrǣden Corean", "DPK", "þā wealdendan"],
    ko: ["더불어민주당", "민주", "민주당"], ja: ["共に民主党", "DPK", "民主党"], tl: ["Partido Demokratiko ng Korea", "DPK", "ang mga demokrata"], haw: ["ʻAoʻao Demokalaka o Kōlea", "DPK", "nā demokalaka"], zh: ["共同民主党", "DPK", "民主党"],
    py: ["Gòng tóng mín zhǔ dǎng", "DPK", "Mín zhǔ dǎng"], pt: ["Partido Democrático da Coreia", "DPK", "os democratas"], nl: ["Democratische Partij van Korea", "DPK", "de democraten"], sco: ["Democratic Pairty o Korea", "DPK", "the Democrats"],
    chr: ["ᎪᎵᎠ ᏴᏫ ᎤᎾᏙᏢᎯ", "DPK", "ᏴᏫ ᎠᏂᏯᏖᎾ"],
    jam: ["Demakratik Paati a Kuoria", "DPK", "di Demakrat dem"], gul: ["De Democrat Paaty ob Korea", "DPK", "de Democrat dem"], aave: ["Democratic Party of Korea", "DPK", "the Democrats"],
  }),
  "kr-ppp": T({
    es: ["Partido del Poder Popular", "PPP"], de: ["Partei der Volkskraft", "PPP"], fr: ["Parti du pouvoir populaire", "PPP"], it: ["Partito del Potere Popolare", "PPP"],
    ru: ["Па́ртия наро́дной си́лы", "PPP"], he: ["מפלגת כוח העם", "PPP"], la: ["Factio potestatis popularis", "PPP"], oe: ["Folces miht", "PPP"],
    ko: ["국민의힘", "국힘"], ja: ["国民の力", "PPP"], tl: ["Partido Lakas ng Bayan", "PPP"], haw: ["ʻAoʻao Mana o ka Lāhui", "PPP"], zh: ["国民力量", "PPP"],
    py: ["Guó mín lì liàng", "PPP"], pt: ["Partido do Poder Popular", "PPP"], nl: ["Volkskrachtpartij", "PPP"], sco: ["Fowk Power Pairty", "PPP"],
    chr: ["ᏴᏫ ᎤᎵᏏᎩ ᎤᎾᏙᏢᎯ", "PPP"],
    jam: ["Piipl Powa Paati", "PPP"], gul: ["De People Power Paaty", "PPP"], aave: ["People Power Party", "PPP"],
  }),
  "kr-rkp": T({
    es: ["Partido de la Reconstrucción de Corea", "RKP"], de: ["Partei des Wiederaufbaus Koreas", "RKP"], fr: ["Parti de la reconstruction de la Corée", "RKP"], it: ["Partito della Ricostruzione della Corea", "RKP"],
    ru: ["Па́ртия восстановле́ния Коре́и", "RKP"], he: ["מפלגת בניין קוריאה מחדש", "RKP"], la: ["Factio restitutionis Coreae", "RKP"], oe: ["Edstaþolung Corean", "RKP"],
    ko: ["조국혁신당", "혁신"], ja: ["祖国革新党", "RKP"], tl: ["Partido ng Muling Pagbuo ng Korea", "RKP"], haw: ["ʻAoʻao Kūkulu Hou o Kōlea", "RKP"], zh: ["祖国革新党", "RKP"],
    py: ["Zǔ guó gé xīn dǎng", "RKP"], pt: ["Partido da Reconstrução da Coreia", "RKP"], nl: ["Partij voor de Heropbouw van Korea", "RKP"], sco: ["Rebiggin Korea Pairty", "RKP"],
    chr: ["ᎪᎵᎠ ᎢᏤ ᎠᏓᏁᎸ ᎤᎾᏙᏢᎯ", "RKP"],
    jam: ["Ribiil Kuoria Paati", "RKP"], gul: ["De Paaty wa build Korea back", "RKP"], aave: ["Rebuilding Korea Party", "RKP"],
  }),
  "kr-ref": T({
    es: ["Partido Reformista", "Reform"], de: ["Reformpartei", "Reform"], fr: ["Parti réformiste", "Reform"], it: ["Partito Riformista", "Reform"],
    ru: ["Па́ртия рефо́рм", "Reform"], he: ["מפלגת הרפורמה", "רפורמה"], la: ["Factio reformationis", "Reform"], oe: ["Ednīwunggeferrǣden", "Reform"],
    ko: ["개혁신당", "개혁"], ja: ["改革新党", "改革"], tl: ["Partido Reporma", "Reform"], haw: ["ʻAoʻao Hoʻoponopono", "Reform"], zh: ["改革新党", "Reform"],
    py: ["Gǎi gé xīn dǎng", "Reform"], pt: ["Partido da Reforma", "Reforma"], nl: ["Hervormingspartij", "Reform"], sco: ["Reform Pairty", "Reform"],
    chr: ["ᎢᏤᎠᏁᎸ ᎤᎾᏙᏢᎯ", "ᎢᏤᎢᏳ"],
    jam: ["Rifoorm Paati", "Rifoorm"], gul: ["De Reform Paaty", "Reform"], aave: ["Reform Party", "Reform"],
  }),
  "kr-prog": T({
    es: ["Partido Progresista", "Prog"], de: ["Fortschrittspartei", "Prog"], fr: ["Parti progressiste", "Prog"], it: ["Partito Progressista", "Prog"],
    ru: ["Прогресси́вная па́ртия", "Prog"], he: ["המפלגה הפרוגרסיבית", "Prog"], la: ["Factio progressiva", "Prog"], oe: ["Forþgangend", "Prog"],
    ko: ["진보당", "진보"], ja: ["進歩党", "Prog"], tl: ["Partido Progresibo", "Prog"], haw: ["ʻAoʻao Holomua", "Prog"], zh: ["进步党", "Prog"],
    py: ["Jìn bù dǎng", "Prog"], pt: ["Partido Progressista", "Prog"], nl: ["Progressieve Partij", "Prog"], sco: ["Progressive Pairty", "Prog"],
    chr: ["ᎢᎬᏱᎡᎪᎯ ᎤᎾᏙᏢᎯ", "Prog"],
    jam: ["Pragresiv Paati", "Prog"], gul: ["De Progressive Paaty", "Prog"], aave: ["Progressive Party", "Prog"],
  }),
  "kr-jus": T({
    es: ["Partido de la Justicia", "Just"], de: ["Gerechtigkeitspartei", "Justiz"], fr: ["Parti de la justice", "Just"], it: ["Partito della Giustizia", "Giust"],
    ru: ["Па́ртия справедли́вости", "Спр"], he: ["מפלגת הצדק", "צדק"], la: ["Factio iustitiae", "Iust"], oe: ["Rihtgeferrǣden", "Riht"],
    ko: ["정의당", "정의"], ja: ["正義党", "正義"], tl: ["Partido ng Katarungan", "Katar"], haw: ["ʻAoʻao Pono", "Pono"], zh: ["正义党", "正义"],
    py: ["Zhèng yì dǎng", "Zhèngyì"], pt: ["Partido da Justiça", "Justiça"], nl: ["Rechtvaardigheidspartij", "Recht"], sco: ["Justice Pairty", "Justice"],
    chr: ["ᏚᏳᎪᏛ ᎤᎾᏙᏢᎯ", "ᏚᏳᎪᏛ"],
    jam: ["Jostis Paati", "Jostis"], gul: ["De Justice Paaty", "Justice"], aave: ["Justice Party", "Justice"],
  }),
  "jp-ldp": T({
    es: ["Partido Liberal Democrático", "LDP", "los liberaldemócratas"], de: ["Liberaldemokratische Partei", "LDP", "die Liberaldemokraten"], fr: ["Parti libéral-démocrate", "LDP", "les libéraux-démocrates"], it: ["Partito Liberal Democratico", "LDP", "i liberaldemocratici"],
    ru: ["Либера́льно-демократи́ческая па́ртия", "LDP", "либерал-демокра́ты"], he: ["המפלגה הליברל-דמוקרטית", "LDP", "הליברל-דמוקרטים"], la: ["Factio liberalis democratica", "LDP", "Liberales democratici"], oe: ["Frēolic folcwealdendgeferrǣden", "LDP", "þā frēolīcan"],
    ko: ["자유민주당", "LDP", "자민당"], ja: ["自由民主党", "自民", "自民党"], tl: ["Partido Liberal Demokrata", "LDP", "ang mga liberal demokrata"], haw: ["ʻAoʻao Demokalaka Līberala", "LDP", "nā demokalaka līberala"], zh: ["自由民主党", "LDP", "自民党"],
    py: ["Zì yóu mín zhǔ dǎng", "LDP", "Zì mín dǎng"], pt: ["Partido Liberal Democrático", "LDP", "os liberal-democratas"], nl: ["Liberaal-Democratische Partij", "LDP", "de liberaal-democraten"], sco: ["Liberal Democratic Pairty", "LDP", "the Liberal Democrats"],
    chr: ["ᎤᏓᏅᏛ ᏴᏫ ᎤᎾᏙᏢᎯ", "LDP", "ᎤᏓᏅᏛ ᎠᏂᏯᏖᎾ"],
    jam: ["Libaral Demakratik Paati", "LDP", "di Libaral Demakrat dem"], gul: ["De Liberal Democrat Paaty", "LDP", "de Liberal Democrat dem"], aave: ["Liberal Democratic Party", "LDP", "the Liberal Democrats"],
  }),
  "jp-cdp": T({
    es: ["Partido Democrático Constitucional", "CDP"], de: ["Konstitutionell-Demokratische Partei", "CDP"], fr: ["Parti démocrate constitutionnel", "CDP"], it: ["Partito Democratico Costituzionale", "CDP"],
    ru: ["Конституцио́нно-демократи́ческая па́ртия", "CDP"], he: ["המפלגה הדמוקרטית החוקתית", "CDP"], la: ["Factio democratica constitutionalis", "CDP"], oe: ["Gesetedlic folcwealdend", "CDP"],
    ko: ["입헌민주당", "CDP"], ja: ["立憲民主党", "立憲"], tl: ["Partido Demokratiko Konstitusyonal", "CDP"], haw: ["ʻAoʻao Demokalaka Kumukānāwai", "CDP"], zh: ["立宪民主党", "CDP"],
    py: ["Lì xiàn mín zhǔ dǎng", "CDP"], pt: ["Partido Democrático Constitucional", "CDP"], nl: ["Constitutioneel-Democratische Partij", "CDP"], sco: ["Constitutional Democratic Pairty", "CDP"],
    chr: ["ᏗᎧᏃᎩᏍᏗ ᏴᏫ ᎤᎾᏙᏢᎯ", "CDP"],
    jam: ["Kanstityuushanal Demakratik Paati", "CDP"], gul: ["De Constitution Democrat Paaty", "CDP"], aave: ["Constitutional Democratic Party", "CDP"],
  }),
  "jp-ishin": T({
    es: ["Partido de la Innovación de Japón", "Ishin"], de: ["Japanische Innovationspartei", "Ishin"], fr: ["Parti de l’innovation du Japon", "Ishin"], it: ["Partito dell’Innovazione del Giappone", "Ishin"],
    ru: ["Па́ртия обновле́ния Япо́нии", "Ishin"], he: ["מפלגת ההתחדשות של יפן", "Ishin"], la: ["Factio innovationis Iaponiae", "Ishin"], oe: ["Nīwung Iapan", "Ishin"],
    ko: ["일본유신회", "Ishin"], ja: ["日本維新の会", "維新"], tl: ["Partido Inobasyon ng Hapon", "Ishin"], haw: ["ʻAoʻao Hoʻopuka o Iāpana", "Ishin"], zh: ["日本维新会", "Ishin"],
    py: ["Rì běn wéi xīn huì", "Ishin"], pt: ["Partido da Inovação do Japão", "Ishin"], nl: ["Japanse Vernieuwingspartij", "Ishin"], sco: ["Japan Innovation Pairty", "Ishin"],
    chr: ["ᏣᏆᏂ ᎢᏤᎠᏁᎸ ᎤᎾᏙᏢᎯ", "ᎢᏏᏂ"],
    jam: ["Japan Inavieshan Paati", "Ishin"], gul: ["De Japan Nyew Way Paaty", "Ishin"], aave: ["Japan Innovation Party", "Ishin"],
  }),
  "jp-dpfp": T({
    es: ["Partido Democrático del Pueblo", "DPFP"], de: ["Demokratische Partei für das Volk", "DPFP"], fr: ["Parti démocrate du peuple", "DPFP"], it: ["Partito Democratico per il Popolo", "DPFP"],
    ru: ["Демократи́ческая па́ртия наро́да", "DPFP"], he: ["המפלגה הדמוקרטית למען העם", "DPFP"], la: ["Factio democratica populi", "DPFP"], oe: ["Folces folcwealdend", "DPFP"],
    ko: ["국민민주당", "DPFP"], ja: ["国民民主党", "国民"], tl: ["Partido Demokratiko para sa Bayan", "DPFP"], haw: ["ʻAoʻao Demokalaka no ka Lāhui", "DPFP"], zh: ["国民民主党", "DPFP"],
    py: ["Guó mín mín zhǔ dǎng", "DPFP"], pt: ["Partido Democrático para o Povo", "DPFP"], nl: ["Democratische Partij voor het Volk", "DPFP"], sco: ["Democratic Pairty for the Fowk", "DPFP"],
    chr: ["ᏴᏫ ᎢᎬᏁ ᏴᏫ ᎤᎾᏙᏢᎯ", "DPFP"],
    jam: ["Demakratik Paati fi di Piipl", "DPFP"], gul: ["De Democrat Paaty fuh de People", "DPFP"], aave: ["Democratic Party for the People", "DPFP"],
  }),
  "jp-kom": T({
    es: ["Komeito", "Komeito"], de: ["Komeito", "Komeito"], fr: ["Kōmeitō", "Komeito"], it: ["Komeito", "Komeito"],
    ru: ["Комэ́йто", "Комэйто"], he: ["קומייטו", "קומייטו"], la: ["Komeito", "Komeito"], oe: ["Komeito", "Komeito"],
    ko: ["공명당", "공명"], ja: ["公明党", "公明"], tl: ["Komeito", "Komeito"], haw: ["Komeito", "Komeito"], zh: ["公明党", "公明"],
    py: ["Gōng míng dǎng", "Gōngmíng"], pt: ["Komeito", "Komeito"], nl: ["Komeito", "Komeito"], sco: ["Komeito", "Komeito"],
    chr: ["ᎣᏍᏓ ᎤᎬᏫᏳᎯ ᎤᎾᏙᏢᎯ", "ᎪᎺᎢᏙ"],
    jam: ["Komeito", "Komeito"], gul: ["Komeito", "Komeito"], aave: ["Komeito", "Komeito"],
  }),
  "jp-jcp": T({
    es: ["Partido Comunista de Japón", "JCP"], de: ["Kommunistische Partei Japans", "JCP"], fr: ["Parti communiste japonais", "JCP"], it: ["Partito Comunista Giapponese", "JCP"],
    ru: ["Коммунисти́ческая па́ртия Япо́нии", "JCP"], he: ["המפלגה הקומוניסטית של יפן", "JCP"], la: ["Factio communistica Iaponiae", "JCP"], oe: ["Gemǣnscipes geferrǣden Iapan", "JCP"],
    ko: ["일본공산당", "JCP"], ja: ["日本共産党", "共産"], tl: ["Partido Komunista ng Hapon", "JCP"], haw: ["ʻAoʻao Komunista o Iāpana", "JCP"], zh: ["日本共产党", "JCP"],
    py: ["Rì běn gòng chǎn dǎng", "JCP"], pt: ["Partido Comunista do Japão", "JCP"], nl: ["Japanse Communistische Partij", "JCP"], sco: ["Japanese Communist Pairty", "JCP"],
    chr: ["ᏣᏆᏂ ᏂᎦᏓ ᎢᏧᎳ ᎤᎾᏙᏢᎯ", "JCP"],
    jam: ["Japaniz Komiunis Paati", "JCP"], gul: ["De Japan Communist Paaty", "JCP"], aave: ["Japanese Communist Party", "JCP"],
  }),
  "jp-reiwa": T({
    es: ["Reiwa Shinsengumi", "Reiwa"], de: ["Reiwa Shinsengumi", "Reiwa"], fr: ["Reiwa Shinsengumi", "Reiwa"], it: ["Reiwa Shinsengumi", "Reiwa"],
    ru: ["Рэ́йва Синсэнгу́ми", "Рэйва"], he: ["רייווה שינסנגומי", "רייווה"], la: ["Reiwa Shinsengumi", "Reiwa"], oe: ["Reiwa Shinsengumi", "Reiwa"],
    ko: ["레이와 신센구미", "레이와"], ja: ["れいわ新選組", "れいわ"], tl: ["Reiwa Shinsengumi", "Reiwa"], haw: ["Reiwa Shinsengumi", "Reiwa"], zh: ["令和新选组", "令和"],
    py: ["Lìng hé xīn xuǎn zǔ", "Lìnghé"], pt: ["Reiwa Shinsengumi", "Reiwa"], nl: ["Reiwa Shinsengumi", "Reiwa"], sco: ["Reiwa Shinsengumi", "Reiwa"],
    chr: ["ᎣᏍᏓ ᎢᏧᎳ ᎢᏤ ᎤᎾᏙᏢᎯ", "ᎴᎢᏩ"],
    jam: ["Reiwa Shinsengumi", "Reiwa"], gul: ["Reiwa Shinsengumi", "Reiwa"], aave: ["Reiwa Shinsengumi", "Reiwa"],
  }),
  "jp-sansei": T({
    es: ["Sanseitō", "Sansei"], de: ["Sanseitō", "Sansei"], fr: ["Sanseitō", "Sansei"], it: ["Sanseitō", "Sansei"],
    ru: ["Сансэ́йто", "Сансэй"], he: ["סנסייטו", "סנסיי"], la: ["Sanseito", "Sansei"], oe: ["Sanseitō", "Sansei"],
    ko: ["참정당", "참정"], ja: ["参政党", "参政"], tl: ["Sanseitō", "Sansei"], haw: ["Sanseitō", "Sansei"], zh: ["参政党", "参政"],
    py: ["Cān zhèng dǎng", "Cānzhèng"], pt: ["Sanseitō", "Sanseitō"], nl: ["Sanseitō", "Sanseitō"], sco: ["Sanseitō", "Sanseitō"],
    chr: ["ᏓᎾᏓᏑᏰᏍᎬ ᎤᎾᏙᏢᎯ", "ᏌᏂᏎᎢᏙ"],
    jam: ["Sanseitō", "Sanseitō"], gul: ["Sanseitō", "Sanseitō"], aave: ["Sanseitō", "Sanseitō"],
  }),
  "ru-ur": T({
    es: ["Rusia Unida", "RU"], de: ["Einiges Russland", "ER"], fr: ["Russie unie", "RU"], it: ["Russia Unita", "RU"],
    ru: ["Еди́ная Росси́я", "ЕР"], he: ["רוסיה המאוחדת", "ER"], la: ["Russia unita", "UR"], oe: ["Ānlīc Rūsland", "UR"],
    ko: ["통합러시아", "UR"], ja: ["統一ロシア", "UR"], tl: ["Nagkakaisang Rusya", "UR"], haw: ["Lūkia Hui", "UR"], zh: ["统一俄罗斯", "UR"],
    py: ["Tǒng yī é luó sī", "UR"], pt: ["Rússia Unida", "UR"], nl: ["Verenigd Rusland", "UR"], sco: ["Unitit Russia", "UR"],
    chr: ["ᎢᏧᎳ ᎶᏏᏯ", "UR"],
    jam: ["Yuunaitid Rosha", "UR"], gul: ["De Unite Russia", "UR"], aave: ["United Russia", "UR"],
  }),
  "ru-kprf": T({
    es: ["Partido Comunista", "CPRF", "los comunistas"], de: ["Kommunistische Partei", "KPRF", "die Kommunisten"], fr: ["Parti communiste", "CPRF", "les communistes"], it: ["Partito Comunista", "CPRF", "i comunisti"],
    ru: ["Коммунисти́ческая па́ртия", "КПРФ", "коммуни́сты"], he: ["המפלגה הקומוניסטית", "CPRF", "הקומוניסטים"], la: ["Factio communistica", "CPRF", "Communistae"], oe: ["Gemǣnscipes geferrǣden", "CPRF", "þā gemǣnscipan"],
    ko: ["공산당", "CPRF", "공산당"], ja: ["共産党", "CPRF", "共産党"], tl: ["Partido Komunista", "CPRF", "ang mga komunista"], haw: ["ʻAoʻao Komunista", "CPRF", "nā komunista"], zh: ["共产党", "CPRF", "共产党"],
    py: ["Gòng chǎn dǎng", "CPRF", "Gòng chǎn dǎng"], pt: ["Partido Comunista", "CPRF", "os comunistas"], nl: ["Communistische Partij", "CPRF", "de communisten"], sco: ["Communist Pairty", "CPRF", "the Communists"],
    chr: ["ᏂᎦᏓ ᎢᏧᎳ ᎤᎾᏙᏢᎯ", "CPRF", "ᏂᎦᏓ ᎠᏂᎢᏧᎳ"],
    jam: ["Komiunis Paati", "CPRF", "di Komiunis dem"], gul: ["De Communist Paaty", "CPRF", "de Communist dem"], aave: ["Communist Party", "CPRF", "the Communists"],
  }),
  "ru-ldpr": T({
    es: ["Partido Liberal Democrático de Rusia", "LDPR"], de: ["Liberaldemokratische Partei Russlands", "LDPR"], fr: ["Parti libéral-démocrate de Russie", "LDPR"], it: ["Partito Liberal Democratico di Russia", "LDPR"],
    ru: ["Либера́льно-демократи́ческая па́ртия Росси́и", "ЛДПР"], he: ["המפלגה הליברל-דמוקרטית של רוסיה", "LDPR"], la: ["Factio liberalis democratica Russiae", "LDPR"], oe: ["Frēolic folcwealdend Rūslandes", "LDPR"],
    ko: ["러시아 자유민주당", "LDPR"], ja: ["ロシア自由民主党", "LDPR"], tl: ["Partido Liberal Demokrata ng Rusya", "LDPR"], haw: ["ʻAoʻao Demokalaka Līberala o Lūkia", "LDPR"], zh: ["俄罗斯自由民主党", "LDPR"],
    py: ["É luó sī zì yóu mín zhǔ dǎng", "LDPR"], pt: ["Partido Liberal-Democrático da Rússia", "LDPR"], nl: ["Liberaal-Democratische Partij van Rusland", "LDPR"], sco: ["Liberal Democratic Pairty o Russia", "LDPR"],
    chr: ["ᎤᏓᏅᏛ ᏴᏫ ᎶᏏᏯ ᎤᎾᏙᏢᎯ", "LDPR"],
    jam: ["Libaral Demakratik Paati a Rosha", "LDPR"], gul: ["De Liberal Democrat Paaty ob Russia", "LDPR"], aave: ["Liberal Democratic Party of Russia", "LDPR"],
  }),
  "ru-sr": T({
    es: ["Una Rusia Justa – Por la Verdad", "SRZP"], de: ["Gerechtes Russland – Für die Wahrheit", "SRZP"], fr: ["Une Russie juste – Pour la vérité", "SRZP"], it: ["Una Russia Giusta – Per la Verità", "SRZP"],
    ru: ["Справедли́вая Росси́я — За пра́вду", "СРЗП"], he: ["רוסיה צודקת – למען האמת", "SRZP"], la: ["Russia iusta pro veritate", "SRZP"], oe: ["Riht Rūsland for sōþe", "SRZP"],
    ko: ["공정 러시아 — 진실을 위하여", "SRZP"], ja: ["公正ロシア―真実のために", "SRZP"], tl: ["Isang Rusyang Makatarungan", "SRZP"], haw: ["Lūkia Kaulike no ka ʻOiaʻiʻo", "SRZP"], zh: ["公正俄罗斯—为了真理", "SRZP"],
    py: ["Gōng zhèng é luó sī — wèi le zhēn lǐ", "SRZP"], pt: ["Uma Rússia Justa – Pela Verdade", "SRZP"], nl: ["Een Rechtvaardig Rusland – Voor de Waarheid", "SRZP"], sco: ["A Juist Russia – For Truth", "SRZP"],
    chr: ["ᏚᏳᎪᏛ ᎶᏏᏯ", "SRZP"],
    jam: ["Wan Jost Rosha – Fi Chruut", "SRZP"], gul: ["A Right Russia – Fuh Trute", "SRZP"], aave: ["A Just Russia – For Truth", "SRZP"],
  }),
  "ru-np": T({
    es: ["Gente Nueva", "NP"], de: ["Neue Leute", "NL"], fr: ["Gens nouveaux", "NP"], it: ["Gente Nuova", "NP"],
    ru: ["Но́вые лю́ди", "НЛ"], he: ["אנשים חדשים", "NP"], la: ["Homines novi", "NP"], oe: ["Nīwe menn", "NP"],
    ko: ["새로운 사람들", "NP"], ja: ["新しい人々", "NP"], tl: ["Bagong Tao", "NP"], haw: ["Poʻe Hou", "NP"], zh: ["新人党", "NP"],
    py: ["Xīn rén dǎng", "NP"], pt: ["Gente Nova", "NP"], nl: ["Nieuwe Mensen", "NP"], sco: ["New Fowk", "NP"],
    chr: ["ᎢᏤ ᎠᏂᏴᏫ", "NP"],
    jam: ["Nyuu Piipl", "NP"], gul: ["De Nyew People", "NP"], aave: ["New People", "NP"],
  }),
  "ru-yab": T({
    es: ["Yabloko", "Yabloko"], de: ["Jabloko", "Jabloko"], fr: ["Iabloko", "Iabloko"], it: ["Yabloko", "Yabloko"],
    ru: ["Я́блоко", "Я́блоко"], he: ["יאבלוקו", "יאבלוקו"], la: ["Malum", "Malum"], oe: ["Æppel", "Æppel"],
    ko: ["야블로코", "야블로코"], ja: ["ヤブロコ", "ヤブロコ"], tl: ["Yabloko", "Yabloko"], haw: ["Yabloko", "Yabloko"], zh: ["亚博卢", "亚博卢"],
    py: ["Yà bó lú", "Yàbólú"], pt: ["Yabloko", "Yabloko"], nl: ["Jabloko", "Jabloko"], sco: ["Yabloko", "Yabloko"],
    chr: ["ᏒᎦᏔ", "ᏒᎦᏔ"],
    jam: ["Yabloko", "Yabloko"], gul: ["Yabloko", "Yabloko"], aave: ["Yabloko", "Yabloko"],
  }),
  "il-likud": T({
    es: ["Likud", "Likud"], de: ["Likud", "Likud"], fr: ["Likoud", "Likoud"], it: ["Likud", "Likud"],
    ru: ["Ли́куд", "Ликуд"], he: ["הליכוד", "ליכוד"], la: ["Likud", "Likud"], oe: ["Likud", "Likud"],
    ko: ["리쿠드", "리쿠드"], ja: ["リクード", "リクード"], tl: ["Likud", "Likud"], haw: ["Likud", "Likud"], zh: ["利库德集团", "利库德"],
    py: ["Lì kù dé jí tuán", "Lìkùdé"], pt: ["Likud", "Likud"], nl: ["Likoed", "Likoed"], sco: ["Likud", "Likud"],
    chr: ["ᎢᏧᎳ ᎤᎾᏙᏢᎯ", "ᎢᏧᎳ"],
    jam: ["Likud", "Likud"], gul: ["Likud", "Likud"], aave: ["Likud", "Likud"],
  }),
  "il-ya": T({
    es: ["Yesh Atid", "Yesh Atid"], de: ["Jesch Atid", "Jesch"], fr: ["Yesh Atid", "Yesh"], it: ["Yesh Atid", "Yesh"],
    ru: ["Еш Ати́д", "Еш Атид"], he: ["יש עתיד", "יש עתיד"], la: ["Est futurum", "Futurum"], oe: ["Is tōweard", "Tōweard"],
    ko: ["예슈 아티드", "예슈"], ja: ["イェシュ・アティッド", "未来"], tl: ["Yesh Atid", "Yesh"], haw: ["Yesh Atid", "Yesh"], zh: ["未来党", "未来"],
    py: ["Wèi lái dǎng", "Wèilái"], pt: ["Yesh Atid", "Yesh"], nl: ["Yesh Atid", "Yesh"], sco: ["Yesh Atid", "YAtid"],
    chr: ["ᏭᏕᎵ ᎢᎪᎯᏓ ᎠᎴᎢ", "ᏭᏕᎵ"],
    jam: ["Yesh Atid", "Yesh"], gul: ["Yesh Atid", "YeshAtid"], aave: ["Yesh Atid", "YeshAtid"],
  }),
  "il-nu": T({
    es: ["Unidad Nacional", "UN"], de: ["Nationale Einheit", "NE"], fr: ["Unité nationale", "UN"], it: ["Unità Nazionale", "UN"],
    ru: ["Национа́льное еди́нство", "НЕ"], he: ["המחנה הממלכתי", "המחנה"], la: ["Unitas nationalis", "NU"], oe: ["Þēodlic ānnēs", "NU"],
    ko: ["국가 통합", "통합"], ja: ["国民統一", "NU"], tl: ["Pambansang Pagkakaisa", "NU"], haw: ["Hui Lāhui", "NU"], zh: ["国家团结", "团结"],
    py: ["Guó jiā tuán jié", "Tuánjié"], pt: ["Unidade Nacional", "NU"], nl: ["Nationale Eenheid", "NU"], sco: ["Naitional Unity", "NU"],
    chr: ["ᎠᏰᎵ ᎢᏧᎳ", "NU"],
    jam: ["Nashinal Yuuniti", "NU"], gul: ["De Nation Unity", "NU"], aave: ["National Unity", "NU"],
  }),
  "il-shas": T({
    es: ["Shas", "Shas"], de: ["Schas", "Schas"], fr: ["Shas", "Shas"], it: ["Shas", "Shas"],
    ru: ["ШАС", "ШАС"], he: ["ש״ס", "ש״ס"], la: ["Shas", "Shas"], oe: ["Shas", "Shas"],
    ko: ["샤스", "샤스"], ja: ["シャス", "シャス"], tl: ["Shas", "Shas"], haw: ["Shas", "Shas"], zh: ["沙斯党", "沙斯"],
    py: ["Shā sī dǎng", "Shāsī"], pt: ["Shas", "Shas"], nl: ["Shas", "Shas"], sco: ["Shas", "Shas"],
    chr: ["ᎦᎸᏉᏗ ᎤᎾᏙᏢᎯ", "Shas"],
    jam: ["Shas", "Shas"], gul: ["Shas", "Shas"], aave: ["Shas", "Shas"],
  }),
  "il-utj": T({
    es: ["Judaísmo Unido de la Torá", "UTJ"], de: ["Vereinigtes Thora-Judentum", "UTJ"], fr: ["Judaïsme unifié de la Torah", "UTJ"], it: ["Ebraismo Unito della Torah", "UTJ"],
    ru: ["Объединённый иудаи́зм То́ры", "ЕАТ"], he: ["יהדות התורה", "יהדות התורה"], la: ["Iudaismus Torah unitus", "UTJ"], oe: ["Geānlǣht Toran Iūdēadōm", "UTJ"],
    ko: ["토라 유대교 연합", "UTJ"], ja: ["トーラー・ユダヤ教連合", "UTJ"], tl: ["Nagkakaisang Hudaismo ng Torah", "UTJ"], haw: ["Iudaio Tora Hui", "UTJ"], zh: ["联合托拉犹太教", "UTJ"],
    py: ["Lián hé tuō lā yóu tài jiào", "UTJ"], pt: ["Judaísmo Unido da Torá", "UTJ"], nl: ["Verenigd Thora-jodendom", "UTJ"], sco: ["Unitit Torah Judaism", "UTJ"],
    chr: ["ᎢᏧᎳ ᏙᎳ ᎦᎸᏉᏗ", "UTJ"],
    jam: ["Yuunaitid Tuora Juudaizm", "UTJ"], gul: ["De Unite Torah Judaism", "UTJ"], aave: ["United Torah Judaism", "UTJ"],
  }),
  "il-rz": T({
    es: ["Sionismo Religioso / Otzma Yehudit", "RZ"], de: ["Religiöser Zionismus / Otzma Jehudit", "RZ"], fr: ["Sionisme religieux / Otzma Yehudit", "RZ"], it: ["Sionismo Religioso / Otzma Yehudit", "RZ"],
    ru: ["Религио́зный сиони́зм / Оцма́ Йехуди́т", "РС"], he: ["הציונות הדתית / עוצמה יהודית", "הציונות הדתית"], la: ["Sionismus religiosus", "RZ"], oe: ["Hālig Siondōm", "RZ"],
    ko: ["종교 시온주의 / 오츠마 예후딧", "RZ"], ja: ["宗教シオニズム／オツマ・イェフディット", "RZ"], tl: ["Relihiyosong Sionismo", "RZ"], haw: ["Kiona Hoʻomana", "RZ"], zh: ["宗教锡安主义/犹太力量", "RZ"],
    py: ["Zōng jiào xī ān zhǔ yì / yóu tài lì liàng", "RZ"], pt: ["Sionismo Religioso / Otzma Yehudit", "RZ"], nl: ["Religieus Zionisme / Otzma Yehudit", "RZ"], sco: ["Religious Zionism / Otzma Yehudit", "RZ"],
    chr: ["ᎦᎸᏉᏗ ᏌᏱᎣᏂ ᎠᎴ ᎤᎵᏏᎩ", "RZ"],
    jam: ["Rilijos Zayanizm / Otzma Yehudit", "RZ"], gul: ["De Faith Zionism / Otzma Yehudit", "RZ"], aave: ["Religious Zionism / Otzma Yehudit", "RZ"],
  }),
  "il-yb": T({
    es: ["Yisrael Beiteinu", "YB"], de: ["Jisrael Beitenu", "YB"], fr: ["Israel Beiteinou", "YB"], it: ["Yisrael Beiteinu", "YB"],
    ru: ["Наш дом Изра́иль", "НДИ"], he: ["ישראל ביתנו", "ישראל ביתנו"], la: ["Israel domus nostra", "YB"], oe: ["Israhēl ūre hūs", "YB"],
    ko: ["이스라엘 베이테이누", "YB"], ja: ["イスラエル我が家", "YB"], tl: ["Yisrael Beiteinu", "YB"], haw: ["Yisrael Beiteinu", "YB"], zh: ["以色列之家", "以家"],
    py: ["Yǐ sè liè zhī jiā", "Yǐjiā"], pt: ["Israel Nosso Lar", "YB"], nl: ["Yisrael Beiteinu", "YB"], sco: ["Yisrael Beiteinu", "YB"],
    chr: ["ᎢᏍᎳᎡᎵ ᎣᏪᏅᏒ", "YB"],
    jam: ["Yisrael Beiteinu", "YB"], gul: ["Yisrael Beiteinu", "YB"], aave: ["Yisrael Beiteinu", "YB"],
  }),
  "il-dem": T({
    es: ["Los Demócratas", "Dems", "los demócratas"], de: ["Die Demokraten", "Dems", "die Demokraten"], fr: ["Les Démocrates", "Dém", "les démocrates"], it: ["I Democratici", "Dem", "i democratici"],
    ru: ["Демокра́ты", "Дем", "демокра́ты"], he: ["הדמוקרטים", "הדמוקרטים", "הדמוקרטים"], la: ["Democratici", "Dem", "Democratici"], oe: ["þā Folcwealdendan", "Weald", "þā folcwealdendan"],
    ko: ["민주당", "민주", "민주당"], ja: ["民主党", "民主", "民主党"], tl: ["Ang mga Demokrata", "Dems", "ang mga demokrata"], haw: ["Nā Demokalaka", "Demo", "nā demokalaka"], zh: ["民主党人", "民主", "民主党人"],
    py: ["Mín zhǔ dǎng rén", "Mínzhǔ", "Mín zhǔ dǎng rén"], pt: ["Os Democratas", "Dems"], nl: ["De Democraten", "Dems"], sco: ["The Democrats", "Dems"],
    chr: ["ᏴᏫ ᎠᏂᏯᏖᎾ", "Dems"],
    jam: ["Di Demakrat dem", "Dems"], gul: ["De Democrat dem", "Dems"], aave: ["The Democrats", "Dems"],
  }),
  "il-raam": T({
    es: ["Lista Árabe Unida (Ra'am)", "Ra'am"], de: ["Vereinte Arabische Liste (Ra'am)", "Ra'am"], fr: ["Liste arabe unie (Ra'am)", "Ra'am"], it: ["Lista Araba Unita (Ra'am)", "Ra'am"],
    ru: ["Объединённый а́рабский спи́сок", "Раам"], he: ["רע״ם", "רע״ם"], la: ["Catalogus Arabicus unitus", "Raam"], oe: ["Geānlǣht Arabisc getalu", "Raam"],
    ko: ["통합 아랍 명부", "라암"], ja: ["統一アラブ名簿", "ラアム"], tl: ["Pinag-isang Listahang Arabo", "Raam"], haw: ["Papa ʻAlapia Hui", "Raam"], zh: ["联合阿拉伯名单", "拉阿姆"],
    py: ["Lián hé ā lā bó míng dān", "Lāāmǔ"], pt: ["Lista Árabe Unida (Ra'am)", "Ra'am"], nl: ["Verenigde Arabische Lijst (Ra'am)", "Ra'am"], sco: ["Unitit Arab List (Ra'am)", "Ra'am"],
    chr: ["ᎢᏧᎳ ᎠᎳᏆ ᎪᏪᎵ", "Ra'am"],
    jam: ["Yuunaitid Arab Lis (Ra'am)", "Ra'am"], gul: ["De Unite Arab List (Ra'am)", "Ra'am"], aave: ["United Arab List (Ra'am)", "Ra'am"],
  }),
  "il-hadash": T({
    es: ["Hadash–Ta'al", "Hadash"], de: ["Chadasch–Ta'al", "Chadasch"], fr: ["Hadash–Ta'al", "Hadash"], it: ["Hadash–Ta'al", "Hadash"],
    ru: ["Хада́ш–Таа́ль", "Хадаш"], he: ["חד״ש–תע״ל", "חד״ש"], la: ["Hadash–Taal", "Hadash"], oe: ["Hadash–Taal", "Hadash"],
    ko: ["하다시–타알", "하다시"], ja: ["ハダシュ＝タアル", "ハダシュ"], tl: ["Hadash–Ta'al", "Hadash"], haw: ["Hadash–Ta'al", "Hadash"], zh: ["哈达什–塔阿尔", "哈达什"],
    py: ["Hǎ dá shén – tǎ ā ěr", "Hǎdáshén"], pt: ["Hadash–Ta'al", "Hadash"], nl: ["Hadash–Ta'al", "Hadash"], sco: ["Hadash–Ta'al", "Hadash"],
    chr: ["ᎢᏤ ᎠᎴ ᏔᎠᎵ", "ᎢᏤ"],
    jam: ["Hadash–Ta'al", "Hadash"], gul: ["Hadash–Ta'al", "Hadash"], aave: ["Hadash–Ta'al", "Hadash"],
  }),
  "wm-spd": T({
    es: ["Partido Socialdemócrata", "SPD", "los socialdemócratas"], de: ["Sozialdemokratische Partei Deutschlands", "SPD", "die Sozialdemokraten"], fr: ["Parti social-démocrate", "SPD", "les sociaux-démocrates"], it: ["Partito Socialdemocratico", "SPD", "i socialdemocratici"],
    ru: ["Социал-демократи́ческая па́ртия", "SPD", "социал-демокра́ты"], he: ["המפלגה הסוציאל-דמוקרטית", "SPD", "הסוציאל-דמוקרטים"], la: ["Factio socialis democratica", "SPD", "Socialdemocratae"], oe: ["Folclic wealdendgeferrǣden", "SPD", "þā wealdendan"],
    ko: ["사회민주당", "SPD", "사민당"], ja: ["社会民主党", "SPD", "社民党"], tl: ["Partido Sosyal-Demokrata", "SPD", "ang mga sosyal-demokrata"], haw: ["ʻAoʻao Demokalaka Kaiāulu", "SPD", "nā demokalaka kaiāulu"], zh: ["社会民主党", "SPD", "社民党"],
    py: ["Shè huì mín zhǔ dǎng", "SPD", "Shè mín dǎng"], pt: ["Partido Social-Democrata", "SPD", "os social-democratas"], nl: ["Sociaaldemocratische Partij", "SPD", "de sociaaldemocraten"], sco: ["Social Democratic Pairty", "SPD", "the Social Democrats"],
    chr: ["ᎢᏧᎳ ᏴᏫ ᎤᎾᏙᏢᎯ", "SPD", "ᎢᏧᎳ ᎠᏂᏴᏫ"],
    jam: ["Suoshal Demakratik Paati", "SPD", "di Suoshal Demakrat dem"], gul: ["De Social Democrat Paaty", "SPD", "de Social Democrat dem"], aave: ["Social Democratic Party", "SPD", "the Social Democrats"],
  }),
  "wm-nsdap": T({
    es: ["Partido Nacionalsocialista Obrero Alemán", "NSDAP"], de: ["Nationalsozialistische Deutsche Arbeiterpartei", "NSDAP"], fr: ["Parti national-socialiste des travailleurs allemands", "NSDAP"], it: ["Partito Nazionalsocialista Tedesco dei Lavoratori", "NSDAP"],
    ru: ["Национал-социалисти́ческая неме́цкая рабо́чая па́ртия", "NSDAP"], he: ["מפלגת הפועלים הגרמנית הנאציונל-סוציאליסטית", "NSDAP"], la: ["Factio nationalis socialistica operariorum Germanorum", "NSDAP"], oe: ["Þēodisc weorcena þēodgeferrǣden", "NSDAP"],
    ko: ["국가사회주의 독일 노동자당", "NSDAP"], ja: ["国家社会主義ドイツ労働者党", "NSDAP"], tl: ["Partido Manggagawa Nasyonal-Sosyalista ng Alemanya", "NSDAP"], haw: ["ʻAoʻao Hana Lahui o Kelemānia", "NSDAP"], zh: ["民族社会主义德意志工人党", "NSDAP"],
    py: ["Mín zú shè huì zhǔ yì dé yì zhì gōng rén dǎng", "NSDAP"], pt: ["Partido Nacional-Socialista dos Trabalhadores Alemães", "NSDAP"], nl: ["Nationaalsocialistische Duitse Arbeiderspartij", "NSDAP"], sco: ["Naitional Socialist German Wirkers' Pairty", "NSDAP"],
    chr: ["ᎠᏰᎵ ᎢᏧᎳ ᏣᎹᏂ ᎠᏂᎵᏍᏕᎵᏍᎩ ᎤᎾᏙᏢᎯ", "NSDAP"],
    jam: ["Nashinal Suoshalis Joerman Woka Paati", "NSDAP"], gul: ["De Nation Socialist German Woka Paaty", "NSDAP"], aave: ["National Socialist German Workers' Party", "NSDAP"],
  }),
  "wm-kpd": T({
    es: ["Partido Comunista", "KPD", "los comunistas"], de: ["Kommunistische Partei Deutschlands", "KPD", "die Kommunisten"], fr: ["Parti communiste", "KPD", "les communistes"], it: ["Partito Comunista", "KPD", "i comunisti"],
    ru: ["Коммунисти́ческая па́ртия", "KPD", "коммуни́сты"], he: ["המפלגה הקומוניסטית", "KPD", "הקומוניסטים"], la: ["Factio communistica", "KPD", "Communistae"], oe: ["Gemǣnscipes geferrǣden", "KPD", "þā gemǣnscipan"],
    ko: ["공산당", "KPD", "공산당"], ja: ["共産党", "KPD", "共産党"], tl: ["Partido Komunista", "KPD", "ang mga komunista"], haw: ["ʻAoʻao Komunista", "KPD", "nā komunista"], zh: ["共产党", "KPD", "共产党"],
    py: ["Gòng chǎn dǎng", "KPD", "Gòng chǎn dǎng"], pt: ["Partido Comunista", "KPD", "os comunistas"], nl: ["Communistische Partij", "KPD", "de communisten"], sco: ["Communist Pairty", "KPD", "the Communists"],
    chr: ["ᏂᎦᏓ ᎢᏧᎳ ᎤᎾᏙᏢᎯ", "KPD", "ᏂᎦᏓ ᎠᏂᎢᏧᎳ"],
    jam: ["Komiunis Paati", "KPD", "di Komiunis dem"], gul: ["De Communist Paaty", "KPD", "de Communist dem"], aave: ["Communist Party", "KPD", "the Communists"],
  }),
  "wm-z": T({
    es: ["Partido del Centro", "Centro"], de: ["Deutsche Zentrumspartei", "Zentrum"], fr: ["Parti du centre", "Centre"], it: ["Partito del Centro", "Centro"],
    ru: ["Па́ртия це́нтра", "Центр"], he: ["מפלגת המרכז", "מרכז"], la: ["Factio media", "Medium"], oe: ["Middelgeferrǣden", "Middel"],
    ko: ["중앙당", "중앙"], ja: ["中央党", "中央"], tl: ["Partido ng Sentro", "Sentro"], haw: ["ʻAoʻao Waena", "Waena"], zh: ["中央党", "中央"],
    py: ["Zhōng yāng dǎng", "Zentrum"], pt: ["Partido do Centro", "Centro"], nl: ["Centrumpartij", "Centrum"], sco: ["Centre Pairty", "Zentrum"],
    chr: ["ᎠᏰᏟ ᎤᎾᏙᏢᎯ", "ᎠᏰᏟ"],
    jam: ["Senta Paati", "Senta"], gul: ["De Middle Paaty", "Zentrum"], aave: ["Center Party", "Zentrum"],
  }),
  "wm-dnvp": T({
    es: ["Partido Nacional Popular Alemán", "DNVP", "los nacionalistas alemanes"], de: ["Deutschnationale Volkspartei", "DNVP", "die Deutschnationalen"], fr: ["Parti national populaire allemand", "DNVP", "les nationaux allemands"], it: ["Partito Popolare Nazionale Tedesco", "DNVP", "i nazionali tedeschi"],
    ru: ["Неме́цкая национа́льная наро́дная па́ртия", "DNVP", "неме́цкие национа́лы"], he: ["מפלגת העם הלאומית הגרמנית", "DNVP", "הלאומנים הגרמנים"], la: ["Factio popularis nationalis Germanica", "DNVP", "Nationales Germanici"], oe: ["Þēodisc þēodlic folcgeferrǣden", "DNVP", "þā þēodlican"],
    ko: ["독일 국가인민당", "DNVP", "국가인민당"], ja: ["ドイツ国家人民党", "DNVP", "国家人民党"], tl: ["Partido Pambayan Pambansa ng Alemanya", "DNVP", "ang mga nasyonal na Aleman"], haw: ["ʻAoʻao Lāhui o Kelemānia", "DNVP", "nā lāhui Kelemānia"], zh: ["德意志国家人民党", "DNVP", "国家人民党"],
    py: ["Dé yì zhì guó jiā rén mín dǎng", "DNVP", "Guó jiā rén mín dǎng"], pt: ["Partido Nacional do Povo Alemão", "DNVP", "os nacionais alemães"], nl: ["Duits-Nationale Volkspartij", "DNVP", "de Duits-nationalen"], sco: ["German Naitional Fowk's Pairty", "DNVP", "the German Nationals"],
    chr: ["ᏣᎹᏂ ᎠᏰᎵ ᏴᏫ ᎤᎾᏙᏢᎯ", "DNVP", "ᏣᎹᏂ ᎠᏰᎵ ᎠᏂᏴᏫ"],
    jam: ["Joerman Nashinal Piipl Paati", "DNVP", "di Joerman Nashinal dem"], gul: ["De German Nation People Paaty", "DNVP", "de German Nation dem"], aave: ["German National People's Party", "DNVP", "the German Nationals"],
  }),
  "wm-dvp": T({
    es: ["Partido Popular Alemán", "DVP"], de: ["Deutsche Volkspartei", "DVP"], fr: ["Parti populaire allemand", "DVP"], it: ["Partito Popolare Tedesco", "DVP"],
    ru: ["Неме́цкая наро́дная па́ртия", "DVP"], he: ["מפלגת העם הגרמנית", "DVP"], la: ["Factio popularis Germanica", "DVP"], oe: ["Þēodisc folcgeferrǣden", "DVP"],
    ko: ["독일 인민당", "DVP"], ja: ["ドイツ人民党", "DVP"], tl: ["Partido Pambayan ng Alemanya", "DVP"], haw: ["ʻAoʻao Lāhui Kelemānia", "DVP"], zh: ["德意志人民党", "DVP"],
    py: ["Dé yì zhì rén mín dǎng", "DVP"], pt: ["Partido Popular Alemão", "DVP"], nl: ["Duitse Volkspartij", "DVP"], sco: ["German Fowk's Pairty", "DVP"],
    chr: ["ᏣᎹᏂ ᏴᏫ ᎤᎾᏙᏢᎯ", "DVP"],
    jam: ["Joerman Piipl Paati", "DVP"], gul: ["De German People Paaty", "DVP"], aave: ["German People's Party", "DVP"],
  }),
  "wm-ddp": T({
    es: ["Partido Democrático Alemán", "DDP"], de: ["Deutsche Demokratische Partei", "DDP"], fr: ["Parti démocrate allemand", "DDP"], it: ["Partito Democratico Tedesco", "DDP"],
    ru: ["Неме́цкая демократи́ческая па́ртия", "DDP"], he: ["המפלגה הדמוקרטית הגרמנית", "DDP"], la: ["Factio democratica Germanica", "DDP"], oe: ["Þēodisc folcwealdend", "DDP"],
    ko: ["독일 민주당", "DDP"], ja: ["ドイツ民主党", "DDP"], tl: ["Partido Demokratiko ng Alemanya", "DDP"], haw: ["ʻAoʻao Demokalaka o Kelemānia", "DDP"], zh: ["德意志民主党", "DDP"],
    py: ["Dé yì zhì mín zhǔ dǎng", "DDP"], pt: ["Partido Democrático Alemão", "DDP"], nl: ["Duitse Democratische Partij", "DDP"], sco: ["German Democratic Pairty", "DDP"],
    chr: ["ᏣᎹᏂ ᏴᏫ ᎠᏯᏖᎾ ᎤᎾᏙᏢᎯ", "DDP"],
    jam: ["Joerman Demakratik Paati", "DDP"], gul: ["De German Democrat Paaty", "DDP"], aave: ["German Democratic Party", "DDP"],
  }),
  "wm-bvp": T({
    es: ["Partido Popular Bávaro", "BVP"], de: ["Bayerische Volkspartei", "BVP"], fr: ["Parti populaire bavarois", "BVP"], it: ["Partito Popolare Bavarese", "BVP"],
    ru: ["Бава́рская наро́дная па́ртия", "BVP"], he: ["מפלגת העם הבווארית", "BVP"], la: ["Factio popularis Bavarica", "BVP"], oe: ["Beierisc folcgeferrǣden", "BVP"],
    ko: ["바이에른 인민당", "BVP"], ja: ["バイエルン人民党", "BVP"], tl: ["Partido Pambayan ng Bavaria", "BVP"], haw: ["ʻAoʻao Lāhui o Bavaria", "BVP"], zh: ["巴伐利亚人民党", "BVP"],
    py: ["Bā fá lì yà rén mín dǎng", "BVP"], pt: ["Partido Popular da Baviera", "BVP"], nl: ["Beierse Volkspartij", "BVP"], sco: ["Bavarian Fowk's Pairty", "BVP"],
    chr: ["ᏆᏩᎵᎠ ᏴᏫ ᎤᎾᏙᏢᎯ", "BVP"],
    jam: ["Bavarian Piipl Paati", "BVP"], gul: ["De Bavaria People Paaty", "BVP"], aave: ["Bavarian People's Party", "BVP"],
  }),
  "es-pp": T({
    es: ["Partido Popular", "PP", "el Partido Popular"], de: ["Volkspartei", "PP", "die Volkspartei"], fr: ["Parti populaire", "PP", "le Parti populaire"], it: ["Partito Popolare", "PP", "il Partito Popolare"],
    ru: ["Наро́дная па́ртия", "PP", "Наро́дная па́ртия"], he: ["המפלגה העממית", "PP", "המפלגה העממית"], la: ["Factio popularis", "PP", "Factio popularis"], oe: ["Folcgeferrǣden", "PP", "sēo folcgeferrǣden"],
    ko: ["국민당", "PP", "국민당"], ja: ["国民党", "PP", "国民党"], tl: ["Partido Popular", "PP", "ang Partido Popular"], haw: ["ʻAoʻao Lāhui", "PP", "ka ʻaoʻao lāhui"], zh: ["人民党", "PP", "人民党"],
    py: ["Rén mín dǎng", "PP", "Rén mín dǎng"], pt: ["Partido Popular", "PP", "o Partido Popular"], nl: ["Volkspartij", "PP", "de Volkspartij"], sco: ["Fowk's Pairty", "PP", "the Fowk's Pairty"],
    chr: ["ᏴᏫ ᎤᎾᏙᏢᎯ", "PP", "Ꮎ ᏴᏫ ᎤᎾᏙᏢᎯ"],
    jam: ["Piipl Paati", "PP", "di Piipl Paati"], gul: ["De People Paaty", "PP", "de People Paaty"], aave: ["People's Party", "PP", "the People's Party"],
  }),
  "es-psoe": T({
    es: ["Partido Socialista Obrero Español", "PSOE", "los socialistas"], de: ["Spanische Sozialistische Arbeiterpartei", "PSOE", "die Sozialisten"], fr: ["Parti socialiste ouvrier espagnol", "PSOE", "les socialistes"], it: ["Partito Socialista Operaio Spagnolo", "PSOE", "i socialisti"],
    ru: ["Испа́нская социалисти́ческая рабо́чая па́ртия", "PSOE", "социали́сты"], he: ["מפלגת הפועלים הסוציאליסטית הספרדית", "PSOE", "הסוציאליסטים"], la: ["Factio socialistica operaria Hispanica", "PSOE", "Socialistae"], oe: ["Ispanisc weorcena folclic geferrǣden", "PSOE", "þā folclican"],
    ko: ["스페인 사회노동당", "PSOE", "사회당"], ja: ["スペイン社会労働党", "PSOE", "社会党"], tl: ["Partido Sosyalista Manggagawa ng Espanya", "PSOE", "ang mga sosyalista"], haw: ["ʻAoʻao Hana Kaiāulu o Kepania", "PSOE", "nā kaiāulu"], zh: ["西班牙工人社会党", "PSOE", "社会党"],
    py: ["Xī bān yá gōng rén shè huì dǎng", "PSOE", "Shè huì dǎng"], pt: ["Partido Socialista Operário Espanhol", "PSOE", "os socialistas"], nl: ["Spaanse Socialistische Arbeiderspartij", "PSOE", "de socialisten"], sco: ["Spanish Socialist Wirkers' Pairty", "PSOE", "the Socialists"],
    chr: ["ᏍᏆᏂ ᎢᏧᎳ ᎠᏂᎵᏍᏕᎵᏍᎩ ᎤᎾᏙᏢᎯ", "PSOE", "ᎠᏂᎢᏧᎳ"],
    jam: ["Spienish Suoshalis Woka Paati", "PSOE", "di Suoshalis dem"], gul: ["De Spanish Socialist Woka Paaty", "PSOE", "de Socialist dem"], aave: ["Spanish Socialist Workers' Party", "PSOE", "the Socialists"],
  }),
  "es-vox": T({
    es: ["Vox", "Vox"], de: ["Vox", "Vox"], fr: ["Vox", "Vox"], it: ["Vox", "Vox"],
    ru: ["Vox", "Vox"], he: ["ווקס", "Vox"], la: ["Vox", "Vox"], oe: ["Vox", "Vox"],
    ko: ["복스", "Vox"], ja: ["Vox", "Vox"], tl: ["Vox", "Vox"], haw: ["Vox", "Vox"], zh: ["呼声党", "Vox"],
    py: ["Hū shēng dǎng", "Vox"], pt: ["Vox", "Vox"], nl: ["Vox", "Vox"], sco: ["Vox", "Vox"],
    chr: ["ᎧᏁᎬ", "ᎧᏁᎬ"],
    jam: ["Vox", "Vox"], gul: ["Vox", "Vox"], aave: ["Vox", "Vox"],
  }),
  "es-salf": T({
    es: ["Se Acabó La Fiesta", "SALF"], de: ["Die Party ist vorbei", "SALF"], fr: ["S'Acheva La Fête", "SALF"], it: ["Si Accapò La Festa", "SALF"],
    ru: ["Вечери́нка око́нчена", "SALF"], he: ["המסיבה נגמרה", "SALF"], la: ["Festum finitum est", "SALF"], oe: ["Sēo feorm is geendod", "SALF"],
    ko: ["파티는 끝났다", "SALF"], ja: ["パーティーは終わった", "SALF"], tl: ["Tapos na ang Pista", "SALF"], haw: ["Pau ka pāʻina", "SALF"], zh: ["派对结束了", "SALF"],
    py: ["Pài duì jié shù le", "SALF"], pt: ["A Festa Acabou", "SALF"], nl: ["Het feest is voorbij", "SALF"], sco: ["The pairty's owre", "SALF"],
    chr: ["Ꮎ ᎠᎵᏍᏓᏴᏗ ᎤᎷᎯᏍᏔᏅ", "SALF"],
    jam: ["Di paati dun", "SALF"], gul: ["De paaty done", "SALF"], aave: ["The party over", "SALF"],
  }),
  "es-fa": T({
    es: ["Frente Amplio", "FA", "el Frente Amplio"], de: ["Breite Front", "FA", "die Breite Front"], fr: ["Front ample", "FA", "le Front ample"], it: ["Fronte Ampio", "FA", "il Fronte Ampio"],
    ru: ["Широ́кий фронт", "FA", "Широ́кий фронт"], he: ["החזית הרחבה", "FA", "החזית הרחבה"], la: ["Frons lata", "FA", "Frons lata"], oe: ["Wīd front", "FA", "se wīda front"],
    ko: ["광역전선", "FA", "광역전선"], ja: ["広範戦線", "FA", "広範戦線"], tl: ["Malawak na Hanay", "FA", "ang Malawak na Hanay"], haw: ["Kahua Ākea", "FA", "ke kahua ākea"], zh: ["广泛阵线", "FA", "广泛阵线"],
    py: ["Guǎng fàn zhèn xiàn", "FA", "Guǎng fàn zhèn xiàn"], pt: ["Frente Ampla", "FA", "a Frente Ampla"], nl: ["Breed Front", "FA", "het Brede Front"], sco: ["Braid Front", "FA", "the Braid Front"],
    chr: ["ᎤᏔᎾ ᎢᎬᏱ", "FA", "Ꮎ ᎤᏔᎾ ᎢᎬᏱ"],
    jam: ["Braad Front", "FA", "di Braad Front"], gul: ["De Broad Front", "FA", "de Broad Front"], aave: ["Broad Front", "FA", "the Broad Front"],
  }),
  "es-erc": T({
    es: ["Esquerra Republicana de Catalunya", "ERC"], de: ["Republikanische Linke Kataloniens", "ERC"], fr: ["Gauche républicaine de Catalogne", "ERC"], it: ["Sinistra Repubblicana di Catalogna", "ERC"],
    ru: ["Ле́вая республика́нская па́ртия Катало́нии", "ERC"], he: ["השמאל הרפובליקני של קטלוניה", "ERC"], la: ["Sinistra reipublicana Catalauniae", "ERC"], oe: ["Winstre cynewīse Catalunies", "ERC"],
    ko: ["카탈루냐 공화좌파", "ERC"], ja: ["カタルーニャ共和主義左翼", "ERC"], tl: ["Kaliwang Republikano ng Catalonia", "ERC"], haw: ["Hema Lepubalika o Katalonia", "ERC"], zh: ["加泰罗尼亚共和左翼", "ERC"],
    py: ["Jiā tài luó ní yà gòng hé zuǒ yì", "ERC"], pt: ["Esquerda Republicana da Catalunha", "ERC"], nl: ["Republikeins Links van Catalonië", "ERC"], sco: ["Republican Left o Catalonia", "ERC"],
    chr: ["ᎧᏔᎶᏂᏯ ᎠᎦᏍᎦᏂ ᏴᏫ ᎠᏰᎵ", "ERC"],
    jam: ["Ripoblikyan Lef a Kataluonya", "ERC"], gul: ["De Republic Lef ob Catalonia", "ERC"], aave: ["Republican Left of Catalonia", "ERC"],
  }),
  "es-bildu": T({
    es: ["EH Bildu", "Bildu"], de: ["EH Bildu", "Bildu"], fr: ["EH Bildu", "Bildu"], it: ["EH Bildu", "Bildu"],
    ru: ["EH Bildu", "Bildu"], he: ["אה בילדו", "בילדו"], la: ["EH Bildu", "Bildu"], oe: ["EH Bildu", "Bildu"],
    ko: ["EH 빌두", "빌두"], ja: ["EHビルドゥ", "ビルドゥ"], tl: ["EH Bildu", "Bildu"], haw: ["EH Bildu", "Bildu"], zh: ["EH比尔杜", "比尔杜"],
    py: ["EH bǐ ěr dù", "Bǐěrdù"], pt: ["EH Bildu", "Bildu"], nl: ["EH Bildu", "Bildu"], sco: ["EH Bildu", "Bildu"],
    chr: ["ᏆᏍᎨ ᎦᏙᎯ ᎢᏧᎳ", "ᎢᏧᎳ"],
    jam: ["EH Bildu", "Bildu"], gul: ["EH Bildu", "Bildu"], aave: ["EH Bildu", "Bildu"],
  }),
  "es-junts": T({
    es: ["Junts per Catalunya", "Junts"], de: ["Zusammen für Katalonien", "Junts"], fr: ["Ensemble pour la Catalogne", "Junts"], it: ["Insieme per la Catalogna", "Junts"],
    ru: ["Вме́сте за Катало́нию", "Junts"], he: ["יחד לקטלוניה", "Junts"], la: ["Una pro Catalaunia", "Junts"], oe: ["Ætgædere for Catalunie", "Junts"],
    ko: ["카탈루냐를 위하여", "Junts"], ja: ["カタルーニャのために", "Junts"], tl: ["Sama-sama para sa Catalonia", "Junts"], haw: ["Pū no Katalonia", "Junts"], zh: ["一起为加泰罗尼亚", "Junts"],
    py: ["Yì qǐ wèi jiā tài luó ní yà", "Junts"], pt: ["Juntos pela Catalunha", "Junts"], nl: ["Samen voor Catalonië", "Junts"], sco: ["Thegither for Catalonia", "Junts"],
    chr: ["ᎢᏧᎳ ᎧᏔᎶᏂᏯ", "ᎢᏧᎳ"],
    jam: ["Tugeda fi Kataluonya", "Junts"], gul: ["Togeda fuh Catalonia", "Junts"], aave: ["Together for Catalonia", "Junts"],
  }),
  "es-pnv": T({
    es: ["Partido Nacionalista Vasco", "PNV"], de: ["Baskische Nationalistische Partei", "PNV"], fr: ["Parti nationaliste basque", "PNV"], it: ["Partito Nazionalista Basco", "PNV"],
    ru: ["Ба́скская националисти́ческая па́ртия", "PNV"], he: ["המפלגה הלאומנית הבסקית", "PNV"], la: ["Factio nationalis Vasconica", "PNV"], oe: ["Wascisc þēodlic geferrǣden", "PNV"],
    ko: ["바스크 민족당", "PNV"], ja: ["バスク民族党", "PNV"], tl: ["Partido Nasyonalista ng Basque", "PNV"], haw: ["ʻAoʻao Lāhui Vasko", "PNV"], zh: ["巴斯克民族主义党", "PNV"],
    py: ["Bā sī kè mín zú zhǔ yì dǎng", "PNV"], pt: ["Partido Nacionalista Basco", "PNV"], nl: ["Baskische Nationalistische Partij", "PNV"], sco: ["Basque Naitionalist Pairty", "PNV"],
    chr: ["ᏆᏍᎨ ᎠᏰᎵ ᎤᎾᏙᏢᎯ", "PNV"],
    jam: ["Bask Nashinalis Paati", "PNV"], gul: ["De Basque Nation Paaty", "PNV"], aave: ["Basque Nationalist Party", "PNV"],
  }),
  "it-ln": T({
    es: ["Partido Nacional Fascista", "PNF", "los fascistas"], de: ["Nationalfaschistische Partei", "PNF", "die Faschisten"], fr: ["Parti national fasciste", "PNF", "les fascistes"], it: ["Partito Nazionale Fascista", "PNF", "i fascisti"],
    ru: ["Национа́льная фаши́стская па́ртия", "PNF", "фаши́сты"], he: ["המפלגה הפשיסטית הלאומית", "PNF", "הפשיסטים"], la: ["Factio nationalis fascistica", "PNF", "Fascistae"], oe: ["Þēodlic fascesgeferrǣden", "PNF", "þā fasces"],
    ko: ["국가파시스트당", "PNF", "파시스트"], ja: ["国家ファシスト党", "PNF", "ファシスト"], tl: ["Partido Pambansang Pasista", "PNF", "ang mga pasista"], haw: ["ʻAoʻao Fasista Lāhui", "PNF", "nā fasista"], zh: ["国家法西斯党", "PNF", "法西斯党"],
    py: ["Guó jiā fǎ xī sī dǎng", "PNF", "Fǎ xī sī dǎng"], pt: ["Partido Nacional Fascista", "PNF", "os fascistas"], nl: ["Nationale Fascistische Partij", "PNF", "de fascisten"], sco: ["Naitional Fascist Pairty", "PNF", "the Fascists"],
    chr: ["ᎠᏰᎵ ᏩᏏᏍᏘ ᎤᎾᏙᏢᎯ", "PNF", "ᎠᏂᏩᏏᏍᏘ"],
    jam: ["Nashinal Fashis Paati", "PNF", "di Fashis dem"], gul: ["De Nation Fascist Paaty", "PNF", "de Fascist dem"], aave: ["National Fascist Party", "PNF", "the Fascists"],
  }),
  "it-ppi": T({
    es: ["Partido Popular Italiano", "PPI"], de: ["Italienische Volkspartei", "PPI"], fr: ["Parti populaire italien", "PPI"], it: ["Partito Popolare Italiano", "PPI"],
    ru: ["Италья́нская наро́дная па́ртия", "PPI"], he: ["מפלגת העם האיטלקית", "PPI"], la: ["Factio popularis Italica", "PPI"], oe: ["Italisc folcgeferrǣden", "PPI"],
    ko: ["이탈리아 인민당", "PPI"], ja: ["イタリア人民党", "PPI"], tl: ["Partido Pambayan ng Italya", "PPI"], haw: ["ʻAoʻao Lāhui o ʻĪkālia", "PPI"], zh: ["意大利人民党", "PPI"],
    py: ["Yì dà lì rén mín dǎng", "PPI"], pt: ["Partido Popular Italiano", "PPI"], nl: ["Italiaanse Volkspartij", "PPI"], sco: ["Italian Fowk's Pairty", "PPI"],
    chr: ["ᎢᏔᎵ ᏴᏫ ᎤᎾᏙᏢᎯ", "PPI"],
    jam: ["Italyan Piipl Paati", "PPI"], gul: ["De Italian People Paaty", "PPI"], aave: ["Italian People's Party", "PPI"],
  }),
  "it-psu": T({
    es: ["Partido Socialista Unitario", "PSU", "los socialistas unitarios"], de: ["Einheitssozialistische Partei", "PSU", "die Einheitssozialisten"], fr: ["Parti socialiste unitaire", "PSU", "les socialistes unitaires"], it: ["Partito Socialista Unitario", "PSU", "i socialisti unitari"],
    ru: ["Объединённая социалисти́ческая па́ртия", "PSU", "объединённые социали́сты"], he: ["המפלגה הסוציאליסטית המאוחדת", "PSU", "הסוציאליסטים המאוחדים"], la: ["Factio socialistica unita", "PSU", "Socialistae uniti"], oe: ["Ānfolclic geferrǣden", "PSU", "þā ānfolclican"],
    ko: ["통일사회당", "PSU", "통일사회당"], ja: ["統一社会党", "PSU", "統一社会党"], tl: ["Partidong Sosyalistang Nagkakaisa", "PSU", "ang mga nagkakaisang sosyalista"], haw: ["ʻAoʻao Kaiāulu Hui", "PSU", "nā kaiāulu hui"], zh: ["统一社会党", "PSU", "统一社会党"],
    py: ["Tǒng yī shè huì dǎng", "PSU", "Tǒng yī shè huì dǎng"], pt: ["Partido Socialista Unitário", "PSU", "os socialistas unitários"], nl: ["Unitaire Socialistische Partij", "PSU", "de unitaire socialisten"], sco: ["Unitary Socialist Pairty", "PSU", "the Unitary Socialists"],
    chr: ["ᏐᏉ ᎢᏧᎳ ᎤᎾᏙᏢᎯ", "PSU", "ᏐᏉ ᎠᏂᎢᏧᎳ"],
    jam: ["Yuunitari Suoshalis Paati", "PSU", "di Yuunitari Suoshalis dem"], gul: ["De Unite Socialist Paaty", "PSU", "de Unite Socialist dem"], aave: ["Unitary Socialist Party", "PSU", "the Unitary Socialists"],
  }),
  "it-psi": T({
    es: ["Partido Socialista Italiano", "PSI", "los socialistas"], de: ["Italienische Sozialistische Partei", "PSI", "die Sozialisten"], fr: ["Parti socialiste italien", "PSI", "les socialistes"], it: ["Partito Socialista Italiano", "PSI", "i socialisti"],
    ru: ["Италья́нская социалисти́ческая па́ртия", "PSI", "социали́сты"], he: ["המפלגה הסוציאליסטית האיטלקית", "PSI", "הסוציאליסטים"], la: ["Factio socialistica Italica", "PSI", "Socialistae"], oe: ["Italisc folclic geferrǣden", "PSI", "þā folclican"],
    ko: ["이탈리아 사회당", "PSI", "사회당"], ja: ["イタリア社会党", "PSI", "社会党"], tl: ["Partido Sosyalista ng Italya", "PSI", "ang mga sosyalista"], haw: ["ʻAoʻao Kaiāulu o ʻĪkālia", "PSI", "nā kaiāulu"], zh: ["意大利社会党", "PSI", "社会党"],
    py: ["Yì dà lì shè huì dǎng", "PSI", "Shè huì dǎng"], pt: ["Partido Socialista Italiano", "PSI", "os socialistas"], nl: ["Italiaanse Socialistische Partij", "PSI", "de socialisten"], sco: ["Italian Socialist Pairty", "PSI", "the Socialists"],
    chr: ["ᎢᏔᎵ ᎢᏧᎳ ᎤᎾᏙᏢᎯ", "PSI", "ᎠᏂᎢᏧᎳ"],
    jam: ["Italyan Suoshalis Paati", "PSI", "di Suoshalis dem"], gul: ["De Italian Socialist Paaty", "PSI", "de Socialist dem"], aave: ["Italian Socialist Party", "PSI", "the Socialists"],
  }),
  "it-pcdi": T({
    es: ["Partido Comunista de Italia", "PCdI", "los comunistas"], de: ["Kommunistische Partei Italiens", "PCdI", "die Kommunisten"], fr: ["Parti communiste d’Italie", "PCdI", "les communistes"], it: ["Partito Comunista d'Italia", "PCdI", "i comunisti"],
    ru: ["Коммунисти́ческая па́ртия Ита́лии", "PCdI", "коммуни́сты"], he: ["המפלגה הקומוניסטית של איטליה", "PCdI", "הקומוניסטים"], la: ["Factio communistica Italiae", "PCdI", "Communistae"], oe: ["Italisc gemǣnscipes geferrǣden", "PCdI", "þā gemǣnscipan"],
    ko: ["이탈리아 공산당", "PCdI", "공산당"], ja: ["イタリア共産党", "PCdI", "共産党"], tl: ["Partido Komunista ng Italya", "PCdI", "ang mga komunista"], haw: ["ʻAoʻao Komunista o ʻĪkālia", "PCdI", "nā komunista"], zh: ["意大利共产党", "PCdI", "共产党"],
    py: ["Yì dà lì gòng chǎn dǎng", "PCdI", "Gòng chǎn dǎng"], pt: ["Partido Comunista da Itália", "PCdI", "os comunistas"], nl: ["Communistische Partij van Italië", "PCdI", "de communisten"], sco: ["Communist Pairty o Italy", "PCdI", "the Communists"],
    chr: ["ᎢᏔᎵ ᏂᎦᏓ ᎢᏧᎳ ᎤᎾᏙᏢᎯ", "PCdI", "ᏂᎦᏓ ᎠᏂᎢᏧᎳ"],
    jam: ["Komiunis Paati a Itali", "PCdI", "di Komiunis dem"], gul: ["De Communist Paaty ob Italy", "PCdI", "de Communist dem"], aave: ["Communist Party of Italy", "PCdI", "the Communists"],
  }),
  "it-lib": T({
    es: ["Liberales", "Lib", "los liberales"], de: ["Liberale", "Lib", "die Liberalen"], fr: ["Libéraux", "Lib", "les libéraux"], it: ["Liberali", "Lib", "i liberali"],
    ru: ["Либера́лы", "Lib", "либера́лы"], he: ["הליברלים", "Lib", "הליברלים"], la: ["Liberales", "Lib", "Liberales"], oe: ["Frēolīcan", "Lib", "þā frēolīcan"],
    ko: ["자유당", "Lib", "자유당"], ja: ["自由派", "Lib", "自由派"], tl: ["Mga Liberal", "Lib", "ang mga liberal"], haw: ["Nā Līberala", "Lib", "nā līberala"], zh: ["自由派", "Lib", "自由派"],
    py: ["Zì yóu pài", "Lib", "Zì yóu pài"], pt: ["Liberais", "Lib", "os liberais"], nl: ["Liberalen", "Lib", "de liberalen"], sco: ["Liberals", "Lib", "the Liberals"],
    chr: ["ᎤᏓᏅᏛ ᎠᏂᏴᏫ", "Lib", "Ꮎ ᎤᏓᏅᏛ ᎠᏂᏴᏫ"],
    jam: ["Libaral dem", "Lib", "di Libaral dem"], gul: ["De Liberal dem", "Lib", "de Liberal dem"], aave: ["Liberals", "Lib", "the Liberals"],
  }),
  "it-pri": T({
    es: ["Partido Republicano Italiano", "PRI"], de: ["Italienische Republikanische Partei", "PRI"], fr: ["Parti républicain italien", "PRI"], it: ["Partito Repubblicano Italiano", "PRI"],
    ru: ["Италья́нская республика́нская па́ртия", "PRI"], he: ["המפלגה הרפובליקנית האיטלקית", "PRI"], la: ["Factio reipublicana Italica", "PRI"], oe: ["Italisc cynewīs geferrǣden", "PRI"],
    ko: ["이탈리아 공화당", "PRI"], ja: ["イタリア共和党", "PRI"], tl: ["Partido Republikano ng Italya", "PRI"], haw: ["ʻAoʻao Lepubalika o ʻĪkālia", "PRI"], zh: ["意大利共和党", "PRI"],
    py: ["Yì dà lì gòng hé dǎng", "PRI"], pt: ["Partido Republicano Italiano", "PRI"], nl: ["Italiaanse Republikeinse Partij", "PRI"], sco: ["Italian Republican Pairty", "PRI"],
    chr: ["ᎢᏔᎵ ᏴᏫ ᎠᏰᎵ ᎤᎾᏙᏢᎯ", "PRI"],
    jam: ["Italyan Ripoblikyan Paati", "PRI"], gul: ["De Italian Republic Paaty", "PRI"], aave: ["Italian Republican Party", "PRI"],
  }),
  "it-pdsi": T({
    es: ["Partido Socialdemócrata Italiano", "PDSI"], de: ["Italienische Sozialdemokratische Partei", "PDSI"], fr: ["Parti social-démocrate italien", "PDSI"], it: ["Partito Democratico Sociale Italiano", "PDSI"],
    ru: ["Италья́нская социал-демократи́ческая па́ртия", "PDSI"], he: ["המפלגה הסוציאל-דמוקרטית האיטלקית", "PDSI"], la: ["Factio socialis democratica Italica", "PDSI"], oe: ["Italisc wealdendgeferrǣden", "PDSI"],
    ko: ["이탈리아 사회민주당", "PDSI"], ja: ["イタリア社会民主党", "PDSI"], tl: ["Partido Sosyal-Demokrata ng Italya", "PDSI"], haw: ["ʻAoʻao Demokalaka Kaiāulu o ʻĪkālia", "PDSI"], zh: ["意大利社会民主党", "PDSI"],
    py: ["Yì dà lì shè huì mín zhǔ dǎng", "PDSI"], pt: ["Partido Social-Democrata Italiano", "PDSI"], nl: ["Italiaanse Sociaaldemocratische Partij", "PDSI"], sco: ["Italian Social Democratic Pairty", "PDSI"],
    chr: ["ᎢᏔᎵ ᎢᏧᎳ ᏴᏫ ᎤᎾᏙᏢᎯ", "PDSI"],
    jam: ["Italyan Suoshal Demakratik Paati", "PDSI"], gul: ["De Italian Social Democrat Paaty", "PDSI"], aave: ["Italian Social Democratic Party", "PDSI"],
  }),
};

/** one name in every language, as proper names are; a few scripts write it their own way */
const same = (name: string, short: string, own: Partial<Record<LangId, PartyTrio>> = {}): Record<LangId, PartyTrio> =>
  Object.fromEntries((["es", "de", "fr", "it", "ru", "he", "la", "oe", "ko", "ja", "tl", "haw", "zh", "py", "pt", "nl", "sco", "chr", "jam", "gul", "aave"] as LangId[]).map((l) => [l, own[l] ?? [name, short]])) as Record<LangId, PartyTrio>;
const OTHERS = T({
  es: ["Otros", "Otros", "otros"], de: ["Sonstige", "Sonst.", "die Sonstigen"], fr: ["Autres", "Autres", "les autres"], it: ["Altri", "Altri", "gli altri"], ru: ["Други́е", "Др.", "други́е"], he: ["אחרים", "אחרים", "אחרים"],
  la: ["Ceteri", "Cet.", "ceteri"], oe: ["Ōþre", "Ōþre", "ōþre"], ko: ["기타", "기타", "기타"], ja: ["その他", "他", "その他"], tl: ["Iba pa", "Iba pa", "ang iba pa"], haw: ["Nā mea ʻē aʻe", "ʻĒ aʻe", "nā mea ʻē aʻe"], zh: ["其他", "其他", "其他"],
  py: ["Qí tā", "Qí tā", "qí tā"], pt: ["Outros", "Outros", "os outros"], nl: ["Overige", "Overig", "de overige"], sco: ["Ithers", "Ith", "ithers"], chr: ["Others", "Oth", "others"], jam: ["Di res", "Res", "di res"], gul: ["De res", "Res", "de res"], aave: ["Others", "Oth", "others"],
});
for (const k of ["uk", "de", "kr", "jp", "ru", "il", "wm", "es", "it", "ca", "fr", "au"]) TR[`${k}-oth`] = OTHERS;
TR["uk-sf"] = same("Sinn Féin", "SF", { ru: ["Шинн Фейн", "SF"], he: ["שין פיין", "SF"], ko: ["신 페인", "SF"], ja: ["シン・フェイン党", "SF"], zh: ["新芬党", "SF"], py: ["Xīn fēn dǎng", "SF"] });
TR["uk-all"] = T({
  es: ["Partido de la Alianza", "Alliance"], de: ["Allianzpartei", "Alliance"], fr: ["Parti de l’Alliance", "Alliance"], it: ["Partito dell’Alleanza", "Alliance"], ru: ["Алья́нс", "Alliance"], he: ["מפלגת הברית", "Alliance"], la: ["Factio Foederis", "Alliance"], oe: ["Geþoftscipe", "Alliance"],
  ko: ["동맹당", "Alliance"], ja: ["同盟党", "Alliance"], tl: ["Partido Alyansa", "Alliance"], haw: ["ʻAoʻao Kuʻikahi", "Alliance"], zh: ["联盟党", "Alliance"], py: ["Lián méng dǎng", "Alliance"], pt: ["Partido da Aliança", "Alliance"], nl: ["Alliantiepartij", "Alliance"], sco: ["Alliance Pairty", "Alliance"],
  chr: ["Alliance", "Alliance"], jam: ["Alaiyans Paati", "Alliance"], gul: ["De Alliance Paaty", "Alliance"], aave: ["Alliance Party", "Alliance"],
});
TR["uk-uup"] = T({
  es: ["Partido Unionista del Úlster", "UUP"], de: ["Ulster Unionist Party", "UUP"], fr: ["Parti unioniste d’Ulster", "UUP"], it: ["Partito Unionista dell’Ulster", "UUP"], ru: ["О́льстерская юниони́стская па́ртия", "UUP"], he: ["המפלגה היוניוניסטית של אלסטר", "UUP"], la: ["Factio unionista Ultoniae", "UUP"], oe: ["Ulster Ānnesse Flocc", "UUP"],
  ko: ["얼스터 통일당", "UUP"], ja: ["アルスター統一党", "UUP"], tl: ["Partido Unyonista ng Ulster", "UUP"], haw: ["ʻAoʻao Hui o Ulster", "UUP"], zh: ["阿尔斯特统一党", "UUP"], py: ["Ā ěr sī tè tǒng yī dǎng", "UUP"], pt: ["Partido Unionista do Ulster", "UUP"], nl: ["Ulster Unionistische Partij", "UUP"], sco: ["Ulster Unionist Pairty", "UUP"],
  chr: ["Ulster Unionist Party", "UUP"], jam: ["Olsta Yuunyanis Paati", "UUP"], gul: ["De Ulster Unionist Paaty", "UUP"], aave: ["Ulster Unionist Party", "UUP"],
});
TR["uk-sdlp"] = T({
  es: ["Partido Socialdemócrata y Laborista", "SDLP"], de: ["Sozialdemokratische und Arbeiterpartei", "SDLP"], fr: ["Parti social-démocrate et travailliste", "SDLP"], it: ["Partito Socialdemocratico e Laburista", "SDLP"], ru: ["Социал-демократи́ческая и лейбори́стская па́ртия", "SDLP"], he: ["מפלגת הסוציאל-דמוקרטים והלייבור", "SDLP"], la: ["Factio socialis democratica et laboris", "SDLP"], oe: ["Folcwealdra and Geweorces Flocc", "SDLP"],
  ko: ["사회민주노동당", "SDLP"], ja: ["社会民主労働党", "SDLP"], tl: ["Partido Sosyal-Demokrata at Manggagawa", "SDLP"], haw: ["ʻAoʻao Demokalaka Kaiāulu a me nā Limahana", "SDLP"], zh: ["社会民主工党", "SDLP"], py: ["Shè huì mín zhǔ gōng dǎng", "SDLP"], pt: ["Partido Social-Democrata e Trabalhista", "SDLP"], nl: ["Sociaaldemocratische en Arbeiderspartij", "SDLP"], sco: ["Social Democratic an Labour Pairty", "SDLP"],
  chr: ["Social Democratic and Labour Party", "SDLP"], jam: ["Suoshal Demakratik an Lieba Paati", "SDLP"], gul: ["De Social Democrat an Labour Paaty", "SDLP"], aave: ["Social Democratic and Labour Party", "SDLP"],
});

const BY_ID = new Map<string, PartyDef>();
for (const tpl of TEMPLATES) for (const p of tpl.parties) BY_ID.set(p.id, p);

const ALIAS = new Map<string, PartyTrio[]>();
for (const block of Object.values(NATIVE)) {
  for (const [id, pair] of Object.entries(block.names)) {
    const list = ALIAS.get(id) ?? [];
    list.push([pair[0], pair[1]]);
    ALIAS.set(id, list);
  }
}
// Names this slate used to ship with. A saved scenario that still has them has not been renamed.
const FORMER: Record<string, PartyTrio[]> = {
  "it-ln": [
    ["National List", "LN", "the National List"],
    ["Lista Nazionale", "LN", "la Lista Nazionale"],
  ],
};
for (const [id, forms] of Object.entries(FORMER)) {
  const list = ALIAS.get(id) ?? [];
  list.push(...forms);
  ALIAS.set(id, list);
}

function formsOf(id: string): PartyTrio[] {
  const base = BY_ID.get(id);
  const tr = TR[id];
  if (!base || !tr) return [];
  const en: PartyTrio = [base.name, base.short, base.plural];
  return [en, ...Object.values(tr), ...(ALIAS.get(id) ?? [])];
}

/** The label for this template party in `lang`, or undefined if it isn't one. */
export function templateNameFor(id: string, lang: string): PartyTrio | undefined {
  const base = BY_ID.get(id);
  if (!base || !TR[id]) return undefined;
  if (lang === "en") return [base.name, base.short, base.plural];
  return TR[id][lang as LangId] ?? [base.name, base.short, base.plural];
}

/** True when the stored name is still one of the known labels, not a rename. An empty plural counts: applying a template in its own language drops the English plural. */
export function templateNameIsStock(id: string, name: string, short: string, plural: string | undefined, basePlural: string | undefined): boolean {
  const forms = formsOf(id);
  if (!forms.some(([n, s]) => n === name && s === short)) return false;
  const pl = plural ?? "";
  if (pl === "" || pl === (basePlural ?? "")) return true;
  return forms.some((f) => (f[2] ?? "") === pl);
}

/** Names to show, when the party hasn't been renamed. `show` is the Latin inscription style. */
export function localizeTemplateParty(p: Pick<PartyDef, "id" | "name" | "short" | "plural">, lang: string, show?: (s: string) => string): Pick<PartyDef, "name" | "short" | "plural"> | null {
  const base = BY_ID.get(p.id);
  if (!base || !templateNameIsStock(p.id, p.name, p.short, p.plural, base.plural)) return null;
  const tr = templateNameFor(p.id, lang);
  if (!tr) return null;
  const known = new Set(formsOf(p.id).map((f) => f[2] ?? ""));
  const pl = p.plural ?? "";
  const pluralCustom = pl !== "" && pl !== (base.plural ?? "") && !known.has(pl);
  const paint = show ?? ((s: string) => s);
  const plural = pluralCustom ? p.plural : tr[2];
  return { name: paint(tr[0]), short: paint(tr[1]), plural: plural ? paint(plural) : undefined };
}
