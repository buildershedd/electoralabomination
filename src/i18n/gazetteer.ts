// Names of counties, cities and towns. Well-known places have a real exonym; everything
// else is transliterated into the scripts that don't use the Latin alphabet. Latin goes
// through the inscription style. English is the name on the map.
import { latinInscription, romanise, t, textLang, type Key, type Lang, type ReadAs } from "./core.ts";
import { describeName, latinise, oeName } from "./descnames.ts";
import { ADAPTED, accented, saintName } from "./adapted.ts";

type Row = Partial<Record<Lang, string>>;

/** Full names, keyed by the English (or source) string exactly as stored. */
const EX: Record<string, Row> = {
  "New York": { es: "Nueva York", ru: "Нью-Йо́рк", he: "ניו יורק", la: "Novum Eboracum", oe: "Nīwe Eoforwīc", ko: "뉴욕", ja: "ニューヨーク", haw: "Nūioka", tl: "New York" },
  "Los Angeles": { es: "Los Ángeles", ru: "Лос-А́нджелес", he: "לוס אנג'לס", la: "Angelopolis", ko: "로스앤젤레스", ja: "ロサンゼルス", haw: "Loa ʻAnakela" },
  Chicago: { ru: "Чика́го", he: "שיקגו", ko: "시카고", ja: "シカゴ", la: "Chicagia", haw: "Kikako" },
  Houston: { ru: "Хью́стон", he: "יוסטון", ko: "휴스턴", ja: "ヒューストン" },
  Phoenix: { ru: "Фи́никс", he: "פיניקס", ko: "피닉스", ja: "フェニックス" },
  Philadelphia: { es: "Filadelfia", fr: "Philadelphie", it: "Filadelfia", ru: "Филаде́льфия", he: "פילדלפיה", ko: "필라델피아", ja: "フィラデルフィア", la: "Philadelphia" },
  "San Antonio": { ru: "Сан-Анто́нио", he: "סן אנטוניו", ko: "샌안토니오", ja: "サンアントニオ" },
  "San Diego": { ru: "Сан-Дие́го", he: "סן דייגו", ko: "샌디에이고", ja: "サンディエゴ" },
  Dallas: { ru: "Да́ллас", he: "דאלאס", ko: "댈러스", ja: "ダラス" },
  "San Jose": { es: "San José", ru: "Сан-Хосе́", he: "סן חוזה", ko: "새너제이", ja: "サンノゼ" },
  Austin: { ru: "О́стин", he: "אוסטין", ko: "오스틴", ja: "オースティン" },
  Jacksonville: { ru: "Джэксонви́лл", he: "ג'קסונוויל", ko: "잭슨빌", ja: "ジャクソンビル" },
  "Fort Worth": { ru: "Форт-Уэ́рт", ko: "포트워스", ja: "フォートワース" },
  Columbus: { ru: "Колу́мбус", he: "קולומבוס", ko: "콜럼버스", ja: "コロンバス" },
  Charlotte: { ru: "Ша́рлотт", ko: "샬럿", ja: "シャーロット" },
  Indianapolis: { ru: "Индиана́полис", ko: "인디애나폴리스", ja: "インディアナポリス" },
  "San Francisco": { ru: "Сан-Франци́ско", he: "סן פרנסיסקו", ko: "샌프란시스코", ja: "サンフランシスコ", la: "Sanctus Franciscus", haw: "Kapalakiko" },
  Seattle: { ru: "Сиэ́тл", he: "סיאטל", ko: "시애틀", ja: "シアトル" },
  Denver: { ru: "Де́нвер", he: "דנוור", ko: "덴버", ja: "デンバー" },
  Washington: { ru: "Вашингто́н", he: "וושינגטון", ko: "워싱턴", ja: "ワシントン", la: "Vasingtonia", haw: "Wakinekona" },
  Boston: { ru: "Бо́стон", he: "בוסטון", ko: "보스턴", ja: "ボストン", la: "Bostonia" },
  Nashville: { ru: "Нэ́швилл", ko: "내슈빌", ja: "ナッシュビル" },
  Detroit: { fr: "Détroit", ru: "Детро́йт", he: "דטרויט", ko: "디트로이트", ja: "デトロイト" },
  "Oklahoma City": { ru: "Оклахо́ма-Си́ти", ko: "오클라호마시티", ja: "オクラホマシティ" },
  Portland: { ru: "По́ртленд", ko: "포틀랜드", ja: "ポートランド" },
  "Las Vegas": { ru: "Лас-Ве́гас", he: "לאס וגאס", ko: "라스베이거스", ja: "ラスベガス" },
  Memphis: { ru: "Ме́мфис", ko: "멤피스", ja: "メンフィス" },
  Louisville: { ru: "Лу́исвилл", ko: "루이빌", ja: "ルイビル" },
  Baltimore: { ru: "Балтимо́р", he: "בולטימור", ko: "볼티모어", ja: "ボルチモア" },
  Milwaukee: { ru: "Милуо́ки", ko: "밀워키", ja: "ミルウォーキー" },
  Albuquerque: { ru: "Альбуке́рке", ko: "앨버커키", ja: "アルバカーキ" },
  Tucson: { ru: "Тусо́н", ko: "투손", ja: "ツーソン" },
  Fresno: { ru: "Фре́сно", ko: "프레즈노", ja: "フレズノ" },
  Sacramento: { ru: "Сакраме́нто", ko: "새크라멘토", ja: "サクラメント" },
  "Kansas City": { ru: "Ка́нзас-Си́ти", ko: "캔자스시티", ja: "カンザスシティ" },
  Atlanta: { ru: "Атла́нта", he: "אטלנטה", ko: "애틀랜타", ja: "アトランタ" },
  Omaha: { ru: "Ома́ха", ko: "오마하", ja: "オマハ" },
  Raleigh: { ru: "Ро́ли", ko: "롤리", ja: "ローリー" },
  Miami: { ru: "Майа́ми", he: "מיאמי", ko: "마이애미", ja: "マイアミ" },
  Oakland: { ru: "О́кленд", ko: "오클랜드", ja: "オークランド" },
  Minneapolis: { ru: "Миннеа́полис", ko: "미니애폴리스", ja: "ミネアポリス" },
  Tulsa: { ru: "Та́лса", ko: "털사", ja: "タルサ" },
  Cleveland: { ru: "Кли́вленд", ko: "클리블랜드", ja: "クリーブランド" },
  Wichita: { ru: "Уичи́то", ko: "위치토", ja: "ウィチタ" },
  "New Orleans": { es: "Nueva Orleans", fr: "La Nouvelle-Orléans", ru: "Но́вый Орлеа́н", he: "ניו אורלינס", ko: "뉴올리언스", ja: "ニューオーリンズ", la: "Nova Aurelia" },
  Tampa: { ru: "Та́мпа", ko: "탬파", ja: "タンパ" },
  Honolulu: { ru: "Гонолу́лу", he: "הונולולו", ko: "호놀룰루", ja: "ホノルル" },
  Anchorage: { ru: "Анко́ридж", ko: "앵커리지", ja: "アンカレッジ" },
  "St. Louis": { fr: "Saint-Louis", es: "San Luis", de: "St. Louis", nl: "St. Louis", it: "Saint Louis", pt: "Saint Louis", la: "Fanum Sancti Ludovici", oe: "Sanct Hlūdwīg", ru: "Сент-Лу́ис", ko: "세인트루이스", ja: "セントルイス" },
  Pittsburgh: { ru: "Питтсбу́рг", ko: "피츠버그", ja: "ピッツバーグ" },
  Cincinnati: { ru: "Цинцинна́ти", ko: "신시내티", ja: "シンシナティ" },
  Newark: { ru: "Ньюа́рк", ko: "뉴어크", ja: "ニューアーク" },
  Buffalo: { ru: "Бу́ффало", ko: "버펄로", ja: "バッファロー" },
  Orlando: { ru: "Орла́ндо", ko: "올랜도", ja: "オーランド" },
  "Salt Lake City": { ru: "Солт-Ле́йк-Си́ти", ko: "솔트레이크시티", ja: "ソルトレイクシティ" },
  Toronto: { ru: "Торо́нто", he: "טורונטו", ko: "토론토", ja: "トロント", la: "Torontum" },
  Montreal: { ru: "Монреа́ль", he: "מונטריאול", ko: "몬트리올", ja: "モントリオール", la: "Mons Regius" },
  Montréal: { ru: "Монреа́ль", he: "מונטריאול", ko: "몬트리올", ja: "モントリオール", fr: "Montréal", la: "Mons Regius" },
  Vancouver: { ru: "Ванку́вер", he: "ונקובר", ko: "밴쿠버", ja: "バンクーバー" },
  Calgary: { ru: "Ка́лгари", he: "קלגרי", ko: "캘거리", ja: "カルガリー" },
  Ottawa: { ru: "Отта́ва", he: "אוטווה", ko: "오타와", ja: "オタワ" },
  Edmonton: { ru: "Эдмонто́н", he: "אדמונטון", ko: "에드먼턴", ja: "エドモントン" },
  Winnipeg: { ru: "Виннипе́г", he: "ויניפג", ko: "위니펙", ja: "ウィニペグ" },
  Quebec: { fr: "Québec", es: "Quebec", ru: "Квебе́к", he: "קוויבק", ko: "퀘벡", ja: "ケベック" },
  Québec: { fr: "Québec", ru: "Квебе́к", he: "קוויבק", ko: "퀘벡", ja: "ケベック" },
  Hamilton: { ru: "Гами́льтон", ko: "해밀턴", ja: "ハミルトン" },
  Halifax: { ru: "Га́лифакс", ko: "핼리팩스", ja: "ハリファックス" },
  Victoria: { ru: "Викто́рия", ko: "빅토리아", ja: "ビクトリア" },
  Tokyo: { es: "Tokio", de: "Tokio", ru: "То́кио", he: "טוקיו", la: "Tokium", ko: "도쿄", ja: "東京都", haw: "Tokio", tl: "Tokyo" },
  Osaka: { ru: "О́сака", he: "אוסקה", ko: "오사카", ja: "大阪府" },
  "Osaka Prefecture": { ru: "О́сака", he: "אוסקה", ko: "오사카", ja: "大阪府", es: "Osaka" },
  Kyoto: { ru: "Кио́то", he: "קיוטו", ko: "교토", ja: "京都府" },
  "Kyoto Prefecture": { ru: "Кио́то", he: "קיוטו", ko: "교토", ja: "京都府" },
  Yokohama: { ru: "Иокога́ма", he: "יוקוהמה", ko: "요코하마", ja: "横浜" },
  Nagoya: { ru: "Наго́я", he: "נגויה", ko: "나고야", ja: "名古屋" },
  Sapporo: { ru: "Саппо́ро", he: "סאפורו", ko: "삿포로", ja: "札幌" },
  Fukuoka: { ru: "Фукуо́ка", ko: "후쿠오카", ja: "福岡" },
  Kobe: { ru: "Ко́бе", ko: "고베", ja: "神戸" },
  Hiroshima: { ru: "Хироси́ма", he: "הירושימה", ko: "히로시마", ja: "広島" },
  Sendai: { ru: "Сенда́й", ko: "센다이", ja: "仙台" },
  Naha: { ru: "На́ха", ko: "나하", ja: "那覇" },
  Hokkaido: { ru: "Хокка́йдо", he: "הוקאידו", ko: "홋카이도", ja: "北海道" },
  Seoul: { es: "Seúl", fr: "Séoul", it: "Seul", de: "Seoul", ru: "Сеу́л", he: "סיאול", ko: "서울", ja: "ソウル", la: "Seulum" },
  Busan: { ru: "Пуса́н", he: "פוסאן", ko: "부산", ja: "釜山" },
  Incheon: { ru: "Инчхо́н", ko: "인천", ja: "仁川" },
  Daegu: { ru: "Тэ́гу", ko: "대구", ja: "大邱" },
  Daejeon: { ru: "Тэджо́н", ko: "대전", ja: "大田" },
  Gwangju: { ru: "Кванджу́", ko: "광주", ja: "光州" },
  Ulsan: { ru: "Ульса́н", ko: "울산", ja: "蔚山" },
  Sejong: { ru: "Седжо́н", ko: "세종", ja: "世宗" },
  Jeju: { ru: "Чеджу́", ko: "제주", ja: "済州" },
  Gangwon: { ru: "Канво́ндо", ko: "강원도", ja: "江原道" },
  Gyeonggi: { ru: "Кёнгидо́", ko: "경기도", ja: "京畿道" },
  "North Chungcheong": { ru: "Чхунчхо́н-Пукто́", ko: "충청북도", ja: "忠清北道" },
  "South Chungcheong": { ru: "Чхунчхо́н-Намдо́", ko: "충청남도", ja: "忠清南道" },
  "North Jeolla": { ru: "Чо́лла-Пукто́", ko: "전라북도", ja: "全羅北道" },
  "South Jeolla": { ru: "Чо́лла-Намдо́", ko: "전라남도", ja: "全羅南道" },
  "North Gyeongsang": { ru: "Кёнса́н-Пукто́", ko: "경상북도", ja: "慶尚北道" },
  "South Gyeongsang": { ru: "Кёнса́н-Намдо́", ko: "경상남도", ja: "慶尚南道" },
  Manila: { fr: "Manille", es: "Manila", ru: "Мани́ла", he: "מנילה", ko: "마닐라", ja: "マニラ", tl: "Maynila", la: "Manilia" },
  Havana: { es: "La Habana", fr: "La Havane", de: "Havanna", it: "L'Avana", ru: "Гава́на", he: "הוואנה", ko: "아바나", ja: "ハバナ", la: "Havanna" },
  "Pinar del Rio": { es: "Pinar del Río", ru: "Пина́р-дель-Ри́о", ja: "ピナール・デル・リオ" },
  "Santiago de Cuba": { ru: "Сантья́го-де-Ку́ба", ja: "サンティアーゴ・デ・クーバ" },
  Guantánamo: { ru: "Гуанта́намо", ja: "グアンタナモ" },
  Caracas: { ru: "Кара́кас", he: "קראקס", ko: "카라카스", ja: "カラカス" },
  "Distrito Capital": { es: "Distrito Capital", ru: "Столи́чный о́круг", ja: "首都地区" },
  Nuuk: { ru: "Нуу́к", he: "נוק", ko: "누크", ja: "ヌーク" },
  "San Juan": { ru: "Сан-Хуа́н", he: "סן חואן", ko: "산후안", ja: "サンフアン" },
  NCR: { tl: "Kalakhang Maynila", es: "Gran Manila", fr: "Grand Manille", ru: "Столи́чный регио́н", ja: "首都圏", ko: "수도권" },
  "Ilocos Region": { tl: "Rehiyon ng Ilocos", ja: "イロコス地方" },
  "Cagayan Valley": { tl: "Lambak ng Cagayan", ja: "カガヤン渓谷" },
  "Central Luzon": { tl: "Gitnang Luzon", es: "Luzón Central", ja: "中部ルソン" },
  Calabarzon: { tl: "Calabarzon", ja: "カラバルソン" },
  "Bicol Region": { tl: "Rehiyon ng Bicol", ja: "ビコル地方" },
  "Western Visayas": { tl: "Kanlurang Visayas", ja: "西ビサヤ" },
  "Central Visayas": { tl: "Gitnang Visayas", ja: "中部ビサヤ" },
  "Eastern Visayas": { tl: "Silangang Visayas", ja: "東ビサヤ" },
  "Davao Region": { tl: "Rehiyon ng Davao", ja: "ダバオ地方" },
  Hagåtña: { es: "Agaña", ru: "Хага́тна", ja: "ハガニア" },
  Saipan: { ru: "Сайпа́н", ja: "サイパン", ko: "사이판" },
  Guam: { es: "Guam", ru: "Гуа́м", he: "גואם", ko: "괌", ja: "グアム", la: "Guama" },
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

/** Mandarin exonyms. Unknown places stay in their source spelling, the way the Latin-script languages do. */
const ZH: Record<string, string> = {
  "New York": "纽约", "Los Angeles": "洛杉矶", Chicago: "芝加哥", Houston: "休斯敦", Phoenix: "菲尼克斯", Philadelphia: "费城",
  "San Antonio": "圣安东尼奥", "San Diego": "圣迭戈", Dallas: "达拉斯", "San Jose": "圣何塞", Austin: "奥斯汀", Jacksonville: "杰克逊维尔",
  "Fort Worth": "沃思堡", Columbus: "哥伦布", Charlotte: "夏洛特", Indianapolis: "印第安纳波利斯", "San Francisco": "旧金山", Seattle: "西雅图",
  Denver: "丹佛", Washington: "华盛顿", Boston: "波士顿", Nashville: "纳什维尔", Detroit: "底特律", "Oklahoma City": "俄克拉荷马城", Portland: "波特兰",
  "Las Vegas": "拉斯维加斯", Memphis: "孟菲斯", Louisville: "路易斯维尔", Baltimore: "巴尔的摩", Milwaukee: "密尔沃基", Albuquerque: "阿尔伯克基",
  Tucson: "图森", Fresno: "弗雷斯诺", Sacramento: "萨克拉门托", "Kansas City": "堪萨斯城", Atlanta: "亚特兰大", Omaha: "奥马哈", Raleigh: "罗利",
  Miami: "迈阿密", Oakland: "奥克兰", Minneapolis: "明尼阿波利斯", Tulsa: "塔尔萨", Cleveland: "克利夫兰", Wichita: "威奇托", "New Orleans": "新奥尔良",
  Tampa: "坦帕", Honolulu: "火奴鲁鲁", Anchorage: "安克雷奇", "St. Louis": "圣路易斯", Pittsburgh: "匹兹堡", Cincinnati: "辛辛那提", Newark: "纽瓦克",
  Buffalo: "布法罗", Orlando: "奥兰多", "Salt Lake City": "盐湖城", Toronto: "多伦多", Montreal: "蒙特利尔", Montréal: "蒙特利尔", Vancouver: "温哥华",
  Calgary: "卡尔加里", Ottawa: "渥太华", Edmonton: "埃德蒙顿", Winnipeg: "温尼伯", Quebec: "魁北克", Québec: "魁北克", Hamilton: "汉密尔顿", Halifax: "哈利法克斯",
  Victoria: "维多利亚", Tokyo: "东京", "Tokyo Prefecture": "东京都", Osaka: "大阪", "Osaka Prefecture": "大阪府", Kyoto: "京都", "Kyoto Prefecture": "京都府",
  Yokohama: "横滨", Nagoya: "名古屋", Sapporo: "札幌", Fukuoka: "福冈", Kobe: "神户", Hiroshima: "广岛", Sendai: "仙台", Naha: "那霸", Hokkaido: "北海道",
  Seoul: "首尔", Busan: "釜山", Incheon: "仁川", Daegu: "大邱", Daejeon: "大田", Gwangju: "光州", Ulsan: "蔚山", Sejong: "世宗", Jeju: "济州",
  Gangwon: "江原道", Gyeonggi: "京畿道", "North Chungcheong": "忠清北道", "South Chungcheong": "忠清南道", "North Jeolla": "全罗北道", "South Jeolla": "全罗南道",
  "North Gyeongsang": "庆尚北道", "South Gyeongsang": "庆尚南道", Manila: "马尼拉", Havana: "哈瓦那", "Pinar del Rio": "比那尔德里奥",
  "Santiago de Cuba": "圣地亚哥-德古巴", Guantánamo: "关塔那摩", Caracas: "加拉加斯", "Distrito Capital": "首都区", Nuuk: "努克", "San Juan": "圣胡安",
  NCR: "马尼拉大都会", "Ilocos Region": "伊罗戈地区", "Cagayan Valley": "卡加延河谷", "Central Luzon": "中吕宋", Calabarzon: "卡拉巴松", "Bicol Region": "比科尔地区",
  "Western Visayas": "西米沙鄢", "Central Visayas": "中米沙鄢", "Eastern Visayas": "东米沙鄢", "Davao Region": "达沃地区", Hagåtña: "阿加尼亚", Saipan: "塞班", Guam: "关岛",
  Aomori: "青森", Iwate: "岩手", Miyagi: "宫城", Akita: "秋田", Yamagata: "山形", Fukushima: "福岛", Ibaraki: "茨城", Tochigi: "栃木", Gunma: "群马",
  Saitama: "埼玉", Chiba: "千叶", Kanagawa: "神奈川", Niigata: "新潟", Toyama: "富山", Ishikawa: "石川", Fukui: "福井", Yamanashi: "山梨", Nagano: "长野",
  Gifu: "岐阜", Shizuoka: "静冈", Aichi: "爱知", Mie: "三重", Shiga: "滋贺", Hyogo: "兵库", Nara: "奈良", Wakayama: "和歌山", Tottori: "鸟取", Shimane: "岛根",
  Okayama: "冈山", Yamaguchi: "山口", Tokushima: "德岛", Kagawa: "香川", Ehime: "爱媛", Kochi: "高知", Saga: "佐贺", Nagasaki: "长崎", Kumamoto: "熊本",
  Oita: "大分", Miyazaki: "宫崎", Kagoshima: "鹿儿岛", Okinawa: "冲绳", Kitakyushu: "北九州", Kawasaki: "川崎",
};

/** Pinyin of the Mandarin names above. Unknown places stay in the source spelling. */
const PY: Record<string, string> = {
  "New York": "Niǔ yuē", "Los Angeles": "Luò shān jī", "Chicago": "Zhī jiā gē", "Houston": "Xiū sī dūn",
  "Phoenix": "Fēi ní kè sī", "Philadelphia": "Fèi chéng", "San Antonio": "Shèng ān dōng ní ào",
  "San Diego": "Shèng dié gē", "Dallas": "Dá lā sī", "San Jose": "Shèng hé sāi", "Austin": "Ào sī tīng",
  "Jacksonville": "Jié kè xùn wéi ěr", "Fort Worth": "Wò sī bǎo", "Columbus": "Gē lún bù", "Charlotte": "Xià luò tè",
  "Indianapolis": "Yìn dì ān nà bō lì sī", "San Francisco": "Jiù jīn shān", "Seattle": "Xī yǎ tú", "Denver": "Dān fó",
  "Washington": "Huá shèng dùn", "Boston": "Bō shì dùn", "Nashville": "Nà shén wéi ěr", "Detroit": "Dǐ tè lǜ",
  "Oklahoma City": "É kè lā hé mǎ chéng", "Portland": "Bō tè lán", "Las Vegas": "Lā sī wéi jiā sī",
  "Memphis": "Mèng fēi sī", "Louisville": "Lù yì sī wéi ěr", "Baltimore": "Bā ěr de mó", "Milwaukee": "Mì ěr wò jī",
  "Albuquerque": "Ā ěr bó kè jī", "Tucson": "Tú sēn", "Fresno": "Fú léi sī nuò", "Sacramento": "Sà kè lā mén tuō",
  "Kansas City": "Kān sà sī chéng", "Atlanta": "Yà tè lán dà", "Omaha": "Ào mǎ hā", "Raleigh": "Luó lì",
  "Miami": "Mài ā mì", "Oakland": "Ào kè lán", "Minneapolis": "Míng ní ā bō lì sī", "Tulsa": "Tǎ ěr sà",
  "Cleveland": "Kè lì fū lán", "Wichita": "Wēi qí tuō", "New Orleans": "Xīn ào ěr liáng", "Tampa": "Tǎn pà",
  "Honolulu": "Huǒ nú lǔ lǔ", "Anchorage": "Ān kè léi qí", "St. Louis": "Shèng lù yì sī", "Pittsburgh": "Pǐ zī bǎo",
  "Cincinnati": "Xīn xīn nà tí", "Newark": "Niǔ wǎ kè", "Buffalo": "Bù fǎ luó", "Orlando": "Ào lán duō",
  "Salt Lake City": "Yán hú chéng", "Toronto": "Duō lún duō", "Montreal": "Méng tè lì ěr", "Montréal": "Méng tè lì ěr",
  "Vancouver": "Wēn gē huá", "Calgary": "Kǎ ěr jiā lǐ", "Ottawa": "Wò tài huá", "Edmonton": "Āi dé méng dùn",
  "Winnipeg": "Wēn ní bó", "Quebec": "Kuí běi kè", "Québec": "Kuí běi kè", "Hamilton": "Hàn mì ěr dùn",
  "Halifax": "Hā lì fǎ kè sī", "Victoria": "Wéi duō lì yà", "Tokyo": "Dōng jīng", "Tokyo Prefecture": "Dōng jīng dōu",
  "Osaka": "Dà bǎn", "Osaka Prefecture": "Dà bǎn fǔ", "Kyoto": "Jīng dōu", "Kyoto Prefecture": "Jīng dōu fǔ",
  "Yokohama": "Héng bīn", "Nagoya": "Míng gǔ wū", "Sapporo": "Zhá huǎng", "Fukuoka": "Fú gāng", "Kobe": "Shén hù",
  "Hiroshima": "Guǎng dǎo", "Sendai": "Xiān tái", "Naha": "Nà bà", "Hokkaido": "Běi hǎi dào", "Seoul": "Shǒu ěr",
  "Busan": "Fǔ shān", "Incheon": "Rén chuān", "Daegu": "Dà qiū", "Daejeon": "Dà tián", "Gwangju": "Guāng zhōu",
  "Ulsan": "Wèi shān", "Sejong": "Shì zōng", "Jeju": "Jì zhōu", "Gangwon": "Jiāng yuán dào", "Gyeonggi": "Jīng jī dào",
  "North Chungcheong": "Zhōng qīng běi dào", "South Chungcheong": "Zhōng qīng nán dào",
  "North Jeolla": "Quán luó běi dào", "South Jeolla": "Quán luó nán dào", "North Gyeongsang": "Qìng shàng běi dào",
  "South Gyeongsang": "Qìng shàng nán dào", "Manila": "Mǎ ní lā", "Havana": "Hā wǎ nà",
  "Pinar del Rio": "Bǐ nà ěr dé lǐ ào", "Santiago de Cuba": "Shèng dì yà gē-dé gǔ bā", "Guantánamo": "Guān tǎ nà mó",
  "Caracas": "Jiā lā jiā sī", "Distrito Capital": "Shǒu dū qū", "Nuuk": "Nǔ kè", "San Juan": "Shèng hú ān",
  "NCR": "Mǎ ní lā dà dōu huì", "Ilocos Region": "Yī luó gē dì qū", "Cagayan Valley": "Kǎ jiā yán hé gǔ",
  "Central Luzon": "Zhōng lǚ sòng", "Calabarzon": "Kǎ lā bā sōng", "Bicol Region": "Bǐ kē ěr dì qū",
  "Western Visayas": "Xī mǐ shā yān", "Central Visayas": "Zhōng mǐ shā yān", "Eastern Visayas": "Dōng mǐ shā yān",
  "Davao Region": "Dá wò dì qū", "Hagåtña": "Ā jiā ní yà", "Saipan": "Sāi bān", "Guam": "Guān dǎo",
  "Aomori": "Qīng sēn", "Iwate": "Yán shǒu", "Miyagi": "Gōng chéng", "Akita": "Qiū tián", "Yamagata": "Shān xíng",
  "Fukushima": "Fú dǎo", "Ibaraki": "Cí chéng", "Tochigi": "Lì mù", "Gunma": "Qún mǎ", "Saitama": "Qí yù",
  "Chiba": "Qiān yè", "Kanagawa": "Shén nài chuān", "Niigata": "Xīn xì", "Toyama": "Fù shān", "Ishikawa": "Shí chuān",
  "Fukui": "Fú jǐng", "Yamanashi": "Shān lí", "Nagano": "Cháng yě", "Gifu": "Qí fù", "Shizuoka": "Jìng gāng",
  "Aichi": "Ài zhī", "Mie": "Sān chóng", "Shiga": "Zī hè", "Hyogo": "Bīng kù", "Nara": "Nài liáng",
  "Wakayama": "Hé gē shān", "Tottori": "Niǎo qǔ", "Shimane": "Dǎo gēn", "Okayama": "Gāng shān",
  "Yamaguchi": "Shān kǒu", "Tokushima": "Dé dǎo", "Kagawa": "Xiāng chuān", "Ehime": "Ài yuàn", "Kochi": "Gāo zhī",
  "Saga": "Zuǒ hè", "Nagasaki": "Cháng qí", "Kumamoto": "Xióng běn", "Oita": "Dà fēn", "Miyazaki": "Gōng qí",
  "Kagoshima": "Lù ér dǎo", "Okinawa": "Chōng shéng", "Kitakyushu": "Běi jiǔ zhōu", "Kawasaki": "Chuān qí",
};

const RU_CAP: Record<string, string> = { а: "А", б: "Б", в: "В", г: "Г", д: "Д", е: "Е", ё: "Ё", ж: "Ж", з: "З", и: "И", й: "Й", к: "К", л: "Л", м: "М", н: "Н", о: "О", п: "П", р: "Р", с: "С", т: "Т", у: "У", ф: "Ф", х: "Х", ц: "Ц", ч: "Ч", ш: "Ш", щ: "Щ", ъ: "Ъ", ы: "Ы", ь: "Ь", э: "Э", ю: "Ю", я: "Я" };

/**
 * English spelling turned toward how a name is said, before it is written in another script:
 * silent final e, magic e, -ville, -le, double letters, ee/ea/oo, ck, ph, soft c (Little Rock →
 * litl rok, Lake → leik, Nashville → neshvil, Denver stays denver).
 */
export function anglo(raw: string): string {
  return raw.toLowerCase().replace(/\b(st|ste|mt|ft)\.\s*/g, (m, a) => ({ st: "saint ", ste: "saint ", mt: "mount ", ft: "fort " })[a as "st"]).split(/(\s+|-)/).map((w) => {
    if (!/^[a-z']+$/.test(w) || w.length < 3) return w;
    let x = w.replace(/'s$/, "s").replace(/'/g, "");
    const said: Record<string, string> = { george: "jorj", saint: "sent", louis: "luis", charles: "charlz", sioux: "su", st: "sent", mount: "maunt", fort: "fort", city: "siti", county: "kaunti",
      island: "ailand", isle: "ail", prairie: "preri", valley: "veli", borough: "boro", mary: "meri", marys: "meriz", john: "jon", johns: "jonz", joseph: "jozef", genevieve: "zhenevyev",
      clair: "kler", lucie: "lusi", croix: "kroi", augustine: "ogastin", paul: "pol", petersburg: "pitersburg", cloud: "klaud", james: "jeimz", lawrence: "lorens", helena: "helena", clear: "klir" };
    if (said[x]) return said[x];
    if (x.endsWith("s") && said[x.slice(0, -1)]) return said[x.slice(0, -1)] + "s";
    x = x.replace(/ville$/, "vil").replace(/burgh$/, "burg").replace(/^kn/, "n").replace(/^wr/, "r").replace(/^wh/, "w").replace(/igh/g, "ai")
      .replace(/ck/g, "k").replace(/ph/g, "f").replace(/x/g, "ks").replace(/ch/g, "\u0001").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k").replace(/\u0001/g, "ch").replace(/qu/g, "kw");
    x = x.replace(/([^aeiou])le$/, "$1l");
    // magic e: a consonant then a final e lengthens the vowel before it
    x = x.replace(/([^aeiou]|^)a([^aeiouwy])e$/, "$1ei$2").replace(/([^aeiou]|^)i([^aeiouwy])e$/, "$1ai$2").replace(/([^aeiou]|^)o([^aeiouwy])e$/, "$1ou$2").replace(/([^aeiou]|^)u([^aeiouwy])e$/, "$1yu$2");
    x = x.replace(/([^aeiou])e$/, "$1");
    x = x.replace(/ee|ea|ie(?=.)/g, "i").replace(/oo/g, "u").replace(/ai|ay(?![aeiou])/g, "ei").replace(/ey$/, "i").replace(/(?<=[^aeiou])y$/, "i").replace(/aw|au/g, "o");
    x = x.replace(/([bdfgklmnprstvz])\1/g, "$1");
    return x;
  }).join("");
}

function toRu(raw: string): string {
  const s = /^[A-Za-z' .-]+$/.test(raw) ? anglo(raw).replace(/\s+/g, "-").replace(/ei/g, "ey").replace(/ai/g, "ay").replace(/oi/g, "oy") : raw;
  const dig: [string, string][] = [["ey", "ей"], ["ay", "ай"], ["oy", "ой"], ["shch", "щ"], ["sch", "щ"], ["yo", "ё"], ["zh", "ж"], ["kh", "х"], ["ts", "ц"], ["ch", "ч"], ["sh", "ш"], ["yu", "ю"], ["ya", "я"], ["ye", "е"], ["th", "т"], ["ph", "ф"], ["qu", "кв"], ["ck", "к"], ["ee", "и"], ["oo", "у"]];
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
function toHe(raw: string): string {
  const s = /^[A-Za-z' .-]+$/.test(raw) ? anglo(raw) : raw;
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
function toKo(raw: string): string {
  const s = /^[A-Za-z' .-]+$/.test(raw) ? anglo(raw).replace(/th/g, "s").replace(/f/g, "p").replace(/v/g, "b").replace(/z/g, "j").replace(/x/g, "ks").replace(/w(?=[aeiou])/g, "w").replace(/sh/g, "si").replace(/[\s-]+/g, "") : raw;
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
    const before = src.length;
    const ini = take(cons) || "ㅇ";
    const med = take(vowels) || "ㅡ";
    if (src.length === before) { src = src.slice(1); continue; }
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
  return out.replace(/\s+/g, " ").trim().replace(/(^|\s)센트/g, "$1세인트");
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
function toJaRaw(raw: string): string {
  // English names are said first (anglo), then spelled in katakana with the vowels Japanese adds
  const english = /^[A-Za-z' .-]+$/.test(raw);
  let src = (english ? anglo(raw) : raw.toLowerCase())
    .replace(/th/g, "s").replace(/v/g, "b").replace(/x/g, "ks").replace(/ch/g, "\u0001").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k").replace(/\u0001/g, "ch").replace(/q/g, "k");
  if (english) {
    src = src.split(/[\s-]+/).map((w) => w
      .replace(/er$|ar$|or$/, (m) => (m[0] === "o" ? "oR" : "aR"))
      .replace(/(^|[^aeiou])([aeiou])([kptdg])$/, "$1$2Q$3")
      .replace(/([aeiou])r(?![aeiouy])/g, "$1ー").replace(/R/g, "ー")
      .replace(/l(?=[aeiouy])/g, "r").replace(/l/g, "ru")).join("|");
  }
  const extra: [string, string][] = [["ti", "ティ"], ["tu", "トゥ"], ["di", "ディ"], ["du", "ドゥ"], ["fa", "ファ"], ["fi", "フィ"], ["fe", "フェ"], ["fo", "フォ"], ["wi", "ウィ"], ["we", "ウェ"], ["she", "シェ"], ["je", "ジェ"], ["che", "チェ"], ["ye", "イエ"], ["sh", "シュ"], ["ch", "チ"]];
  let out = "";
  let prevVowel = false;
  while (src.length) {
    if (src[0] === "|") { src = src.slice(1); prevVowel = false; continue; }
    if (src[0] === "Q") { out += "ッ"; src = src.slice(1); continue; }
    if (src[0] === "ー") { out += "ー"; src = src.slice(1); prevVowel = false; continue; }
    if (/\s|-/.test(src[0])) { out += "・"; src = src.slice(1); prevVowel = false; continue; }
    if (src.length >= 2 && src[0] === src[1] && /[bcdfghjkmpqrstvz]/.test(src[0])) { out += "ッ"; src = src.slice(1); continue; }
    let hit = "";
    let len = 0;
    for (const [a, b] of english ? [...extra.slice(0, -2), ...KANA, ...extra.slice(-2)] : KANA) if (src.startsWith(a) && (a.length > 1 || /[aeioun]/.test(a))) { if (a === "n" && /^n[aeiouy]/.test(src)) continue; hit = b; len = a.length; break; }
    if (hit) { out += hit; src = src.slice(len); prevVowel = /[aeiou]$/.test(hit) || /[アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポィェォャュョ]$/.test(hit); continue; }
    const c = src[0];
    src = src.slice(1);
    if (c === "r" && prevVowel) { out += "ー"; prevVowel = false; continue; }
    if (c === "y") { out += "イ"; continue; }
    // a consonant with no vowel after it takes u (o after t and d)
    const syl = c + (c === "t" || c === "d" ? "o" : "u");
    const k = KANA.find(([a]) => a === syl);
    if (k) { out += k[1]; prevVowel = true; }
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
    if (/\d/.test(c)) { if (prevCons) out += "a"; out += c; prevCons = false; continue; }
    const k = map[c];
    if (!k) continue;
    if (prevCons) out += "a";
    out += k;
    prevCons = true;
  }
  if (prevCons) out += "a";
  return out.replace(/(^|[\s-])(\S)/g, (m, a, b) => a + b.toUpperCase());
}

// (kept for reference: the plain orthographic pass; oeName in descnames.ts adds the endings)
export function toOe(s: string): string {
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

function baseOf(name: string, id: ReadAs): string {
  return EX[name]?.[id as Lang] || (id === "ja" ? JA[name] : "") || (id === "zh" ? ZH[name] : "") || (id === "py" ? PY[name] : "") || "";
}

/** A county, city or town, in the language being shown. */
export function featureName(raw: string): string {
  const name = raw.trim();
  if (!name) return name;
  const id = textLang();
  if (id === "en") return name;
  const show = (s: string) => (latinInscription() ? romanise(s) : s);
  const adapted = ADAPTED[name]?.[id as Lang] || saintName(name, id);
  if (adapted) return show(adapted);
  const direct = baseOf(name, id);
  if (direct) return show(direct);
  // a descriptive word in the name (Lake, River, County, Saint, North, Poll 12 …) in the language's own words
  const described = describeName(name, id, (s) => spell(s, id));
  if (described && !((id === "zh" || id === "py") && /[A-Za-z]{2}/.test(described.replace(/\b(Dì|Shì|Xiàn|Qū|Zhèn|Fēnqū|Xiǎoqū|Tángqū|Zhènqū|Tóupiàozhàn|Dìkuài)\b/g, "")))) return show(described);
  for (const [suf, key] of SUFFIX) {
    if (!name.endsWith(suf)) continue;
    const base = name.slice(0, -suf.length);
    const known = baseOf(base, id);
    if (known && (id === "ja" || id === "ko" || id === "zh" || id === "py")) return known;
    const word = known || spell(base, id);
    return t(key, { name: word });
  }
  return show(spell(name, id));
}


function toChr(name: string): string {
  const syl: Record<string, string> = {"a":"Ꭰ","e":"Ꭱ","i":"Ꭲ","o":"Ꭳ","u":"Ꭴ","v":"Ꭵ","ga":"Ꭶ","ka":"Ꭷ","ge":"Ꭸ","gi":"Ꭹ","go":"Ꭺ","gu":"Ꭻ","gv":"Ꭼ","ha":"Ꭽ","he":"Ꭾ","hi":"Ꭿ","ho":"Ꮀ","hu":"Ꮁ","hv":"Ꮂ","la":"Ꮃ","le":"Ꮄ","li":"Ꮅ","lo":"Ꮆ","lu":"Ꮇ","lv":"Ꮈ","ma":"Ꮉ","me":"Ꮊ","mi":"Ꮋ","mo":"Ꮌ","mu":"Ꮍ","na":"Ꮎ","ne":"Ꮑ","ni":"Ꮒ","no":"Ꮓ","nu":"Ꮔ","nv":"Ꮕ","qua":"Ꮖ","que":"Ꮗ","qui":"Ꮘ","quo":"Ꮙ","quu":"Ꮚ","quv":"Ꮛ","sa":"Ꮜ","se":"Ꮞ","si":"Ꮟ","so":"Ꮠ","su":"Ꮡ","sv":"Ꮢ","da":"Ꮣ","ta":"Ꮤ","de":"Ꮥ","te":"Ꮦ","di":"Ꮧ","ti":"Ꮨ","do":"Ꮩ","du":"Ꮪ","dv":"Ꮫ","dla":"Ꮬ","tla":"Ꮭ","tle":"Ꮮ","tli":"Ꮯ","tlo":"Ꮰ","tlu":"Ꮱ","tlv":"Ꮲ","tsa":"Ꮳ","tse":"Ꮴ","tsi":"Ꮵ","tso":"Ꮶ","tsu":"Ꮷ","tsv":"Ꮸ","wa":"Ꮹ","we":"Ꮺ","wi":"Ꮻ","wo":"Ꮼ","wu":"Ꮽ","wv":"Ꮾ","ya":"Ꮿ","ye":"Ᏸ","yi":"Ᏹ","yo":"Ᏺ","yu":"Ᏻ","yv":"Ᏼ","s":"Ꮝ","h":"Ꭿ"};
  const word = (raw: string) => {
    let s = raw.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]/g, "");
    if (!s) return raw;
    for (const [a, b] of [["sh","s"],["ch","ts"],["th","t"],["ph","w"],["wh","w"],["ck","k"],["x","ks"],["q","kw"],["ng","n"],["j","ts"],["z","s"],["f","w"],["v","w"],["b","qu"],["p","qu"],["r","l"]] as const) s = s.split(a).join(b);
    s = s.replace(/c(?=[eiy])/g, "s").replace(/c/g, "k");
    s = s.replace(/to/g, "do").replace(/tu/g, "du").replace(/tv/g, "dv");
    s = s.replace(/ke/g, "ge").replace(/ki/g, "gi").replace(/ko/g, "go").replace(/ku/g, "gu").replace(/kv/g, "gv");
    let out = "", i = 0;
    while (i < s.length) {
      let hit = "";
      for (const n of [3, 2, 1]) { const sub = s.slice(i, i + n); if (syl[sub]) { hit = sub; break; } }
      if (hit) { out += syl[hit]; i += hit.length; continue; }
      const ch = s[i];
      if (syl[ch + "a"]) { out += syl[ch + "a"]; i++; continue; }
      if (syl[ch]) { out += syl[ch]; i++; continue; }
      i++;
    }
    return out || raw;
  };
  return name.split(/([^A-Za-zÀ-ÿ]+)/).map((part) => (/[A-Za-zÀ-ÿ]/.test(part) ? word(part) : part)).join("");
}

function spell(name: string, id: ReadAs): string {
  const known = ADAPTED[name]?.[id as Lang] || baseOf(name, id) || accented(name, id);
  if (known) return known;
  if (id === "ru") return toRu(name);
  if (id === "he") return toHe(name);
  if (id === "ko") return toKo(name);
  if (id === "ja") return toJa(name);
  if (id === "haw") return toHaw(name);
  if (id === "oe") return oeName(name);
  if (id === "la") return latinise(name);
  if (id === "chr") return toChr(name);
  return name;
}
