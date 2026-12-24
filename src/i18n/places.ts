import { WORLD_PLACES } from "../data/world.ts";
import { PLACES } from "./classicNames.ts";
import { WORLD_NAMES } from "./worldNames.ts";
// Place names by language (English comes from the data). 3.6: the world places' names are in
// worldNames.ts (generated); where a language has none, the place's English name. Latin and Old English names are
// all in classicNames.ts. Latin is stored with U;
// the Latin display style (capitals, V for U, I for J) is applied at render time.
const BASE_NAMES: Record<string, Record<string, string>> = {
  es: {
    AB: "Alberta", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AS: "Samoa Americana", AZ: "Arizona", BC: "Columbia Británica", CA: "California",
    CO: "Colorado", CT: "Connecticut", CU: "Cuba", DC: "Distrito de Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia", GL: "Groenlandia",
    GU: "Guam e Islas Marianas del Norte", HI: "Hawái", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana", JP: "Japón", KP: "Corea del Norte",
    KR: "Corea del Sur", KS: "Kansas", KY: "Kentucky", LA: "Luisiana", MA: "Massachusetts", MB: "Manitoba", MD: "Maryland", ME: "Maine",
    MI: "Míchigan", MN: "Minnesota", MO: "Misuri", MS: "Misisipi", MT: "Montana", NB: "Nuevo Brunswick", NC: "Carolina del Norte",
    ND: "Dakota del Norte", NE: "Nebraska", NH: "Nuevo Hampshire", NJ: "Nueva Jersey", NL: "Terranova y Labrador", NM: "Nuevo México",
    NS: "Nueva Escocia", NT: "Territorios del Norte", NV: "Nevada", NY: "Nueva York", OH: "Ohio", OK: "Oklahoma", ON: "Ontario", OR: "Oregón",
    PA: "Pensilvania", PE: "Isla del Príncipe Eduardo", PH: "Filipinas", PR: "Puerto Rico e Islas Vírgenes", QC: "Quebec", RI: "Rhode Island",
    SC: "Carolina del Sur", SD: "Dakota del Sur", SK: "Saskatchewan", TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virginia", VE: "Venezuela",
    VT: "Vermont", WA: "Washington", WI: "Wisconsin", WV: "Virginia Occidental", WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Baja California", BS: "Baja California Sur", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Ciudad de México", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "Estado de México", MC: "Michoacán", ML: "Morelos", NA: "Nayarit", NX: "Nuevo León", OA: "Oaxaca", PU: "Puebla", QT: "Querétaro", QR: "Quintana Roo", SP: "San Luis Potosí", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatán", ZA: "Zacatecas", DR: "República Dominicana", HT: "Haití", JM: "Jamaica", BH: "Bahamas", BZ: "Belice", GM: "Guatemala", SV: "El Salvador", HN: "Honduras", NG: "Nicaragua", CR: "Costa Rica", PN: "Panamá", AN: "Antigua y Barbuda", BB: "Barbados", DM: "Dominica", GD: "Granada", KN: "San Cristóbal y Nieves", LC: "Santa Lucía", VC: "San Vicente y las Granadinas", TT: "Trinidad y Tobago", EN: "Inglaterra", SL: "Escocia", WL: "Gales", NI: "Irlanda del Norte", CW: "Cornualles", IE: "Irlanda", IS: "Islandia"
  },
  de: {
    AB: "Alberta", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AS: "Amerikanisch-Samoa", AZ: "Arizona", BC: "Britisch-Kolumbien", CA: "Kalifornien",
    CO: "Colorado", CT: "Connecticut", CU: "Kuba", DC: "District of Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia", GL: "Grönland",
    GU: "Guam und Nördliche Marianen", HI: "Hawaii", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana", JP: "Japan", KP: "Nordkorea",
    KR: "Südkorea", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", MA: "Massachusetts", MB: "Manitoba", MD: "Maryland", ME: "Maine", MI: "Michigan",
    MN: "Minnesota", MO: "Missouri", MS: "Mississippi", MT: "Montana", NB: "New Brunswick", NC: "Nordkarolina", ND: "Norddakota", NE: "Nebraska",
    NH: "New Hampshire", NJ: "New Jersey", NL: "Neufundland und Labrador", NM: "Neu-Mexiko", NS: "Neuschottland", NT: "Nordterritorien", NV: "Nevada",
    NY: "New York", OH: "Ohio", OK: "Oklahoma", ON: "Ontario", OR: "Oregon", PA: "Pennsylvanien", PE: "Prinz-Edward-Insel", PH: "Philippinen",
    PR: "Puerto Rico und Jungferninseln", QC: "Québec", RI: "Rhode Island", SC: "Südkarolina", SD: "Süddakota", SK: "Saskatchewan",
    TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virginien", VE: "Venezuela", VT: "Vermont", WA: "Washington", WI: "Wisconsin", WV: "Westvirginien",
    WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Niederkalifornien", BS: "Süd-Niederkalifornien", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Mexiko-Stadt", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "Mexiko (Bundesstaat)", MC: "Michoacán", ML: "Morelos", NA: "Nayarit", NX: "Nuevo León", OA: "Oaxaca", PU: "Puebla", QT: "Querétaro", QR: "Quintana Roo", SP: "San Luis Potosí", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatán", ZA: "Zacatecas", DR: "Dominikanische Republik", HT: "Haiti", JM: "Jamaika", BH: "Bahamas", BZ: "Belize", GM: "Guatemala", SV: "El Salvador", HN: "Honduras", NG: "Nicaragua", CR: "Costa Rica", PN: "Panama", AN: "Antigua und Barbuda", BB: "Barbados", DM: "Dominica", GD: "Grenada", KN: "St. Kitts und Nevis", LC: "St. Lucia", VC: "St. Vincent und die Grenadinen", TT: "Trinidad und Tobago", EN: "England", SL: "Schottland", WL: "Wales", NI: "Nordirland", CW: "Cornwall", IE: "Irland", IS: "Island"
  },
  fr: {
    AB: "Alberta", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AS: "Samoa américaines", AZ: "Arizona", BC: "Colombie-Britannique", CA: "Californie",
    CO: "Colorado", CT: "Connecticut", CU: "Cuba", DC: "District de Columbia", DE: "Delaware", FL: "Floride", GA: "Géorgie", GL: "Groenland",
    GU: "Guam et Îles Mariannes du Nord", HI: "Hawaï", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana", JP: "Japon", KP: "Corée du Nord",
    KR: "Corée du Sud", KS: "Kansas", KY: "Kentucky", LA: "Louisiane", MA: "Massachusetts", MB: "Manitoba", MD: "Maryland", ME: "Maine",
    MI: "Michigan", MN: "Minnesota", MO: "Missouri", MS: "Mississippi", MT: "Montana", NB: "Nouveau-Brunswick", NC: "Caroline du Nord",
    ND: "Dakota du Nord", NE: "Nebraska", NH: "New Hampshire", NJ: "New Jersey", NL: "Terre-Neuve-et-Labrador", NM: "Nouveau-Mexique",
    NS: "Nouvelle-Écosse", NT: "Territoires du Nord", NV: "Nevada", NY: "New York", OH: "Ohio", OK: "Oklahoma", ON: "Ontario", OR: "Oregon",
    PA: "Pennsylvanie", PE: "Île-du-Prince-Édouard", PH: "Philippines", PR: "Porto Rico et Îles Vierges", QC: "Québec", RI: "Rhode Island",
    SC: "Caroline du Sud", SD: "Dakota du Sud", SK: "Saskatchewan", TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virginie", VE: "Venezuela",
    VT: "Vermont", WA: "Washington", WI: "Wisconsin", WV: "Virginie-Occidentale", WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Basse-Californie", BS: "Basse-Californie du Sud", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Mexico", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "État de Mexico", MC: "Michoacán", ML: "Morelos", NA: "Nayarit", NX: "Nuevo León", OA: "Oaxaca", PU: "Puebla", QT: "Querétaro", QR: "Quintana Roo", SP: "San Luis Potosí", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatán", ZA: "Zacatecas", DR: "République dominicaine", HT: "Haïti", JM: "Jamaïque", BH: "Bahamas", BZ: "Belize", GM: "Guatemala", SV: "Salvador", HN: "Honduras", NG: "Nicaragua", CR: "Costa Rica", PN: "Panama", AN: "Antigua-et-Barbuda", BB: "Barbade", DM: "Dominique", GD: "Grenade", KN: "Saint-Kitts-et-Nevis", LC: "Sainte-Lucie", VC: "Saint-Vincent-et-les-Grenadines", TT: "Trinité-et-Tobago", EN: "Angleterre", SL: "Écosse", WL: "Pays de Galles", NI: "Irlande du Nord", CW: "Cornouailles", IE: "Irlande", IS: "Islande"
  },
  it: {
    AB: "Alberta", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AS: "Samoa Americane", AZ: "Arizona", BC: "Columbia Britannica", CA: "California",
    CO: "Colorado", CT: "Connecticut", CU: "Cuba", DC: "Distretto di Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia", GL: "Groenlandia",
    GU: "Guam e Isole Marianne Settentrionali", HI: "Hawaii", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana", JP: "Giappone",
    KP: "Corea del Nord", KR: "Corea del Sud", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", MA: "Massachusetts", MB: "Manitoba", MD: "Maryland",
    ME: "Maine", MI: "Michigan", MN: "Minnesota", MO: "Missouri", MS: "Mississippi", MT: "Montana", NB: "Nuovo Brunswick", NC: "Carolina del Nord",
    ND: "Dakota del Nord", NE: "Nebraska", NH: "New Hampshire", NJ: "New Jersey", NL: "Terranova e Labrador", NM: "Nuovo Messico", NS: "Nuova Scozia",
    NT: "Territori del Nord", NV: "Nevada", NY: "New York", OH: "Ohio", OK: "Oklahoma", ON: "Ontario", OR: "Oregon", PA: "Pensilvania",
    PE: "Isola del Principe Edoardo", PH: "Filippine", PR: "Porto Rico e Isole Vergini", QC: "Québec", RI: "Rhode Island", SC: "Carolina del Sud",
    SD: "Dakota del Sud", SK: "Saskatchewan", TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virginia", VE: "Venezuela", VT: "Vermont",
    WA: "Washington", WI: "Wisconsin", WV: "Virginia Occidentale", WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Bassa California", BS: "Bassa California del Sud", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Città del Messico", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "Stato del Messico", MC: "Michoacán", ML: "Morelos", NA: "Nayarit", NX: "Nuevo León", OA: "Oaxaca", PU: "Puebla", QT: "Querétaro", QR: "Quintana Roo", SP: "San Luis Potosí", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatán", ZA: "Zacatecas", DR: "Repubblica Dominicana", HT: "Haiti", JM: "Giamaica", BH: "Bahamas", BZ: "Belize", GM: "Guatemala", SV: "El Salvador", HN: "Honduras", NG: "Nicaragua", CR: "Costa Rica", PN: "Panama", AN: "Antigua e Barbuda", BB: "Barbados", DM: "Dominica", GD: "Grenada", KN: "Saint Kitts e Nevis", LC: "Santa Lucia", VC: "Saint Vincent e Grenadine", TT: "Trinidad e Tobago", EN: "Inghilterra", SL: "Scozia", WL: "Galles", NI: "Irlanda del Nord", CW: "Cornovaglia", IE: "Irlanda", IS: "Islanda"
  },
  ru: {
    AB: "Альбе́рта", AK: "Аля́ска", AL: "Алаба́ма", AR: "Арка́нзас", AS: "Америка́нское Само́а", AZ: "Аризо́на", BC: "Брита́нская Колу́мбия", CA: "Калифо́рния",
    CO: "Колора́до", CT: "Конне́ктикут", CU: "Ку́ба", DC: "О́круг Колу́мбия", DE: "Де́лавэр", FL: "Флори́да", GA: "Джо́рджия", GL: "Гренла́ндия",
    GU: "Гуа́м и Се́верные Мариа́нские острова́", HI: "Гава́йи", IA: "А́йова", ID: "Айда́хо", IL: "Иллино́йс", IN: "Индиа́на", JP: "Япо́ния",
    KP: "Се́верная Коре́я", KR: "Ю́жная Коре́я", KS: "Ка́нзас", KY: "Кенту́кки", LA: "Луизиа́на", MA: "Массачу́сетс", MB: "Манито́ба", MD: "Мэ́риленд",
    ME: "Мэн", MI: "Мичига́н", MN: "Миннесо́та", MO: "Миссу́ри", MS: "Мисси́сипи", MT: "Монта́на", NB: "Нью-Бра́нсуик", NC: "Се́верная Кароли́на",
    ND: "Се́верная Дако́та", NE: "Небра́ска", NH: "Нью-Гэ́мпшир", NJ: "Нью-Дже́рси", NL: "Ньюфа́ундленд и Лабрадо́р", NM: "Нью-Ме́ксико",
    NS: "Но́вая Шотла́ндия", NT: "Се́верные террито́рии", NV: "Нева́да", NY: "Нью-Йо́рк", OH: "Ога́йо", OK: "Оклахо́ма", ON: "Онта́рио", OR: "Орего́н",
    PA: "Пенсильва́ния", PE: "О́стров При́нца Эдуа́рда", PH: "Филиппи́ны", PR: "Пуэ́рто-Ри́ко и Вирги́нские острова́", QC: "Квебе́к", RI: "Род-А́йленд",
    SC: "Ю́жная Кароли́на", SD: "Ю́жная Дако́та", SK: "Саска́чеван", TN: "Теннесси́", TX: "Теха́с", UT: "Ю́та", VA: "Вирги́ния", VE: "Венесуэ́ла",
    VT: "Вермо́нт", WA: "Вашингто́н", WI: "Виско́нсин", WV: "За́падная Вирги́ния", WY: "Вайо́минг",
    AG: "Агуаскалье́нтес", BJ: "Ни́жняя Калифо́рния", BS: "Ю́жная Ни́жняя Калифо́рния", CP: "Кампе́че", CS: "Чья́пас", CH: "Чиуа́уа", CX: "Ме́хико", CF: "Коауи́ла", CL: "Коли́ма", DG: "Дура́нго", GT: "Гуанахуа́то", GR: "Герре́ро", HG: "Ида́льго", JA: "Хали́ско", MX: "Ме́хико (штат)", MC: "Мичоака́н", ML: "Море́лос", NA: "Наяри́т", NX: "Нуэ́во-Лео́н", OA: "Оаха́ка", PU: "Пуэ́бла", QT: "Кере́таро", QR: "Кинта́на-Ро́о", SP: "Сан-Луи́с-Потоси́", SI: "Синало́а", SO: "Соно́ра", TB: "Таба́ско", TM: "Тамаули́пас", TL: "Тласка́ла", VZ: "Веракру́с", YU: "Юката́н", ZA: "Сакате́кас", DR: "Доминика́нская Респу́блика", HT: "Гаи́ти", JM: "Яма́йка", BH: "Бага́мские острова́", BZ: "Бели́з", GM: "Гватема́ла", SV: "Сальвадо́р", HN: "Гондура́с", NG: "Никара́гуа", CR: "Ко́ста-Ри́ка", PN: "Пана́ма", AN: "Анти́гуа и Барбу́да", BB: "Барба́дос", DM: "Домини́ка", GD: "Грена́да", KN: "Сент-Китс и Не́вис", LC: "Сент-Люси́я", VC: "Сент-Ви́нсент и Гренади́ны", TT: "Тринида́д и Тоба́го", EN: "А́нглия", SL: "Шотла́ндия", WL: "Уэ́льс", NI: "Се́верная Ирла́ндия", CW: "Ко́рнуолл", IE: "Ирла́ндия", IS: "Исла́ндия"
  },
  he: {
    AB: "אלברטה", AK: "אלסקה", AL: "אלבמה", AR: "ארקנסו", AS: "סמואה האמריקנית", AZ: "אריזונה", BC: "קולומביה הבריטית", CA: "קליפורניה",
    CO: "קולורדו", CT: "קונטיקט", CU: "קובה", DC: "מחוז קולומביה", DE: "דלאוור", FL: "פלורידה", GA: "ג׳ורג׳יה", GL: "גרינלנד",
    GU: "גואם ואיי מריאנה הצפוניים", HI: "הוואי", IA: "איווה", ID: "איידהו", IL: "אילינוי", IN: "אינדיאנה", JP: "יפן", KP: "קוריאה הצפונית",
    KR: "קוריאה הדרומית", KS: "קנזס", KY: "קנטקי", LA: "לואיזיאנה", MA: "מסצ׳וסטס", MB: "מניטובה", MD: "מרילנד", ME: "מיין", MI: "מישיגן",
    MN: "מינסוטה", MO: "מיזורי", MS: "מיסיסיפי", MT: "מונטנה", NB: "ניו ברנזוויק", NC: "צפון קרוליינה", ND: "צפון דקוטה", NE: "נברסקה",
    NH: "ניו המפשייר", NJ: "ניו ג׳רזי", NL: "ניופאונדלנד ולברדור", NM: "ניו מקסיקו", NS: "נובה סקוטיה", NT: "הטריטוריות הצפוניות", NV: "נבדה",
    NY: "ניו יורק", OH: "אוהיו", OK: "אוקלהומה", ON: "אונטריו", OR: "אורגון", PA: "פנסילבניה", PE: "האי הנסיך אדוארד", PH: "הפיליפינים",
    PR: "פוארטו ריקו ואיי הבתולה", QC: "קוויבק", RI: "רוד איילנד", SC: "דרום קרוליינה", SD: "דרום דקוטה", SK: "סקצ׳ואן", TN: "טנסי", TX: "טקסס",
    UT: "יוטה", VA: "וירג׳יניה", VE: "ונצואלה", VT: "ורמונט", WA: "וושינגטון", WI: "ויסקונסין", WV: "מערב וירג׳יניה", WY: "ויומינג",
    AG: "אגואסקליינטס", BJ: "באחה קליפורניה", BS: "באחה קליפורניה הדרומית", CP: "קמפצ׳ה", CS: "צ׳יאפס", CH: "צ׳יוואווה", CX: "מקסיקו סיטי", CF: "קואאווילה", CL: "קולימה", DG: "דורנגו", GT: "גואנחואטו", GR: "גררו", HG: "אידלגו", JA: "חליסקו", MX: "מדינת מקסיקו", MC: "מיצ׳ואקאן", ML: "מורלוס", NA: "נאיאריט", NX: "נואבו לאון", OA: "אואחאקה", PU: "פואבלה", QT: "קרטרו", QR: "קינטנה רו", SP: "סן לואיס פוטוסי", SI: "סינלואה", SO: "סונורה", TB: "טבסקו", TM: "טמאוליפס", TL: "טלסקלה", VZ: "וראקרוס", YU: "יוקטן", ZA: "סקטקס", DR: "הרפובליקה הדומיניקנית", HT: "האיטי", JM: "ג׳מייקה", BH: "איי בהאמה", BZ: "בליז", GM: "גואטמלה", SV: "אל סלוודור", HN: "הונדורס", NG: "ניקרגואה", CR: "קוסטה ריקה", PN: "פנמה", AN: "אנטיגואה וברבודה", BB: "ברבדוס", DM: "דומיניקה", GD: "גרנדה", KN: "סנט קיטס ונוויס", LC: "סנט לוסיה", VC: "סנט וינסנט והגרנדינים", TT: "טרינידד וטובגו", EN: "אנגליה", SL: "סקוטלנד", WL: "ויילס", NI: "צפון אירלנד", CW: "קורנוול", IE: "אירלנד", IS: "איסלנד"
  },
  ko: {
    AB: "앨버타", AK: "알래스카", AL: "앨라배마", AR: "아칸소", AS: "아메리칸사모아", AZ: "애리조나", BC: "브리티시컬럼비아", CA: "캘리포니아",
    CO: "콜로라도", CT: "코네티컷", CU: "쿠바", DC: "컬럼비아 특별구", DE: "델라웨어", FL: "플로리다", GA: "조지아", GL: "그린란드",
    GU: "괌·북마리아나 제도", HI: "하와이", IA: "아이오와", ID: "아이다호", IL: "일리노이", IN: "인디애나", JP: "일본",
    KP: "북한", KR: "대한민국", KS: "캔자스", KY: "켄터키", LA: "루이지애나", MA: "매사추세츠", MB: "매니토바",
    MD: "메릴랜드", ME: "메인", MI: "미시간", MN: "미네소타", MO: "미주리", MS: "미시시피", MT: "몬태나", NB: "뉴브런즈윅",
    NC: "노스캐롤라이나", ND: "노스다코타", NE: "네브래스카", NH: "뉴햄프셔", NJ: "뉴저지",
    NL: "뉴펀들랜드 래브라도", NM: "뉴멕시코", NS: "노바스코샤", NT: "북부 준주", NV: "네바다", NY: "뉴욕",
    OH: "오하이오", OK: "오클라호마", ON: "온타리오", OR: "오리건", PA: "펜실베이니아", PE: "프린스에드워드아일랜드", PH: "필리핀",
    PR: "푸에르토리코·버진아일랜드", QC: "퀘벡", RI: "로드아일랜드", SC: "사우스캐롤라이나", SD: "사우스다코타", SK: "서스캐처원",
    TN: "테네시", TX: "텍사스", UT: "유타", VA: "버지니아", VE: "베네수엘라", VT: "버몬트", WA: "워싱턴", WI: "위스콘신",
    WV: "웨스트버지니아", WY: "와이오밍",
    AG: "아과스칼리엔테스", BJ: "바하칼리포르니아", BS: "바하칼리포르니아수르", CP: "캄페체", CS: "치아파스", CH: "치와와", CX: "멕시코시티", CF: "코아우일라", CL: "콜리마", DG: "두랑고", GT: "과나후아토", GR: "게레로", HG: "이달고", JA: "할리스코", MX: "멕시코주", MC: "미초아칸", ML: "모렐로스", NA: "나야리트", NX: "누에보레온", OA: "오아하카", PU: "푸에블라", QT: "케레타로", QR: "킨타나로오", SP: "산루이스포토시", SI: "시날로아", SO: "소노라", TB: "타바스코", TM: "타마울리파스", TL: "틀락스칼라", VZ: "베라크루스", YU: "유카탄", ZA: "사카테카스", DR: "도미니카 공화국", HT: "아이티", JM: "자메이카", BH: "바하마", BZ: "벨리즈", GM: "과테말라", SV: "엘살바도르", HN: "온두라스", NG: "니카라과", CR: "코스타리카", PN: "파나마", AN: "앤티가 바부다", BB: "바베이도스", DM: "도미니카", GD: "그레나다", KN: "세인트키츠 네비스", LC: "세인트루시아", VC: "세인트빈센트 그레나딘", TT: "트리니다드 토바고", EN: "잉글랜드", SL: "스코틀랜드", WL: "웨일스", NI: "북아일랜드", CW: "콘월", IE: "아일랜드", IS: "아이슬란드"
  },
  ja: {
    AB: "アルバータ", AK: "アラスカ", AL: "アラバマ", AR: "アーカンソー", AS: "アメリカ領サモア", AZ: "アリゾナ", BC: "ブリティッシュコロンビア", CA: "カリフォルニア",
    CO: "コロラド", CT: "コネチカット", CU: "キューバ", DC: "コロンビア特別区", DE: "デラウェア", FL: "フロリダ", GA: "ジョージア", GL: "グリーンランド",
    GU: "グアム・北マリアナ諸島", HI: "ハワイ", IA: "アイオワ", ID: "アイダホ", IL: "イリノイ", IN: "インディアナ", JP: "日本",
    KP: "北朝鮮", KR: "韓国", KS: "カンザス", KY: "ケンタッキー", LA: "ルイジアナ", MA: "マサチューセッツ", MB: "マニトバ",
    MD: "メリーランド", ME: "メイン", MI: "ミシガン", MN: "ミネソタ", MO: "ミズーリ", MS: "ミシシッピ", MT: "モンタナ", NB: "ニューブランズウィック",
    NC: "ノースカロライナ", ND: "ノースダコタ", NE: "ネブラスカ", NH: "ニューハンプシャー", NJ: "ニュージャージー",
    NL: "ニューファンドランド・ラブラドール", NM: "ニューメキシコ", NS: "ノバスコシア", NT: "北部準州", NV: "ネバダ", NY: "ニューヨーク",
    OH: "オハイオ", OK: "オクラホマ", ON: "オンタリオ", OR: "オレゴン", PA: "ペンシルベニア", PE: "プリンスエドワードアイランド", PH: "フィリピン",
    PR: "プエルトリコ・ヴァージン諸島", QC: "ケベック", RI: "ロードアイランド", SC: "サウスカロライナ", SD: "サウスダコタ", SK: "サスカチュワン",
    TN: "テネシー", TX: "テキサス", UT: "ユタ", VA: "バージニア", VE: "ベネズエラ", VT: "バーモント", WA: "ワシントン", WI: "ウィスコンシン",
    WV: "ウェストバージニア", WY: "ワイオミング",
    AG: "アグアスカリエンテス", BJ: "バハ・カリフォルニア", BS: "バハ・カリフォルニア・スル", CP: "カンペチェ", CS: "チアパス", CH: "チワワ", CX: "メキシコシティ", CF: "コアウイラ", CL: "コリマ", DG: "ドゥランゴ", GT: "グアナフアト", GR: "ゲレーロ", HG: "イダルゴ", JA: "ハリスコ", MX: "メヒコ州", MC: "ミチョアカン", ML: "モレロス", NA: "ナヤリット", NX: "ヌエボ・レオン", OA: "オアハカ", PU: "プエブラ", QT: "ケレタロ", QR: "キンタナ・ロー", SP: "サン・ルイス・ポトシ", SI: "シナロア", SO: "ソノラ", TB: "タバスコ", TM: "タマウリパス", TL: "トラスカラ", VZ: "ベラクルス", YU: "ユカタン", ZA: "サカテカス", DR: "ドミニカ共和国", HT: "ハイチ", JM: "ジャマイカ", BH: "バハマ", BZ: "ベリーズ", GM: "グアテマラ", SV: "エルサルバドル", HN: "ホンジュラス", NG: "ニカラグア", CR: "コスタリカ", PN: "パナマ", AN: "アンティグア・バーブーダ", BB: "バルバドス", DM: "ドミニカ国", GD: "グレナダ", KN: "セントクリストファー・ネーヴィス", LC: "セントルシア", VC: "セントビンセント", TT: "トリニダード・トバゴ", EN: "イングランド", SL: "スコットランド", WL: "ウェールズ", NI: "北アイルランド", CW: "コーンウォール", IE: "アイルランド", IS: "アイスランド"
  },
  tl: {
    AB: "Alberta", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AS: "Amerikanong Samoa", AZ: "Arizona", BC: "British Columbia", CA: "California",
    CO: "Colorado", CT: "Connecticut", CU: "Cuba", DC: "Distrito ng Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia", GL: "Greenland",
    GU: "Guam at Hilagang Kapuluang Mariana", HI: "Hawaii", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana", JP: "Hapon",
    KP: "Hilagang Korea", KR: "Timog Korea", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", MA: "Massachusetts", MB: "Manitoba",
    MD: "Maryland", ME: "Maine", MI: "Michigan", MN: "Minnesota", MO: "Missouri", MS: "Mississippi", MT: "Montana", NB: "Bagong Brunswick",
    NC: "Hilagang Carolina", ND: "Hilagang Dakota", NE: "Nebraska", NH: "Bagong Hampshire", NJ: "Bagong Jersey",
    NL: "Newfoundland at Labrador", NM: "Bagong Mehiko", NS: "Nova Scotia", NT: "Mga Teritoryo sa Hilaga", NV: "Nevada", NY: "Bagong York",
    OH: "Ohio", OK: "Oklahoma", ON: "Ontario", OR: "Oregon", PA: "Pennsylvania", PE: "Pulo ng Prinsipe Eduardo", PH: "Pilipinas",
    PR: "Puerto Rico at Kapuluang Birhen", QC: "Quebec", RI: "Rhode Island", SC: "Timog Carolina", SD: "Timog Dakota", SK: "Saskatchewan",
    TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virginia", VE: "Venezuela", VT: "Vermont", WA: "Washington", WI: "Wisconsin",
    WV: "Kanlurang Virginia", WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Baja California", BS: "Baja California Sur", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Lungsod ng Mexico", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "Estado ng Mexico", MC: "Michoacán", ML: "Morelos", NA: "Nayarit", NX: "Nuevo León", OA: "Oaxaca", PU: "Puebla", QT: "Querétaro", QR: "Quintana Roo", SP: "San Luis Potosí", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatán", ZA: "Zacatecas", DR: "Republika Dominikana", HT: "Haití", JM: "Jamaica", BH: "Bahamas", BZ: "Belize", GM: "Guatemala", SV: "El Salvador", HN: "Honduras", NG: "Nicaragua", CR: "Costa Rica", PN: "Panama", AN: "Antigua at Barbuda", BB: "Barbados", DM: "Dominica", GD: "Grenada", KN: "Saint Kitts at Nevis", LC: "Saint Lucia", VC: "Saint Vincent at ang Grenadines", TT: "Trinidad at Tobago", EN: "Inglatera", SL: "Eskosya", WL: "Wales", NI: "Hilagang Irlanda", CW: "Cornwall", IE: "Irlanda", IS: "Lupangyelo"
  },
  haw: {
    AB: "ʻAlapeka", AK: "ʻAlaska", AL: "ʻAlapama", AR: "ʻAlekanekona", AS: "Kāmoa ʻAmelika", AZ: "ʻAlizona", BC: "Kolumepia Pelekāne", CA: "Kaleponi",
    CO: "Kololako", CT: "Konekikuka", CU: "Kuba", DC: "Kolumepia", DE: "Delewea", FL: "Pololika", GA: "Keōkia", GL: "Kalinilana",
    GU: "Kuama a me nā Mōkupuni Male ʻĀkau", HI: "Hawaiʻi", IA: "ʻIowa", ID: "ʻIdaho", IL: "ʻIlinoe", IN: "ʻInikiana", JP: "Iāpana",
    KP: "Kōlea ʻĀkau", KR: "Kōlea Hema", KS: "Kanakaka", KY: "Kenekuke", LA: "Lukiana", MA: "Makakukeka", MB: "Manikopa",
    MD: "Melelana", ME: "Meine", MI: "Mikikana", MN: "Minekoka", MO: "Mikuli", MS: "Mikikipi", MT: "Monekana", NB: "Palanekuika Hou",
    NC: "Kalolaina ʻĀkau", ND: "Kakoka ʻĀkau", NE: "Nepalaka", NH: "Hamekua Hou", NJ: "Kelekī Hou",
    NL: "Nuʻupaʻalana a me Labrador", NM: "Mekiko Hou", NS: "Nowa Koki", NT: "Nā ʻĀina ʻĀkau", NV: "Newaka", NY: "Nūioka",
    OH: "ʻOhaio", OK: "ʻOkalahoma", ON: "ʻOnekalio", OR: "ʻOlekona", PA: "Penekelewania", PE: "Mokupuni ʻo Kalaunu Ekewaka", PH: "ʻĀina Pilipino",
    PR: "Pokoliko a me nā Mokupuni Wilikina", QC: "Kepeka", RI: "Lokaikana", SC: "Kalolaina Hema", SD: "Kakoka Hema", SK: "Kakakewana",
    TN: "Kenekī", TX: "Kekeka", UT: "ʻIuka", VA: "Wilikinia", VE: "Wenezuela", VT: "Wemona", WA: "Wakinekona", WI: "Wikonekina",
    WV: "Wilikinia Komohana", WY: "Waiomina",
    AG: "ʻAkuasakalieneke", BJ: "Kaleponi Haʻahaʻa", BS: "Kaleponi Haʻahaʻa Hema", CP: "Kampeke", CS: "Kiapa", CH: "Kiwawa", CX: "Kulanakauhale Mekiko", CF: "Koahuila", CL: "Kolima", DG: "Dulanago", GT: "Guanahuato", GR: "Gerero", HG: "Hidalako", JA: "Haliko", MX: "Mokuʻāina Mekiko", MC: "Mikoakana", ML: "Morelo", NA: "Nayarita", NX: "Nuevo Leona", OA: "Oahaka", PU: "Puepela", QT: "Keretaro", QR: "Kintana Roo", SP: "San Lui Potosi", SI: "Sinaloa", SO: "Sonora", TB: "Tabako", TM: "Tamaulipa", TL: "Talakala", VZ: "Welakulu", YU: "Iukatana", ZA: "Sakatekasa", DR: "Lepupalika Dominika", HT: "Haiki", JM: "Iameka", BH: "Bahama", BZ: "Belize", GM: "Kuatemala", SV: "Ele Salavadoa", HN: "Honodula", NG: "Nikalakua", CR: "Koka Rika", PN: "Panama", AN: "ʻAnetigua a me Palabuda", BB: "Palabado", DM: "Dominika", GD: "Gerenada", KN: "Sana Kita a me Newi", LC: "Sana Lukia", VC: "Sana Winikena", TT: "Tininida a me Topako", EN: "ʻEnelani", SL: "Kokalani", WL: "Wale", NI: "ʻIlelani ʻĀkau", CW: "Konowala", IE: "ʻIlelani", IS: "ʻAiselani"
  },
  zh: {
    AB: "艾伯塔", AK: "阿拉斯加", AL: "亚拉巴马", AR: "阿肯色", AS: "美属萨摩亚", AZ: "亚利桑那", BC: "不列颠哥伦比亚", CA: "加利福尼亚",
    CO: "科罗拉多", CT: "康涅狄格", CU: "古巴", DC: "哥伦比亚特区", DE: "特拉华", FL: "佛罗里达", GA: "佐治亚", GL: "格陵兰",
    GU: "关岛和北马里亚纳群岛", HI: "夏威夷", IA: "艾奥瓦", ID: "爱达荷", IL: "伊利诺伊", IN: "印第安纳", JP: "日本",
    KP: "朝鲜", KR: "韩国", KS: "堪萨斯", KY: "肯塔基", LA: "路易斯安那", MA: "马萨诸塞", MB: "曼尼托巴",
    MD: "马里兰", ME: "缅因", MI: "密歇根", MN: "明尼苏达", MO: "密苏里", MS: "密西西比", MT: "蒙大拿", NB: "新不伦瑞克",
    NC: "北卡罗来纳", ND: "北达科他", NE: "内布拉斯加", NH: "新罕布什尔", NJ: "新泽西",
    NL: "纽芬兰与拉布拉多", NM: "新墨西哥", NS: "新斯科舍", NT: "北部地区", NV: "内华达", NY: "纽约",
    OH: "俄亥俄", OK: "俄克拉荷马", ON: "安大略", OR: "俄勒冈", PA: "宾夕法尼亚", PE: "爱德华王子岛", PH: "菲律宾",
    PR: "波多黎各和维尔京群岛", QC: "魁北克", RI: "罗得岛", SC: "南卡罗来纳", SD: "南达科他", SK: "萨斯喀彻温",
    TN: "田纳西", TX: "得克萨斯", UT: "犹他", VA: "弗吉尼亚", VE: "委内瑞拉", VT: "佛蒙特", WA: "华盛顿", WI: "威斯康星",
    WV: "西弗吉尼亚", WY: "怀俄明",
    AG: "阿瓜斯卡连特斯", BJ: "下加利福尼亚", BS: "南下加利福尼亚", CP: "坎佩切", CS: "恰帕斯", CH: "奇瓦瓦", CX: "墨西哥城", CF: "科阿韦拉", CL: "科利马", DG: "杜兰戈", GT: "瓜纳华托", GR: "格雷罗", HG: "伊达尔戈", JA: "哈利斯科", MX: "墨西哥州", MC: "米却肯", ML: "莫雷洛斯", NA: "纳亚里特", NX: "新莱昂", OA: "瓦哈卡", PU: "普埃布拉", QT: "克雷塔罗", QR: "金塔纳罗奥", SP: "圣路易斯波托西", SI: "锡那罗亚", SO: "索诺拉", TB: "塔巴斯科", TM: "塔毛利帕斯", TL: "特拉斯卡拉", VZ: "韦拉克鲁斯", YU: "尤卡坦", ZA: "萨卡特卡斯", DR: "多米尼加共和国", HT: "海地", JM: "牙买加", BH: "巴哈马", BZ: "伯利兹", GM: "危地马拉", SV: "萨尔瓦多", HN: "洪都拉斯", NG: "尼加拉瓜", CR: "哥斯达黎加", PN: "巴拿马", AN: "安提瓜和巴布达", BB: "巴巴多斯", DM: "多米尼克", GD: "格林纳达", KN: "圣基茨和尼维斯", LC: "圣卢西亚", VC: "圣文森特和格林纳丁斯", TT: "特立尼达和多巴哥", EN: "英格兰", SL: "苏格兰", WL: "威尔士", NI: "北爱尔兰", CW: "康沃尔", IE: "爱尔兰", IS: "冰岛"
  },
  py: {
    AB: "Ài bó tǎ", AK: "Ā lā sī jiā", AL: "Yà lā bā mǎ", AR: "Ā kěn sè", AS: "Měi shǔ sà mó yà", AZ: "Yà lì sāng nà",
    BC: "Bú liè diān gē lún bǐ yà", CA: "Jiā lì fú ní yà", CO: "Kē luó lā duō", CT: "Kāng niè dí gé", CU: "Gǔ bā",
    DC: "Gē lún bǐ yà tè qū", DE: "Tè lā huá", FL: "Fó luó lǐ dá", GA: "Zuǒ zhì yà", GL: "Gé líng lán",
    GU: "Guān dǎo hé běi mǎ lǐ yà nà qún dǎo", HI: "Xià wēi yí", IA: "Ài ào wǎ", ID: "Ài dá hé", IL: "Yī lì nuò yī",
    IN: "Yìn dì ān nà", JP: "Rì běn", KP: "Cháo xiān", KR: "Hán guó", KS: "Kān sà sī", KY: "Kěn tǎ jī",
    LA: "Lù yì sī ān nà", MA: "Mǎ sà zhū sāi", MB: "Màn ní tuō bā", MD: "Mǎ lǐ lán", ME: "Miǎn yīn", MI: "Mì xiē gēn",
    MN: "Míng ní sū dá", MO: "Mì sū lǐ", MS: "Mì xī xī bǐ", MT: "Méng dà ná", NB: "Xīn bù lún ruì kè",
    NC: "Běi kǎ luó lái nà", ND: "Běi dá kē tā", NE: "Nèi bù lā sī jiā", NH: "Xīn hǎn bù shén ěr", NJ: "Xīn zé xī",
    NL: "Niǔ fēn lán yǔ lā bù lā duō", NM: "Xīn mò xī gē", NS: "Xīn sī kē shè", NT: "Běi bù dì qū", NV: "Nèi huá dá",
    NY: "Niǔ yuē", OH: "É hài é", OK: "É kè lā hé mǎ", ON: "Ān dà lvè", OR: "É lè gāng", PA: "Bīn xī fǎ ní yà",
    PE: "Ài dé huá wáng zǐ dǎo", PH: "Fēi lǜ bīn", PR: "Bō duō lí gè hé wéi ěr jīng qún dǎo", QC: "Kuí běi kè",
    RI: "Luó dé dǎo", SC: "Nán kǎ luó lái nà", SD: "Nán dá kē tā", SK: "Sà sī kā chè wēn", TN: "Tián nà xī",
    TX: "Dé kè sà sī", UT: "Yóu tā", VA: "Fú jí ní yà", VE: "Wěi nèi ruì lā", VT: "Fó méng tè", WA: "Huá shèng dùn",
    WI: "Wēi sī kāng xīng", WV: "Xī fú jí ní yà", WY: "Huái é míng",
    AG: "Ā guā sī kǎ lián tè sī", BJ: "Xià jiā lì fú ní yà", BS: "Nán xià jiā lì fú ní yà", CP: "Kǎn pèi qiè", CS: "Qià pà sī", CH: "Qí wǎ wǎ", CX: "Mò xī gē chéng", CF: "Kē ā wéi lā", CL: "Kē lì mǎ", DG: "Dù lán gē", GT: "Guā nà huá tuō", GR: "Gé léi luó", HG: "Yī dá ěr gē", JA: "Hā lì sī kē", MX: "Mò xī gē zhōu", MC: "Mǐ què kěn", ML: "Mò léi luò sī", NA: "Nà yà lǐ tè", NX: "Xīn lái áng", OA: "Wǎ hā kǎ", PU: "Pǔ āi bù lā", QT: "Kè léi tǎ luó", QR: "Jīn tǎ nà luó ào", SP: "Shèng lù yì sī bō tuō xī", SI: "Xī nà luó yà", SO: "Suǒ nuò lā", TB: "Tǎ bā sī kē", TM: "Tǎ máo lì pà sī", TL: "Tè lā sī kǎ lā", VZ: "Wéi lā kè lǔ sī", YU: "Yóu kǎ tǎn", ZA: "Sà kǎ tè kǎ sī", DR: "Duō mǐ ní jiā gòng hé guó", HT: "Hǎi dì", JM: "Yá mǎi jiā", BH: "Bā hā mǎ", BZ: "Bó lì zī", GM: "Wēi dì mǎ lā", SV: "Sà ěr wǎ duō", HN: "Hóng dū lā sī", NG: "Ní jiā lā guā", CR: "Gē sī dá lí jiā", PN: "Bā ná mǎ", AN: "Ān tí guā hé bā bù dá", BB: "Bā bā duō sī", DM: "Duō mǐ ní kè", GD: "Gé lín nà dá", KN: "Shèng jī cí hé ní wéi sī", LC: "Shèng lú xī yà", VC: "Shèng wén sēn tè hé gé lín nà dīng sī", TT: "Tè lì ní dá hé duō bā gē", EN: "Yīng gé lán", SL: "Sū gé lán", WL: "Wēi ěr shì", NI: "Běi ài ěr lán", CW: "Kāng wò ěr", IE: "Ài ěr lán", IS: "Bīng dǎo"
  },
  pt: {
    AB: "Alberta", AK: "Alasca", AL: "Alabama", AR: "Arkansas", AS: "Samoa Americana", AZ: "Arizona",
    BC: "Colúmbia Britânica", CA: "Califórnia", CO: "Colorado", CT: "Connecticut", CU: "Cuba",
    DC: "Distrito de Colúmbia", DE: "Delaware", FL: "Flórida", GA: "Geórgia", GL: "Groenlândia",
    GU: "Guam e Ilhas Marianas do Norte", HI: "Havaí", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana",
    JP: "Japão", KP: "Coreia do Norte", KR: "Coreia do Sul", KS: "Kansas", KY: "Kentucky", LA: "Luisiana",
    MA: "Massachusetts", MB: "Manitoba", MD: "Maryland", ME: "Maine", MI: "Michigan", MN: "Minnesota", MO: "Missouri",
    MS: "Mississippi", MT: "Montana", NB: "Novo Brunswick", NC: "Carolina do Norte", ND: "Dakota do Norte",
    NE: "Nebraska", NH: "Nova Hampshire", NJ: "Nova Jérsia", NL: "Terra Nova e Labrador", NM: "Novo México",
    NS: "Nova Escócia", NT: "Territórios do Norte", NV: "Nevada", NY: "Nova Iorque", OH: "Ohio", OK: "Oklahoma",
    ON: "Ontário", OR: "Oregon", PA: "Pensilvânia", PE: "Ilha do Príncipe Eduardo", PH: "Filipinas",
    PR: "Porto Rico e Ilhas Virgens", QC: "Quebec", RI: "Rhode Island", SC: "Carolina do Sul", SD: "Dakota do Sul",
    SK: "Saskatchewan", TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virgínia", VE: "Venezuela", VT: "Vermont",
    WA: "Washington", WI: "Wisconsin", WV: "Virgínia Ocidental", WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Baixa Califórnia", BS: "Baixa Califórnia do Sul", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Cidade do México", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "Estado do México", MC: "Michoacán", ML: "Morelos", NA: "Nayarit", NX: "Nuevo León", OA: "Oaxaca", PU: "Puebla", QT: "Querétaro", QR: "Quintana Roo", SP: "San Luis Potosí", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatán", ZA: "Zacatecas", DR: "República Dominicana", HT: "Haiti", JM: "Jamaica", BH: "Bahamas", BZ: "Belize", GM: "Guatemala", SV: "El Salvador", HN: "Honduras", NG: "Nicarágua", CR: "Costa Rica", PN: "Panamá", AN: "Antígua e Barbuda", BB: "Barbados", DM: "Dominica", GD: "Granada", KN: "São Cristóvão e Névis", LC: "Santa Lúcia", VC: "São Vicente e Granadinas", TT: "Trinidad e Tobago", EN: "Inglaterra", SL: "Escócia", WL: "País de Gales", NI: "Irlanda do Norte", CW: "Cornualha", IE: "Irlanda", IS: "Islândia"
  },
  nl: {
    AB: "Alberta", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AS: "Amerikaans-Samoa", AZ: "Arizona",
    BC: "Brits-Columbia", CA: "Californië", CO: "Colorado", CT: "Connecticut", CU: "Cuba", DC: "District of Columbia",
    DE: "Delaware", FL: "Florida", GA: "Georgia", GL: "Groenland", GU: "Guam en de Noordelijke Marianen", HI: "Hawaï",
    IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana", JP: "Japan", KP: "Noord-Korea", KR: "Zuid-Korea",
    KS: "Kansas", KY: "Kentucky", LA: "Louisiana", MA: "Massachusetts", MB: "Manitoba", MD: "Maryland", ME: "Maine",
    MI: "Michigan", MN: "Minnesota", MO: "Missouri", MS: "Mississippi", MT: "Montana", NB: "New Brunswick",
    NC: "Noord-Carolina", ND: "Noord-Dakota", NE: "Nebraska", NH: "New Hampshire", NJ: "New Jersey",
    NL: "Newfoundland en Labrador", NM: "Nieuw-Mexico", NS: "Nova Scotia", NT: "Noordelijke territoria", NV: "Nevada",
    NY: "New York", OH: "Ohio", OK: "Oklahoma", ON: "Ontario", OR: "Oregon", PA: "Pennsylvanië",
    PE: "Prins Edwardeiland", PH: "Filipijnen", PR: "Puerto Rico en de Maagdeneilanden", QC: "Quebec",
    RI: "Rhode Island", SC: "Zuid-Carolina", SD: "Zuid-Dakota", SK: "Saskatchewan", TN: "Tennessee", TX: "Texas",
    UT: "Utah", VA: "Virginië", VE: "Venezuela", VT: "Vermont", WA: "Washington", WI: "Wisconsin", WV: "West-Virginië",
    WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Neder-Californië", BS: "Zuid-Neder-Californië", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Mexico-Stad", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "Mexico (staat)", MC: "Michoacán", ML: "Morelos", NA: "Nayarit", NX: "Nuevo León", OA: "Oaxaca", PU: "Puebla", QT: "Querétaro", QR: "Quintana Roo", SP: "San Luis Potosí", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatán", ZA: "Zacatecas", DR: "Dominicaanse Republiek", HT: "Haïti", JM: "Jamaica", BH: "Bahama's", BZ: "Belize", GM: "Guatemala", SV: "El Salvador", HN: "Honduras", NG: "Nicaragua", CR: "Costa Rica", PN: "Panama", AN: "Antigua en Barbuda", BB: "Barbados", DM: "Dominica", GD: "Grenada", KN: "Saint Kitts en Nevis", LC: "Saint Lucia", VC: "Saint Vincent en de Grenadines", TT: "Trinidad en Tobago", EN: "Engeland", SL: "Schotland", WL: "Wales", NI: "Noord-Ierland", CW: "Cornwall", IE: "Ierland", IS: "IJsland"
  },
  sco: {
    AB: "Alberta", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AS: "American Samoa", AZ: "Arizona",
    BC: "Breetish Columbia", CA: "Californie", CO: "Colorado", CT: "Connecticut", CU: "Cuba",
    DC: "District o Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia", GL: "Greenland",
    GU: "Guam an the Norlan Mariana Isles", HI: "Hawaii", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana",
    JP: "Japan", KP: "Norlan Korea", KR: "Sooth Korea", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
    MA: "Massachusetts", MB: "Manitoba", MD: "Maryland", ME: "Maine", MI: "Michigan", MN: "Minnesota", MO: "Missouri",
    MS: "Mississippi", MT: "Montana", NB: "New Brunswick", NC: "Norlan Carolina", ND: "Norlan Dakota", NE: "Nebraska",
    NH: "New Hampshire", NJ: "New Jersey", NL: "Newfoundland an Labrador", NM: "New Mexico", NS: "New Scotland",
    NT: "Norlan Territories", NV: "Nevada", NY: "New York", OH: "Ohio", OK: "Oklahoma", ON: "Ontario", OR: "Oregon",
    PA: "Pennsylvania", PE: "Prince Edward Island", PH: "The Philippines", PR: "Puerto Rico an the Virgin Isles",
    QC: "Quebec", RI: "Rhode Island", SC: "Sooth Carolina", SD: "Sooth Dakota", SK: "Saskatchewan", TN: "Tennessee",
    TX: "Texas", UT: "Utah", VA: "Virginia", VE: "Venezuela", VT: "Vermont", WA: "Washington", WI: "Wisconsin",
    WV: "Wast Virginia", WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Baja California", BS: "Baja California Sur", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Mexico Ceety", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "State o Mexico", MC: "Michoacan", ML: "Morelos", NA: "Nayarit", NX: "Nuevo Leon", OA: "Oaxaca", PU: "Puebla", QT: "Queretaro", QR: "Quintana Roo", SP: "San Luis Potosi", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatan", ZA: "Zacatecas", DR: "Dominican Republic", HT: "Haiti", JM: "Jamaica", BH: "The Bahamas", BZ: "Belize", GM: "Guatemala", SV: "El Salvador", HN: "Honduras", NG: "Nicaragua", CR: "Costa Rica", PN: "Panama", AN: "Antigua an Barbuda", BB: "Barbados", DM: "Dominica", GD: "Grenada", KN: "Saunt Kitts an Nevis", LC: "Saunt Lucia", VC: "Saunt Vincent an the Grenadines", TT: "Trinidad an Tobago", EN: "Ingland", SL: "Scotland", WL: "Wales", NI: "Northren Ireland", CW: "Cornwall", IE: "Ireland", IS: "Iceland"
  },
  chr: {
    AB: "ᎠᎵᏇᎵᏔ", AK: "ᎠᎳᏍᎧ", AL: "ᎠᎳᏆᎹ", AR: "ᎠᎵᎧᏂᏐ", AS: "ᎠᎺᎵᎧᏂ ᏌᎼᎠ", AZ: "ᎠᎵᏐᎾ", BC: "ᏈᎵᏘᏏ ᎪᎳᎻᏈᎠ", CA: "ᎧᎵᏬᎵᏂᏯ",
    CO: "ᎪᎶᎳᏙ", CT: "ᎪᏁᏘᎪᏘ", CU: "ᎩᏳᏆ", DC: "ᏗᏍᏟᎩᏘ ᎥᏩ ᎪᎳᎻᏈᎠ", DE: "ᏕᎳᏪᎵ", FL: "ᏬᎶᎵᏓ", GA: "ᏦᎵᏣ", GL: "ᎩᎵᏂᎳᏂᏗ",
    GU: "ᏆᎻ ᎠᎴ ᏧᏴᏢ ᎹᎵᎠᎾ ᎠᏱᎳᏂᏗ", HI: "ᎭᏩᏱ", IA: "ᎠᏱᎣᏩ", ID: "ᎠᏱᏓᎰ", IL: "ᎢᎵᏃᏱ", IN: "ᎢᏂᏗᎠᎾ", JP: "ᏣᏆᏂ", KP: "ᏧᏴᏢ ᎪᎵᎠ",
    KR: "ᏧᎦᎾᏮ ᎪᎵᎠ", KS: "ᎧᏂᏌᏍ", KY: "ᎨᏂᏔᎩ", LA: "ᎷᎢᏏᎠᎾ", MA: "ᎹᏌᏧᏎᏥ", MB: "ᎹᏂᏙᏆ", MD: "ᎺᎵᎳᏂᏗ", ME: "ᎺᏂ", MI: "ᎻᏏᎦᏂ",
    MN: "ᎻᏂᏐᏔ", MO: "ᎻᏑᎵ", MS: "ᎻᏏᏏᏈ", MT: "ᎹᏂᏔᎾ", NB: "ᎢᏤ ᏊᏂᏍᏫᎩ", NC: "ᏧᏴᏢ ᎧᎶᎳᏱᎾ", ND: "ᏧᏴᏢ ᏓᎪᏔ", NE: "ᏁᏇᎳᏍᎧ",
    NH: "ᎢᏤ ᎭᎻᏈᏌᎵ", NJ: "ᎢᏤ ᏤᎵᏏ", NL: "ᏂᏳᏩᎤᏂᏗᎳᏂᏗ ᎠᎴ ᎳᏇᎳᏙᎵ", NM: "ᎢᏤ ᎺᏏᎪ", NS: "ᏃᏩ ᏍᎪᏘᎠ", NT: "ᏧᏴᏢ ᏖᎵᏙᎵᏍ", NV: "ᏁᏩᏓ",
    NY: "ᎢᏤ ᏲᎵᎩ", OH: "ᎣᎭᏱᎣ", OK: "ᎣᎧᎳᎰᎹ", ON: "ᎠᏂᏖᎵᎣ", OR: "ᎣᎵᎦᏂ", PA: "ᏇᏂᏏᎵᏪᏂᏯ", PE: "ᏈᎵᏂᏍ ᎡᏓᏩᎵᏗ ᎠᏱᎳᏂᏗ", PH: "ᏫᎵᏈᏂᏍ",
    PR: "ᏇᎵᏙ ᎵᎪ ᎠᎴ ᏪᎵᏥᏂ ᎠᏱᎳᏂᏗᏍ", QC: "ᏈᏇᎩ", RI: "ᎶᏗ ᎠᏱᎳᏂᏗ", SC: "ᏧᎦᎾᏮ ᎧᎶᎳᏱᎾ", SD: "ᏧᎦᎾᏮ ᏓᎪᏔ", SK: "ᏌᏍᎧᏤᏩᏂ", TN: "ᏔᎾᏏ",
    TX: "ᏖᎧᏍ", UT: "ᏳᏔ", VA: "ᏪᎵᏥᏂᏯ", VE: "ᏪᏁᏑᏪᎳ", VT: "ᏪᎵᎼᏂᏘ", WA: "ᏩᏏᏂᏔᏂ", WI: "ᏫᏍᎧᏂᏏᏂ", WV: "ᏭᏕᎵᎬ ᏪᎵᏥᏂᏯ",
    WY: "ᏩᏱᎣᎻᏂ",
    AG: "ᎠᏆᏍᎧᎵᏰᏂᏖᏍ", BJ: "ᏆᏣ ᎧᎵᏬᏂᏯ", BS: "ᏧᎦᎾᏮ ᏆᏣ ᎧᎵᏬᏂᏯ", CP: "ᎧᎻᏇᏤ", CS: "ᏥᎠᏆᏍ", CH: "ᏥᏩᏩ", CX: "ᎺᏏᎪ ᎦᏚᎲ", CF: "ᎪᎠᏫᎳ", CL: "ᎪᎵᎹ", DG: "ᏚᎳᏂᎪ", GT: "ᏆᎾᏩᏙ", GR: "ᎨᎴᎶ", HG: "ᎢᏓᎵᎪ", JA: "ᏣᎵᏍᎪ", MX: "ᎺᏏᎪ ᎠᏰᎵ", MC: "ᎻᏦᎠᎧᏂ", ML: "ᎼᎴᎶᏍ", NA: "ᎾᏯᎵᏘ", NX: "ᎢᏤ ᎴᎣᏂ", OA: "ᎣᎠᏩᎧ", PU: "ᏋᏪᏩ", QT: "ᎨᎴᏔᎶ", QR: "ᎩᏂᏔᎾ Ꮇ", SP: "ᏌᏂ ᎷᏫᏍ ᏉᏙᏏ", SI: "ᏏᎾᎶᎠ", SO: "ᏐᏃᎳ", TB: "ᏔᏆᏍᎪ", TM: "ᏔᎹᎤᎵᏆᏍ", TL: "ᏝᏍᎧᎳ", VZ: "ᏪᎳᎫᎵᏍ", YU: "ᏳᎧᏔᏂ", ZA: "ᏌᎧᏖᎧᏍ", DR: "ᏙᎻᏂᎧ ᏍᎦᏚᎩ", HT: "ᎭᏱᏘ", JM: "ᏣᎺᎢᎧ", BH: "ᏆᎭᎹ", BZ: "ᏇᎵᏍ", GM: "ᏆᏖᎹᎳ", SV: "ᎡᎵ ᏌᎵᏩᏙᎵ", HN: "ᎰᏂᏚᎳᏍ", NG: "ᏂᎧᎳᏆ", CR: "ᎪᏍᏔ ᎵᎧ", PN: "ᏆᎾᎹ", AN: "ᎠᏂᏘᏆ ᎠᎴ ᏆᏊᏓ", BB: "ᏆᏇᏙᏍ", DM: "ᏙᎻᏂᎧ", GD: "ᎪᎴᎾᏓ", KN: "ᏎᏂᏘ ᎩᏘᏍ ᎠᎴ ᏁᏫᏍ", LC: "ᏎᏂᏘ ᎷᏏᎠ", VC: "ᏎᏂᏘ ᏫᏂᏎᏂᏘ", TT: "ᏟᏂᏓᏗ ᎠᎴ ᏙᏆᎪ", EN: "ᎩᎵᏏ", SL: "ᏍᎧᏔᎳᏂ", WL: "ᏪᎵᏍ", NI: "ᏧᏴᏢ ᎠᏯᎴᏂ", CW: "ᎪᏅᏩᎵ", IE: "ᎠᏯᎴᏂ", IS: "ᎢᏍᎳᏂ"
  },
  jam: {
    AB: "Alboerta", AK: "Alaska", AL: "Alabama", AR: "Aakansaa", AS: "Merikan Samowa", AZ: "Arizuona",
    BC: "British Kolombia", CA: "Kalifoernya", CO: "Kalarado", CT: "Kanetikat", CU: "Kyuuba", DC: "Distrik a Kolombia",
    DE: "Delawier", FL: "Flarida", GA: "Jorja", GL: "Griinlan", GU: "Guam an Naadan Mariana", HI: "Hawai", IA: "Aiowa",
    ID: "Aidaho", IL: "Ilinoy", IN: "Indyana", JP: "Japan", KP: "Naat Kuoria", KR: "Sout Kuoria", KS: "Kanzas",
    KY: "Kentoki", LA: "Luuwiziana", MA: "Masachusets", MB: "Manituoba", MD: "Merilant", ME: "Mien", MI: "Mishigan",
    MN: "Minesuota", MO: "Mizuuri", MS: "Misisipi", MT: "Mantana", NB: "Nyuu Brunswik", NC: "Naat Kyaralaina",
    ND: "Naat Dakuota", NE: "Nebraska", NH: "Nyuu Ampshier", NJ: "Nyuu Joerzi", NL: "Nyuufounlant an Labrado",
    NM: "Nyuu Meksiko", NS: "Nuova Skuosha", NT: "Naadan Teritori", NV: "Nevada", NY: "Nyuu Yaak", OH: "Ohayo",
    OK: "Oklahuoma", ON: "Ontierio", OR: "Arigan", PA: "Pensilvenia", PE: "Prins Edwad Ailant", PH: "Filipiin",
    PR: "Puoto Riiko an Vojin Ailant", QC: "Kebek", RI: "Ruod Ailant", SC: "Sout Kyaralaina", SD: "Sout Dakuota",
    SK: "Saskachuan", TN: "Tenesii", TX: "Teksas", UT: "Yuuta", VA: "Vojinya", VE: "Veneswelia", VT: "Voermant",
    WA: "Washintan", WI: "Wiskansin", WV: "Wes Vojinya", WY: "Waioming",
    AG: "Aguascalientes", BJ: "Baja Kalifoernya", BS: "Baja Kalifoernya Sout", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Meksiko Siti", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "Stiet a Meksiko", MC: "Michoacan", ML: "Morelos", NA: "Nayarit", NX: "Nuevo Leon", OA: "Oaxaca", PU: "Puebla", QT: "Queretaro", QR: "Quintana Roo", SP: "San Luis Potosi", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatan", ZA: "Zacatecas", DR: "Dominikan Ripoblik", HT: "Ayti", JM: "Jamieka", BH: "Di Bahama", BZ: "Beliiz", GM: "Guatemaala", SV: "El Salvadoor", HN: "Andyuuras", NG: "Nikaragua", CR: "Kosta Riika", PN: "Panamaa", AN: "Antiiga an Baabyuuda", BB: "Baabiedos", DM: "Daminika", GD: "Grenieda", KN: "Sint Kits an Niivis", LC: "Sint Luusha", VC: "Sint Vinsn an di Grenadiin", TT: "Trinidad an Tubiego", EN: "Ingglan", SL: "Skatlan", WL: "Wiels", NI: "Nort Airilan", CW: "Kaanwal", IE: "Airilan", IS: "Aislan"
  },
  gul: {
    AB: "Alberta", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AS: "American Samoa", AZ: "Arizona",
    BC: "British Columbia", CA: "California", CO: "Colorado", CT: "Connecticut", CU: "Cuba",
    DC: "De District ob Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia", GL: "Greenlan",
    GU: "Guam an de Nort Mariana Islan dem", HI: "Hawaii", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana",
    JP: "Japan", KP: "Nort Korea", KR: "Sout Korea", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
    MA: "Massachusetts", MB: "Manitoba", MD: "Maryland", ME: "Maine", MI: "Michigan", MN: "Minnesota", MO: "Missouri",
    MS: "Mississippi", MT: "Montana", NB: "Nyew Brunswick", NC: "Nort Carolina", ND: "Nort Dakota", NE: "Nebraska",
    NH: "Nyew Hampshire", NJ: "Nyew Jersey", NL: "Nyewfounlan an Labrador", NM: "Nyew Mexico", NS: "Nova Scotia",
    NT: "De Nort Territory dem", NV: "Nevada", NY: "Nyew York", OH: "Ohio", OK: "Oklahoma", ON: "Ontario",
    OR: "Oregon", PA: "Pennsylvania", PE: "Prince Edward Islan", PH: "De Philippines",
    PR: "Puerto Rico an de Virgin Islan dem", QC: "Quebec", RI: "Rhode Islan", SC: "Sout Carolina", SD: "Sout Dakota",
    SK: "Saskatchewan", TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virginia", VE: "Venezuela", VT: "Vermont",
    WA: "Washington", WI: "Wisconsin", WV: "Wes Virginia", WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Baja California", BS: "Baja California Sur", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Mexico City", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "State ob Mexico", MC: "Michoacan", ML: "Morelos", NA: "Nayarit", NX: "Nuevo Leon", OA: "Oaxaca", PU: "Puebla", QT: "Queretaro", QR: "Quintana Roo", SP: "San Luis Potosi", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatan", ZA: "Zacatecas", DR: "Dominican Republic", HT: "Haiti", JM: "Jamaica", BH: "De Bahamas", BZ: "Belize", GM: "Guatemala", SV: "El Salvador", HN: "Honduras", NG: "Nicaragua", CR: "Costa Rica", PN: "Panama", AN: "Antigua an Barbuda", BB: "Barbados", DM: "Dominica", GD: "Grenada", KN: "Saint Kitts an Nevis", LC: "Saint Lucia", VC: "Saint Vincent an de Grenadines", TT: "Trinidad an Tobago", EN: "England", SL: "Scotland", WL: "Wales", NI: "Nort Ireland", CW: "Cornwall", IE: "Ireland", IS: "Iceland"
  },
  aave: {
    AB: "Alberta", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AS: "American Samoa", AZ: "Arizona",
    BC: "British Columbia", CA: "California", CO: "Colorado", CT: "Connecticut", CU: "Cuba",
    DC: "District of Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia", GL: "Greenland",
    GU: "Guam & Northern Mariana Is.", HI: "Hawaii", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana",
    JP: "Japan", KP: "North Korea", KR: "South Korea", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
    MA: "Massachusetts", MB: "Manitoba", MD: "Maryland", ME: "Maine", MI: "Michigan", MN: "Minnesota", MO: "Missouri",
    MS: "Mississippi", MT: "Montana", NB: "New Brunswick", NC: "North Carolina", ND: "North Dakota", NE: "Nebraska",
    NH: "New Hampshire", NJ: "New Jersey", NL: "Newfoundland and Labrador", NM: "New Mexico", NS: "Nova Scotia",
    NT: "Northern Territories", NV: "Nevada", NY: "New York", OH: "Ohio", OK: "Oklahoma", ON: "Ontario", OR: "Oregon",
    PA: "Pennsylvania", PE: "Prince Edward Island", PH: "Philippines", PR: "Puerto Rico & Virgin Islands",
    QC: "Quebec", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", SK: "Saskatchewan", TN: "Tennessee",
    TX: "Texas", UT: "Utah", VA: "Virginia", VE: "Venezuela", VT: "Vermont", WA: "Washington", WI: "Wisconsin",
    WV: "West Virginia", WY: "Wyoming",
    AG: "Aguascalientes", BJ: "Baja California", BS: "Baja California Sur", CP: "Campeche", CS: "Chiapas", CH: "Chihuahua", CX: "Mexico City", CF: "Coahuila", CL: "Colima", DG: "Durango", GT: "Guanajuato", GR: "Guerrero", HG: "Hidalgo", JA: "Jalisco", MX: "State of Mexico", MC: "Michoacan", ML: "Morelos", NA: "Nayarit", NX: "Nuevo Leon", OA: "Oaxaca", PU: "Puebla", QT: "Queretaro", QR: "Quintana Roo", SP: "San Luis Potosi", SI: "Sinaloa", SO: "Sonora", TB: "Tabasco", TM: "Tamaulipas", TL: "Tlaxcala", VZ: "Veracruz", YU: "Yucatan", ZA: "Zacatecas", DR: "Dominican Republic", HT: "Haiti", JM: "Jamaica", BH: "The Bahamas", BZ: "Belize", GM: "Guatemala", SV: "El Salvador", HN: "Honduras", NG: "Nicaragua", CR: "Costa Rica", PN: "Panama", AN: "Antigua and Barbuda", BB: "Barbados", DM: "Dominica", GD: "Grenada", KN: "Saint Kitts and Nevis", LC: "Saint Lucia", VC: "Saint Vincent and the Grenadines", TT: "Trinidad and Tobago", EN: "England", SL: "Scotland", WL: "Wales", NI: "Northern Ireland", CW: "Cornwall", IE: "Ireland", IS: "Iceland"
  },
};

/** Every place's name in every language: the 3.5 places' own, then the world places' (English where none). */
export const PLACE_NAMES: Record<string, Record<string, string>> = (() => {
  const out: Record<string, Record<string, string>> = {};
  for (const [lang, names] of Object.entries(BASE_NAMES)) {
    const w = WORLD_NAMES[lang] ?? {};
    const all: Record<string, string> = { ...names };
    for (const p of WORLD_PLACES) all[p.id] = w[p.id] ?? p.name;
    out[lang] = all;
  }
  out.la = {};
  out.oe = {};
  for (const row of PLACES.trim().split("\n")) {
    const [id, la, oe] = row.split("|");
    out.la[id] = la;
    out.oe[id] = oe;
  }
  return out;
})();
