// 위키데이터 브랜드 수록 공용 — import-wikidata-brands.mjs 와 brand-demand.mjs 가 같은 기준으로 거른다.

export const UA = "BrandAtlasBot/1.0 (https://brandatlas.co.kr; brand dictionary; contact via site form)";

// 브랜드가 아닌 개체(사람·대학·리그·행정구역·작품)는 수록하지 않는다.
export const BLOCK_P31 = new Set(["Q484652", "Q79913", "Q163740", "Q1664720", "Q15911314", "Q31855", "Q3914", "Q2385804", "Q7075", "Q1785271", "Q4438121", "Q17127659", "Q5", "Q3918", "Q875538", "Q902104", "Q847017", "Q476028", "Q623109", "Q15991290", "Q15991303", "Q1478437", "Q515", "Q6256", "Q3624078", "Q11424", "Q482994", "Q134556", "Q7889", "Q571", "Q13406463", "Q4167410", "Q4167836", "Q7278", "Q245065", "Q327333", "Q43229x", "Q1250464", "Q10387575", "Q41176", "Q811979",
  // 2026-09-14 주간 수록 시험에서 수요 상위로 올라온 비브랜드: 영화 시리즈·미디어 프랜차이즈·로고·워드마크·연구중심대학·과학기술원·고속철도
  "Q24856", "Q196600", "Q130371093", "Q1886349", "Q837816", "Q15936437", "Q62078547", "Q27951399", "Q211382"]);

// 기업·브랜드라는 긍정 근거 — 산업(P452)·본사(P159)·법적 형태(P1454)·제조사(P176)·상장(P414)·직원 수(P1128)·소유주(P127) 중 하나.
// 분류(P31)만으로는 "브랜드"로 등록된 영화 시리즈·로고 문서가 걸러지지 않는다(수요 선정이 먼저 거른다).
export const BUSINESS_PROPS = ["P452", "P159", "P1454", "P176", "P414", "P1128", "P127"];

// 이름 비교용 정규화. NFKD를 쓰면 한글 음절이 자모로 분해되므로 NFC를 유지한다.
export const norm = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/&/g, " and ").replace(/\s*\(.*?\)\s*/g, "").replace(/[^\p{Script=Hangul}\p{Letter}\p{Number}]+/gu, "").trim();

// 서버 작업의 수록 원장·레코드 폴더 — 로컬 배포가 이 폴더를 받아 가 데이터에 반영한다(apply-auto-brands.mjs).
export const AUTO_BRANDS_DIR = "content/brands";

// 생성문 검증: 근거에 없는 숫자(연도·수치)가 나오면 기각한다.
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function verifyText(text, sourceText) {
  // 영문 근거의 "December 2020"을 "2020년 12월"로 옮기면 12가 근거에 없는 숫자가 된다.
  // 근거에 해당 월 이름이 있을 때만 "N월"을 숫자 검사에서 뺀다(연도·일은 그대로 검사한다).
  text = String(text).replace(/(\d{1,2})월/g, (m, n) => (Number(n) >= 1 && Number(n) <= 12 && String(sourceText).includes(EN_MONTHS[Number(n) - 1])) ? "월" : m);
  const nums = String(text).match(/\d[\d,.]*/g) || [];
  const src = String(sourceText).replace(/,/g, "");
  for (const raw of nums) {
    const n = raw.replace(/[,.]$/, "").replace(/,/g, "");
    if (n.length < 2) continue;
    if (!src.includes(n)) return `근거에 없는 숫자 ${n}`;
  }
  if (/습니다|하십시오|드립니다/.test(text)) return "격식체";
  if (/할루시|추정된다|것으로 보인다|아마도/.test(text)) return "추측 표현";
  return null;
}

const MONTHS = { January: "1월", February: "2월", March: "3월", April: "4월", May: "5월", June: "6월", July: "7월", August: "8월", September: "9월", October: "10월", November: "11월", December: "12월" };
// 원문(위키백과)에 영어 월 표기가 섞여 들어오는 경우가 있어 한국어로 되돌린다.
const POLITE = [
  [/합니다\./g, "한다."], [/입니다\./g, "이다."], [/습니다\./g, "다."], [/됩니다\./g, "된다."],
  [/있습니다\./g, "있다."], [/없습니다\./g, "없다."], [/했습니다\./g, "했다."], [/였습니다\./g, "였다."],
  [/왔습니다\./g, "왔다."], [/집니다\./g, "진다."], [/납니다\./g, "난다."], [/줍니다\./g, "준다."],
  [/갑니다\./g, "간다."], [/옵니다\./g, "온다."], [/봅니다\./g, "본다."], [/합니다$/g, "한다"], [/입니다$/g, "이다"],
];
function plain(t) { let o = String(t || ""); for (const [re, to] of POLITE) o = o.replace(re, to); return o; }

export function tidy(t) {
  let out = String(t || "").trim();
  for (const [en, ko] of Object.entries(MONTHS)) out = out.replace(new RegExp(`\\b${en}\\s+(\\d{4})년`, "g"), `$1년 ${ko}`).replace(new RegExp(`\\b${en}\\b`, "g"), ko);
  return plain(out).replace(/\s{2,}/g, " ");
}
