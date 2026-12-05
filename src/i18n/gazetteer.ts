// Names of counties, cities and towns. Well-known places have a real exonym; everything
// else is transliterated into the scripts that don't use the Latin alphabet. Latin goes
// through the inscription style. English is the name on the map.
import { lang, romanise, t, type Key, type Lang } from "./core.ts";

type Row = Partial<Record<Lang, string>>;

/** Full names, keyed by the English (or source) string exactly as stored. */
const EX: Record<string, Row> = {
  "New York": { es: "Nueva York", ru: "Нью-Йорк", he: "ניו יורק", la: "Novum Eboracum", oe: "Nīwe Eoforwīc", ko: "뉴욕", ja: "ニューヨーク", haw: "Nūioka", tl: "New York" },
  "Los Angeles": { es: "Los Ángeles", ru: "Лос-Анджелес", he: "לוס אנג'לס", la: "Angelopolis", ko: "로스앤젤레스", ja: "ロサンゼルス", haw: "Loa ʻAnakela" },
  Chicago: { ru: "Чикаго", he: "שיקגו", ko: "시카고", ja: "シカゴ", la: "Chicagia", haw: "Kikako" },
  Houston: { ru: "Хьюстон", he: "יוסטון", ko: "휴스턴", ja: "ヒューストン" },
  Phoenix: { ru: "Финикс", he: "פיניקס", ko: "피닉스", ja: "フェニックス" },
  Philadelphia: { es: "Filadelfia", fr: "Philadelphie", it: "Filadelfia", ru: "Филадельфия", he: "פילדלפיה", ko: "필라델피아", ja: "フィラデルフィア", la: "Philadelphia" },
  "San Antonio": { ru: "Сан-Антонио", he: "סן אנטוניו", ko: "샌안토니오", ja: "サンアントニオ" },
  "San Diego": { ru: "Сан-Диего", he: "סן דייגו", ko: "샌디에이고", ja: "サンディエゴ" },
  Dallas: { ru: "Даллас", he: "דאלאס", ko: "댈러스", ja: "ダラス" },
  "San Jose": { es: "San José", ru: "Сан-Хосе", he: "סן חוזה", ko: "새너제이", ja: "サンノゼ" },
  Austin: { ru: "Остин", he: "אוסטין", ko: "오스틴", ja: "オースティン" },
  Jacksonville: { ru: "Джэксонвилл", he: "ג'קסונוויל", ko: "잭슨빌", ja: "ジャクソンビル" },
  "Fort Worth": { ru: "Форт-Уэрт", ko: "포트워스", ja: "フォートワース" },
  Columbus: { ru: "Колумбус", he: "קולומבוס", ko: "콜럼버스", ja: "コロンバス" },
  Charlotte: { ru: "Шарлотт", ko: "샬럿", ja: "シャーロット" },
  Indianapolis: { ru: "Индианаполис", ko: "인디애나폴리스", ja: "インディアナポリス" },
  "San Francisco": { ru: "Сан-Франциско", he: "סן פרנסיסקו", ko: "샌프란시스코", ja: "サンフランシスコ", la: "Sanctus Franciscus", haw: "Kapalakiko" },
  Seattle: { ru: "Сиэтл", he: "סיאטל", ko: "시애틀", ja: "シアトル" },
  Denver: { ru: "Денвер", he: "דנוור", ko: "덴버", ja: "デンバー" },
  Washington: { ru: "Вашингтон", he: "וושינגטון", ko: "워싱턴", ja: "ワシントン", la: "Vasingtonia", haw: "Wakinekona" },
  Boston: { ru: "Бостон", he: "בוסטון", ko: "보스턴", ja: "ボストン", la: "Bostonia" },
  Nashville: { ru: "Нэшвилл", ko: "내슈빌", ja: "ナッシュビル" },
  Detroit: { fr: "Détroit", ru: "Детройт", he: "דטרויט", ko: "디트로이트", ja: "デトロイト" },
  "Oklahoma City": { ru: "Оклахома-Сити", ko: "오클라호마시티", ja: "オクラホマシティ" },
  Portland: { ru: "Портленд", ko: "포틀랜드", ja: "ポートランド" },
  "Las Vegas": { ru: "Лас-Вегас", he: "לאס וגאס", ko: "라스베이거스", ja: "ラスベガス" },
  Memphis: { ru: "Мемфис", ko: "멤피스", ja: "メンフィス" },
  Louisville: { ru: "Луисвилл", ko: "루이빌", ja: "ルイビル" },
  Baltimore: { ru: "Балтимор", he: "בולטימור", ko: "볼티모어", ja: "ボルチモア" },
  Milwaukee: { ru: "Милуоки", ko: "밀워키", ja: "ミルウォーキー" },
  Albuquerque: { ru: "Альбукерке", ko: "앨버커키", ja: "アルバカーキ" },
  Tucson: { ru: "Тусон", ko: "투손", ja: "ツーソン" },
  Fresno: { ru: "Фресно", ko: "프레즈노", ja: "フレズノ" },
  Sacramento: { ru: "Сакраменто", ko: "새크라멘토", ja: "サクラメント" },
  "Kansas City": { ru: "Канзас-Сити", ko: "캔자스시티", ja: "カンザスシティ" },
  Atlanta: { ru: "Атланта", he: "אטלנטה", ko: "애틀랜타", ja: "アトランタ" },
  Omaha: { ru: "Омаха", ko: "오마하", ja: "オマハ" },
  Raleigh: { ru: "Роли", ko: "롤리", ja: "ローリー" },
  Miami: { ru: "Майами", he: "מיאמי", ko: "마이애미", ja: "マイアミ" },
  Oakland: { ru: "Окленд", ko: "오클랜드", ja: "オークランド" },
  Minneapolis: { ru: "Миннеаполис", ko: "미니애폴리스", ja: "ミネアポリス" },
  Tulsa: { ru: "Талса", ko: "털사", ja: "タルサ" },
  Cleveland: { ru: "Кливленд", ko: "클리블랜드", ja: "クリーブランド" },
  Wichita: { ru: "Уичито", ko: "위치토", ja: "ウィチタ" },
  "New Orleans": { es: "Nueva Orleans", fr: "La Nouvelle-Orléans", ru: "Новый Орлеан", he: "ניו אורלינס", ko: "뉴올리언스", ja: "ニューオーリンズ", la: "Nova Aurelia" },
  Tampa: { ru: "Тампа", ko: "탬파", ja: "タンパ" },
  Honolulu: { ru: "Гонолулу", he: "הונולולו", ko: "호놀룰루", ja: "ホノルル" },
  Anchorage: { ru: "Анкоридж", ko: "앵커리지", ja: "アンカレッジ" },
  "St. Louis": { fr: "Saint-Louis", es: "San Luis", ru: "Сент-Луис", ko: "세인트루이스", ja: "セントルイス" },
  Pittsburgh: { ru: "Питтсбург", ko: "피츠버그", ja: "ピッツバーグ" },
  Cincinnati: { ru: "Цинциннати", ko: "신시내티", ja: "シンシナティ" },
  Newark: { ru: "Ньюарк", ko: "뉴어크", ja: "ニューアーク" },
  Buffalo: { ru: "Буффало", ko: "버펄로", ja: "バッファロー" },
  Orlando: { ru: "Орландо", ko: "올랜도", ja: "オーランド" },
  "Salt Lake City": { ru: "Солт-Лейк-Сити", ko: "솔트레이크시티", ja: "ソルトレイクシティ" },
  Toronto: { ru: "Торонто", he: "טורונטו", ko: "토론토", ja: "トロント", la: "Torontum" },
  Montreal: { ru: "Монреаль", he: "מונטריאול", ko: "몬트리올", ja: "モントリオール", la: "Mons Regius" },
  Montréal: { ru: "Монреаль", he: "מונטריאול", ko: "몬트리올", ja: "モントリオール", fr: "Montréal", la: "Mons Regius" },
  Vancouver: { ru: "Ванкувер", he: "ונקובר", ko: "밴쿠버", ja: "バンクーバー" },
  Calgary: { ru: "Калгари", he: "קלגרי", ko: "캘거리", ja: "カルガリー" },
  Ottawa: { ru: "Оттава", he: "אוטווה", ko: "오타와", ja: "オタワ" },
  Edmonton: { ru: "Эдмонтон", he: "אדמונטון", ko: "에드먼턴", ja: "エドモントン" },
  Winnipeg: { ru: "Виннипег", he: "ויניפג", ko: "위니펙", ja: "ウィニペグ" },
  Quebec: { fr: "Québec", es: "Quebec", ru: "Квебек", he: "קוויבק", ko: "퀘벡", ja: "ケベック" },
  Québec: { fr: "Québec", ru: "Квебек", he: "קוויבק", ko: "퀘벡", ja: "ケベック" },
  Hamilton: { ru: "Гамильтон", ko: "해밀턴", ja: "ハミルトン" },
  Halifax: { ru: "Галифакс", ko: "핼리팩스", ja: "ハリファックス" },
  Victoria: { ru: "Виктория", ko: "빅토리아", ja: "ビクトリア" },
  Tokyo: { es: "Tokio", de: "Tokio", ru: "Токио", he: "טוקיו", la: "Tokium", ko: "도쿄", ja: "東京都", haw: "Tokio", tl: "Tokyo" },
  Osaka: { ru: "Осака", he: "אוסקה", ko: "오사카", ja: "大阪府" },
  "Osaka Prefecture": { ru: "Осака", he: "אוסקה", ko: "오사카", ja: "大阪府", es: "Osaka" },
  Kyoto: { ru: "Киото", he: "קיוטו", ko: "교토", ja: "京都府" },
  "Kyoto Prefecture": { ru: "Киото", he: "קיוטו", ko: "교토", ja: "京都府" },
  Yokohama: { ru: "Иокогама", he: "יוקוהמה", ko: "요코하마", ja: "横浜" },
  Nagoya: { ru: "Нагоя", he: "נגויה", ko: "나고야", ja: "名古屋" },
  Sapporo: { ru: "Саппоро", he: "סאפורו", ko: "삿포로", ja: "札幌" },
  Fukuoka: { ru: "Фукуока", ko: "후쿠오카", ja: "福岡" },
  Kobe: { ru: "Кобе", ko: "고베", ja: "神戸" },
  Hiroshima: { ru: "Хиросима", he: "הירושימה", ko: "히로시마", ja: "広島" },
  Sendai: { ru: "Сендай", ko: "센다이", ja: "仙台" },
  Naha: { ru: "Наха", ko: "나하", ja: "那覇" },
  Hokkaido: { ru: "Хоккайдо", he: "הוקאידו", ko: "홋카이도", ja: "北海道" },
  Seoul: { es: "Seúl", fr: "Séoul", it: "Seul", de: "Seoul", ru: "Сеул", he: "סיאול", ko: "서울", ja: "ソウル", la: "Seulum" },
  Busan: { ru: "Пусан", he: "פוסאן", ko: "부산", ja: "釜山" },
  Incheon: { ru: "Инчхон", ko: "인천", ja: "仁川" },
  Daegu: { ru: "Тэгу", ko: "대구", ja: "大邱" },
  Daejeon: { ru: "Тэджон", ko: "대전", ja: "大田" },
  Gwangju: { ru: "Кванджу", ko: "광주", ja: "光州" },
  Ulsan: { ru: "Ульсан", ko: "울산", ja: "蔚山" },
  Sejong: { ru: "Седжон", ko: "세종", ja: "世宗" },
  Jeju: { ru: "Чеджу", ko: "제주", ja: "済州" },
  Gangwon: { ru: "Канвондо", ko: "강원도", ja: "江原道" },
  Gyeonggi: { ru: "Кёнгидо", ko: "경기도", ja: "京畿道" },
  "North Chungcheong": { ru: "Чхунчхон-Пукто", ko: "충청북도", ja: "忠清北道" },
  "South Chungcheong": { ru: "Чхунчхон-Намдо", ko: "충청남도", ja: "忠清南道" },
  "North Jeolla": { ru: "Чолла-Пукто", ko: "전라북도", ja: "全羅北道" },
  "South Jeolla": { ru: "Чолла-Намдо", ko: "전라남도", ja: "全羅南道" },
  "North Gyeongsang": { ru: "Кёнсан-Пукто", ko: "경상북도", ja: "慶尚北道" },
  "South Gyeongsang": { ru: "Кёнсан-Намдо", ko: "경상남도", ja: "慶尚南道" },
  Manila: { fr: "Manille", es: "Manila", ru: "Манила", he: "מנילה", ko: "마닐라", ja: "マニラ", tl: "Maynila", la: "Manilia" },
  Havana: { es: "La Habana", fr: "La Havane", de: "Havanna", it: "L'Avana", ru: "Гавана", he: "הוואנה", ko: "아바나", ja: "ハバナ", la: "Havanna" },
  "Pinar del Rio": { es: "Pinar del Río", ru: "Пинар-дель-Рио", ja: "ピナール・デル・リオ" },
  "Santiago de Cuba": { ru: "Сантьяго-де-Куба", ja: "サンティアーゴ・デ・クーバ" },
  Guantánamo: { ru: "Гуантанамо", ja: "グアンタナモ" },
  Caracas: { ru: "Каракас", he: "קראקס", ko: "카라카스", ja: "カラカス" },
  "Distrito Capital": { es: "Distrito Capital", ru: "Столичный округ", ja: "首都地区" },
  Nuuk: { ru: "Нуук", he: "נוק", ko: "누크", ja: "ヌーク" },
  "San Juan": { ru: "Сан-Хуан", he: "סן חואן", ko: "산후안", ja: "サンフアン" },
  NCR: { tl: "Kalakhang Maynila", es: "Gran Manila", fr: "Grand Manille", ru: "Столичный регион", ja: "首都圏", ko: "수도권" },
  "Ilocos Region": { tl: "Rehiyon ng Ilocos", ja: "イロコス地方" },
  "Cagayan Valley": { tl: "Lambak ng Cagayan", ja: "カガヤン渓谷" },
  "Central Luzon": { tl: "Gitnang Luzon", es: "Luzón Central", ja: "中部ルソン" },
  Calabarzon: { tl: "Calabarzon", ja: "カラバルソン" },
  "Bicol Region": { tl: "Rehiyon ng Bicol", ja: "ビコル地方" },
  "Western Visayas": { tl: "Kanlurang Visayas", ja: "西ビサヤ" },
  "Central Visayas": { tl: "Gitnang Visayas", ja: "中部ビサヤ" },
  "Eastern Visayas": { tl: "Silangang Visayas", ja: "東ビサヤ" },
  "Davao Region": { tl: "Rehiyon ng Davao", ja: "ダバオ地方" },
  Hagåtña: { es: "Agaña", ru: "Хагатна", ja: "ハガニア" },
  Saipan: { ru: "Сайпан", ja: "サイパン", ko: "사이판" },
  Guam: { es: "Guam", ru: "Гуам", he: "גואם", ko: "괌", ja: "グアム", la: "Guama" },
};

/** Japanese prefectures and the big cities, as they are actually written. */
const JA: Record<string, string> = {
  Hokkaido: "北海道", Aomori: "青森県", Iwate: "岩手県", Miyagi: "宮城県", Akita: "秋田県", Yamagata: "山形県", Fukushima: "福島県",
  Ibaraki: "茨城県", Tochigi: "栃木県", Gunma: "群馬県", Saitama: "埼玉県", Chiba: "千葉県", Tokyo: "東京都", Kanagawa: "神奈川県",
  Niigata: "新潟県", Toyama: "富山県", Ishikawa: "石川県", Fukui: "福井県", Yamanashi: "山梨県", Nagano: "長野県", Gifu: "岐阜県",
  Shizuoka: "静岡県", Aichi: "愛知県", Mie: "三重県", Shiga: "滋賀県", Kyoto: "京都府", Osaka: "大阪府", Hyogo: "兵庫県", Nara: "奈良県",
  Wakayama: "和歌山県", Tottori: "鳥取県", Shimane: "島根県", Okayama: "岡山県", Hiroshima: "広島県", Yamaguchi: "山口県",
  Tokushima: "徳島県", Kagawa: "香川県", Ehime: "愛媛県", Kochi: "高知県", Fukuoka: "福岡県", Saga: "佐賀県", Nagasaki: "長崎県",
  Kumamoto: "熊本県", Oita: "大分県", Miyazaki: "宮崎県", Kagoshima: "鹿児島県", Okinawa: "沖縄県",
  Yokohama: "横浜", Nagoya: "名古屋", Sapporo: "札幌", Kobe: "神戸", Sendai: "仙台", Kitakyushu: "北九州", Naha: "那覇", Kawasaki: "川崎",
};

const RU_CAP: Record<string, string> = { а: "А", б: "Б", в: "В", г: "Г", д: "Д", е: "Е", ё: "Ё", ж: "Ж", з: "З", и: "И", й: "Й", к: "К", л: "Л", м: "М", н: "Н", о: "О", п: "П", р: "Р", с: "С", т: "Т", у: "У", ф: "Ф", х: "Х", ц: "Ц", ч: "Ч", ш: "Ш", щ: "Щ", ъ: "Ъ", ы: "Ы", ь: "Ь", э: "Э", ю: "Ю", я: "Я" };

function toRu(s: string): string {
  const dig: [string, string][] = [["shch", "щ"], ["sch", "щ"], ["yo", "ё"], ["zh", "ж"], ["kh", "х"], ["ts", "ц"], ["ch", "ч"], ["sh", "ш"], ["yu", "ю"], ["ya", "я"], ["ye", "е"], ["th", "т"], ["ph", "ф"], ["qu", "кв"], ["ck", "к"], ["ee", "и"], ["oo", "у"]];
  let src = s.toLowerCase();
  let out = "";
  while (src.length) {
    let hit = "";
    for (const [a, b] of dig) if (src.startsWith(a)) { hit = b; src = src.slice(a.length); break; }
    if (!hit) {
      const c = src[0];
      src = src.slice(1);
      const one: Record<string, string> = { a: "а", b: "б", c: "к", d: "д", e: "е", f: "ф", g: "г", h: "х", i: "и", j: "дж", k: "к", l: "л", m: "м", n: "н", o: "о", p: "п", q: "к", r: "р", s: "с", t: "т", u: "у", v: "в", w: "в", x: "кс", y: "и", z: "з", "'": "ь", "’": "ь" };
      if (c === "c" && /^[eiy]/.test(src)) hit = "с";
      else if (c === "g" && /^[eiy]/.test(src)) hit = "дж";
      else if (c === "w" && !src) hit = "у";
      else hit = one[c] ?? c;
    }
    out += hit;
  }
  return out.replace(/(^|[\s\-'’./])(\S)/g, (m, a, b) => a + (RU_CAP[b] || b));
}

const HE_FIN: Record<string, string> = { כ: "ך", מ: "ם", נ: "ן", פ: "ף", צ: "ץ" };
function toHe(s: string): string {
  const dig: [string, string][] = [["sh", "ש"], ["ch", "צ'"], ["th", "ת"], ["ph", "פ"], ["kh", "ח"], ["ts", "צ"], ["oo", "ו"], ["ee", "י"]];
  let src = s.toLowerCase();
  let out = "";
  while (src.length) {
    let hit = "";
    for (const [a, b] of dig) if (src.startsWith(a)) { hit = b; src = src.slice(a.length); break; }
    if (!hit) {
      const c = src[0];
      src = src.slice(1);
      const one: Record<string, string> = { a: "א", b: "ב", c: "ק", d: "ד", e: "א", f: "פ", g: "ג", h: "ה", i: "י", j: "ג'", k: "ק", l: "ל", m: "מ", n: "נ", o: "ו", p: "פ", q: "ק", r: "ר", s: "ס", t: "ט", u: "ו", v: "ב", w: "ו", x: "קס", y: "י", z: "ז" };
      if (c === "c" && /^[eiy]/.test(src)) hit = "ס";
      else hit = one[c] ?? (/[a-z]/.test(c) ? "" : c);
    }
    out += hit;
  }
  return out.replace(/([כמנפצ])(?=\s|$|[.,])/g, (ch) => HE_FIN[ch] || ch);
}

const H_INI = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const H_MED = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const H_FIN = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
function hangul(ini: string, med: string, fin = ""): string {
  const i = [...H_INI].indexOf(ini);
  const m = [...H_MED].indexOf(med);
  const f = H_FIN.indexOf(fin);
  if (i < 0 || m < 0 || f < 0) return ini + med + fin;
  return String.fromCharCode(0xac00 + (i * 21 + m) * 28 + f);
}
function toKo(s: string): string {
  const vowels: [string, string][] = [["yae", "ㅒ"], ["yeo", "ㅕ"], ["wae", "ㅙ"], ["ya", "ㅑ"], ["ye", "ㅖ"], ["yo", "ㅛ"], ["yu", "ㅠ"], ["wa", "ㅘ"], ["wo", "ㅝ"], ["wi", "ㅟ"], ["we", "ㅞ"], ["oe", "ㅚ"], ["ae", "ㅐ"], ["eo", "ㅓ"], ["eu", "ㅡ"], ["ui", "ㅢ"], ["a", "ㅏ"], ["e", "ㅔ"], ["i", "ㅣ"], ["o", "ㅗ"], ["u", "ㅜ"]];
  const cons: [string, string][] = [["ng", "ㅇ"], ["ch", "ㅊ"], ["kk", "ㄲ"], ["tt", "ㄸ"], ["pp", "ㅃ"], ["ss", "ㅆ"], ["k", "ㅋ"], ["g", "ㄱ"], ["n", "ㄴ"], ["d", "ㄷ"], ["t", "ㅌ"], ["r", "ㄹ"], ["l", "ㄹ"], ["m", "ㅁ"], ["b", "ㅂ"], ["p", "ㅍ"], ["s", "ㅅ"], ["j", "ㅈ"], ["h", "ㅎ"], ["c", "ㅋ"]];
  let src = s.toLowerCase().replace(/[^a-z\s\-']/g, " ");
  let out = "";
  const take = (table: [string, string][]) => {
    for (const [a, b] of table) if (src.startsWith(a)) { src = src.slice(a.length); return b; }
    return "";
  };
  while (src.length) {
    const c = src[0];
    if (c === " " || c === "-" || c === "'") { out += c === " " ? " " : c; src = src.slice(1); continue; }
    const ini = take(cons) || "ㅇ";
    const med = take(vowels) || "ㅡ";
    let fin = "";
    // a following consonant is a final only when another vowel doesn't need it
    const saved = src;
    const nxt = take(cons);
    if (nxt) {
      const vow = vowels.some(([a]) => src.startsWith(a));
      if (vow || !src.length) { src = saved; }
      else fin = nxt.length === 1 ? nxt : "";
      if (!fin) src = saved;
    }
    out += hangul(ini, med, fin);
  }
  return out.replace(/\s+/g, " ").trim();
}

const KANA: [string, string][] = [
  ["kya", "キャ"], ["kyu", "キュ"], ["kyo", "キョ"], ["sha", "シャ"], ["shu", "シュ"], ["sho", "ショ"], ["cha", "チャ"], ["chu", "チュ"], ["cho", "チョ"],
  ["nya", "ニャ"], ["nyu", "ニュ"], ["nyo", "ニョ"], ["hya", "ヒャ"], ["hyu", "ヒュ"], ["hyo", "ヒョ"], ["mya", "ミャ"], ["myu", "ミュ"], ["myo", "ミョ"],
  ["rya", "リャ"], ["ryu", "リュ"], ["ryo", "リョ"], ["gya", "ギャ"], ["gyu", "ギュ"], ["gyo", "ギョ"], ["ja", "ジャ"], ["ju", "ジュ"], ["jo", "ジョ"],
  ["tsu", "ツ"], ["chi", "チ"], ["shi", "シ"], ["fu", "フ"],
  ["ka", "カ"], ["ki", "キ"], ["ku", "ク"], ["ke", "ケ"], ["ko", "コ"], ["ga", "ガ"], ["gi", "ギ"], ["gu", "グ"], ["ge", "ゲ"], ["go", "ゴ"],
  ["sa", "サ"], ["si", "シ"], ["su", "ス"], ["se", "セ"], ["so", "ソ"], ["za", "ザ"], ["zi", "ジ"], ["zu", "ズ"], ["ze", "ゼ"], ["zo", "ゾ"],
  ["ta", "タ"], ["ti", "チ"], ["tu", "ツ"], ["te", "テ"], ["to", "ト"], ["da", "ダ"], ["di", "ディ"], ["du", "ドゥ"], ["de", "デ"], ["do", "ド"],
  ["na", "ナ"], ["ni", "ニ"], ["nu", "ヌ"], ["ne", "ネ"], ["no", "ノ"], ["ha", "ハ"], ["hi", "ヒ"], ["hu", "フ"], ["he", "ヘ"], ["ho", "ホ"],
  ["ba", "バ"], ["bi", "ビ"], ["bu", "ブ"], ["be", "ベ"], ["bo", "ボ"], ["pa", "パ"], ["pi", "ピ"], ["pu", "プ"], ["pe", "ペ"], ["po", "ポ"],
  ["ma", "マ"], ["mi", "ミ"], ["mu", "ム"], ["me", "メ"], ["mo", "モ"], ["ya", "ヤ"], ["yu", "ユ"], ["yo", "ヨ"],
  ["ra", "ラ"], ["ri", "リ"], ["ru", "ル"], ["re", "レ"], ["ro", "ロ"], ["wa", "ワ"], ["wo", "ウォ"],
  ["a", "ア"], ["i", "イ"], ["u", "ウ"], ["e", "エ"], ["o", "オ"], ["n", "ン"],
];
function toJa(s: string): string {
  if (JA[s]) return JA[s];
  return toJaRaw(s);
}
function toJaRaw(s: string): string {
  let src = s.toLowerCase();
  let out = "";
  while (src.length) {
    if (/\s|-/.test(src[0])) { out += "・"; src = src.slice(1); continue; }
    if (src.length >= 2 && src[0] === src[1] && /[bcdfghjklmpqrstvz]/.test(src[0])) { out += "ッ"; src = src.slice(1); continue; }
    let hit = "";
    for (const [a, b] of KANA) if (src.startsWith(a)) { hit = b; src = src.slice(a.length); break; }
    if (hit) out += hit;
    else src = src.slice(1);
  }
  return out;
}

function toHaw(s: string): string {
  const map: Record<string, string> = { b: "p", c: "k", d: "k", f: "p", g: "k", j: "i", k: "k", l: "l", m: "m", n: "n", p: "p", q: "k", r: "l", s: "k", t: "k", v: "w", w: "w", x: "k", z: "k", h: "h" };
  let out = "";
  let prevCons = false;
  for (const ch of s) {
    const c = ch.toLowerCase();
    if ("aeiouāēīōū".includes(c)) { out += c; prevCons = false; continue; }
    if (c === " " || c === "-" || c === "'") { out += c === " " ? " " : "-"; prevCons = false; continue; }
    const k = map[c];
    if (!k) continue;
    if (prevCons) out += "a";
    out += k;
    prevCons = true;
  }
  if (prevCons) out += "a";
  return out.replace(/(^|[\s-])(\S)/g, (m, a, b) => a + b.toUpperCase());
}

function toOe(s: string): string {
  return s
    .replace(/th/gi, (m) => (m[0] === "T" ? "Þ" : "þ"))
    .replace(/sh/gi, "sc")
    .replace(/ph/gi, "f")
    .replace(/qu/gi, "cw")
    .replace(/v/g, "f").replace(/V/g, "F")
    .replace(/k/g, "c").replace(/K/g, "C")
    .replace(/j/g, "g").replace(/J/g, "G");
}

const SUFFIX: [string, Key][] = [
  [" Prefecture", "gm.prefecture"],
  [" Province", "gm.province"],
  [" Region", "gm.regionOf"],
];

function baseOf(name: string, id: Lang): string {
  return EX[name]?.[id] || (id === "ja" ? JA[name] : "") || "";
}

/** A county, city or town, in the language being shown. */
export function featureName(raw: string): string {
  const name = raw.trim();
  if (!name) return name;
  const id = lang().id;
  if (id === "en") return name;
  const direct = baseOf(name, id);
  if (direct) return id === "la" ? romanise(direct) : direct;
  for (const [suf, key] of SUFFIX) {
    if (!name.endsWith(suf)) continue;
    const base = name.slice(0, -suf.length);
    const known = baseOf(base, id);
    if (known && (id === "ja" || id === "ko")) return known;
    const word = known || spell(base, id);
    return t(key, { name: word });
  }
  const spelled = spell(name, id);
  return id === "la" ? romanise(spelled) : spelled;
}

function spell(name: string, id: Lang): string {
  const known = baseOf(name, id);
  if (known) return known;
  if (id === "ru") return toRu(name);
  if (id === "he") return toHe(name);
  if (id === "ko") return toKo(name);
  if (id === "ja") return toJa(name);
  if (id === "haw") return toHaw(name);
  if (id === "oe") return toOe(name);
  return name;
}
