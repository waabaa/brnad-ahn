// 브랜드 영문판 — 대상 선정·원문 추출·번역 검증·번역 파일 로더 (translate-brands-en / build-brand-pages-en 공용).
//
// 범위(2026-12-02 사용자 결정): 한국 기원(countryOf()==="한국") core 등급 브랜드를 하루 20곳씩 영문으로 옮긴다.
// 번역문은 한국어 본문 밖으로 나가지 않는다 — 숫자·연도·월일이 원문과 어긋나면 그 번역은 저장하지 않는다.
// 저장: content/brands-en/<urlSlug>.json (서버가 만든다 — 서버 소유, 로컬 배포가 받아 온다).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { countryOf, urlSlugOf, bodyTextLength, THIN_THRESHOLD, ORIGIN } from "./brand-seo.mjs";
import { archiveTier, listingScore } from "./archive.mjs";
import { dedupeSegments } from "./brand-render.mjs";
import { numberDiff } from "./magazine.mjs";

export const EN_DIR = "content/brands-en";
export const SECTION_KEYS = ["overview", "origin", "identity", "products", "people", "current", "external"];
const MAX_TIMELINE = 30;
const MIN_SOURCE_CHARS = 400;

/** build-brand-pages 와 같은 방식으로 app.js 를 불러 sectionBody() 등을 쓴다. */
export function makeSandbox(root, data) {
  const sandbox = {
    location: { pathname: "/pages/_ssg_", search: "", href: "https://brandatlas.co.kr/pages/_ssg_" },
    document: { addEventListener() {}, head: { querySelector: () => null, appendChild() {} }, createElement: () => ({ setAttribute() {}, appendChild() {} }), getElementById: () => null, querySelector: () => null },
    window: { addEventListener() {} },
    URL, console,
  };
  sandbox.window.brandAtlasData = data;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, "app.js"), "utf8"), sandbox, { filename: "app.js" });
  return sandbox;
}

// 운영 문구·산업 나열뿐인 섹션은 번역할 내용이 아니다.
const BOILERPLATE = /^(관련 )?산업\s*:|제품·서비스 범위, 유통 방식|^\s*$/;

/** 번역 원문: 한국어 페이지가 실제로 싣는 텍스트만. */
export function sourceOf(brand, sandbox) {
  const sections = {};
  for (const key of SECTION_KEYS) {
    const t = dedupeSegments(sandbox.sectionBody(brand, key) || "").trim();
    if (t.length >= 40 && !BOILERPLATE.test(t)) sections[key] = t;
  }
  const seen = new Set();
  const timeline = [];
  for (const t of brand.timeline || []) {
    const year = Number(t && t.year), text = String((t && t.description) || "").trim();
    if (!year || !text) continue;
    const k = `${year}|${text}`;
    if (seen.has(k)) continue;
    seen.add(k);
    timeline.push({ year, text });
    if (timeline.length >= MAX_TIMELINE) break;
  }
  const lead = String(sandbox.short(brand.definition || brand.summary || "", 260) || "").trim();
  return { lead, industry: brand.industry || "", sections, timeline };
}

export const sourceChars = (src) => src.lead.length + Object.values(src.sections).join("").length + src.timeline.map(t => t.text).join("").length;
export const sourceHash = (src) => crypto.createHash("sha1").update(JSON.stringify(src)).digest("hex").slice(0, 12);

/** 영문화 대상인가(한국 기원 + 디렉토리 아님 + 본문 800자 이상). 로고는 묻지 않는다 —
 * 신라면·빼빼로처럼 본문은 충분한데 로고가 없어 빠지던 곳이 있었다(2026-12-02 사용자 결정). */
export function isEnTarget(brand, src) {
  return countryOf(brand) === "한국" && archiveTier(brand) !== "directory" && bodyTextLength(brand) >= THIN_THRESHOLD && sourceChars(src) >= MIN_SOURCE_CHARS;
}

/** 영어권 수요 조사 결과(scripts/en-demand.mjs → data/en-demand.json). 없으면 빈 객체. */
export function loadEnDemand(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, "data/en-demand.json"), "utf8")).brands || {}; } catch { return {}; }
}

// 번역 순서(2026-12-02 사용자 결정): ① 영문 위키백과 문서가 없고 영어권 검색 제안어가 있는 브랜드(제안어 많은 순)
// ② 영문 문서가 있는 브랜드(영문 조회수 순) ③ 나머지. 같은 묶음 안에서는 목록 점수 순.
// 제안어 중 소비자 검색(제품·매장·구매)만 센다 — 주가·법인명·사전 뜻풀이는 영문 브랜드 소개 글의 수요가 아니다.
const NON_CONSUMER = /\b(stock|share price|ticker|co\.?( ltd)?\.?$|co\.? ?ltd|inc\.?$|corp(oration)?\.?$|linkedin|logo|annual report|investor|address|careers|jobs|internships|email|meaning|definition|synonym|in (english|spanish)|holdings|limited|llc|sdn bhd|pvt)\b/i;
export const consumerSuggest = (d) => (d && !d.ambiguous && d.suggest || []).filter(s => !NON_CONSUMER.test(s));

// 영문 페이지 제목에 넣을 검색어(2026-12-02): 영어권 제안어의 뒷말(브랜드명 제외) 가운데 번역 본문에 그대로 나오는 것만 쓴다 —
// 본문이 다루지 않는 말을 제목에 걸면 내용 없는 낚시 제목이 된다. 장소·탐색용 말(korea, usa, near me …)은 뺀다.
const NAV_MODIFIER = /^(.{1,3}|korea|korean|seoul|usa|uk|brand|korean brand|review|reviews|products?|website|official website|online|store|shop|group|company|family|groups|capital|building|stand|health|ceo|audition|news|logo|history|owner|founder|login|price)$|near me|\b20\d\d\b/i;
const INDUSTRY_WORD = { fashion: "fashion", sports: "sports & outdoor", home: "lifestyle", beauty: "beauty", retail: "retail", food: "food", health: "healthcare", technology: "tech" };
export function enTitleKeywords(d, tr, nameEn, max = 2) {
  const body = [tr.lead, ...Object.values(tr.sections || {}), ...(tr.timeline || []).map(t => t.text)].join("\n").toLowerCase();
  const low = String(nameEn || "").toLowerCase(), out = [];
  for (const sug of consumerSuggest(d)) {
    const mod = sug.toLowerCase().slice(low.length).trim();
    if (!mod || NAV_MODIFIER.test(mod)) continue;
    if (!new RegExp(`(^|[^a-z0-9])${mod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?([^a-z0-9]|$)`).test(body)) continue;
    if (out.some(k => k.includes(mod) || mod.includes(k))) continue;
    out.push(mod);
    if (out.length >= max) break;
  }
  return out;
}
/** 영문 브랜드 페이지 <title>. */
export function enBrandTitle({ nameEn, nameKo, tr, demand }) {
  const kind = INDUSTRY_WORD[String(tr.industry || "").toLowerCase().split(/[^a-z]/)[0]];
  const name = `${nameEn}${nameKo && nameKo !== nameEn ? ` (${nameKo})` : ""}`;
  const head = `${name} — Korean ${kind ? kind + " " : ""}brand`;
  for (let n = 2; n >= 0; n--) {
    const kw = enTitleKeywords(demand, tr, nameEn, n);
    const t = `${head}: ${[...kw, "history", "logo"].join(", ")} | Brand Atlas`;
    if (t.length <= 78 || n === 0) return t;
  }
}

function demandRank(d) {
  if (!d) return [2, 0];
  const n = consumerSuggest(d).length;
  if (!d.enTitle) return n ? [0, n] : [2, 0];
  return [1, d.enViews || 0];
}

/** 번역 순서 — demand(loadEnDemand)가 있으면 위 순서, 없으면 목록 점수 높은 순. */
export function orderedTargets(brands, sandbox, demand = {}) {
  const seen = new Set();
  const out = [];
  for (const b of brands) {
    const slug = urlSlugOf(b);
    if (seen.has(slug)) continue;
    seen.add(slug);
    const src = sourceOf(b, sandbox);
    if (isEnTarget(b, src)) out.push({ brand: b, slug, src, rank: demandRank(demand[slug]) });
  }
  return out.sort((a, b) => a.rank[0] - b.rank[0] || b.rank[1] - a.rank[1] || listingScore(b.brand) - listingScore(a.brand) || a.slug.localeCompare(b.slug));
}

const HANGUL = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
const enText = (tr) => [tr.lead, ...Object.values(tr.sections || {}), ...(tr.timeline || []).map(t => t.text)].join("\n");
const koText = (src) => [src.lead, ...Object.values(src.sections), ...src.timeline.map(t => t.text)].join("\n");

// 조·억·만 단위는 영문에서 million/billion 등으로 환산된다 — 원문 숫자에서 기계적으로 유도되는 값만 허용한다.
const UNIT = { 조: 1e12, 억: 1e8, 만: 1e4 };
export function unitEquivalents(ko) {
  const out = new Set();
  const plainNum = (x) => String(x).replace(/,/g, "");
  for (const m of ko.matchAll(/(?:\d[\d,]*(?:\.\d+)?\s*(?:조|억|만)\s*)+(?:\d[\d,]*(?![\d,]*\s*(?:조|억|만)))?/g)) {
    let v = 0;
    for (const p of m[0].matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(조|억|만)/g)) { out.add(plainNum(p[1])); v += Number(plainNum(p[1])) * UNIT[p[2]]; }
    const tail = /(\d[\d,]*)\s*$/.exec(m[0].replace(/(\d[\d,]*(?:\.\d+)?\s*(?:조|억|만)\s*)/g, "|"));
    if (tail) { out.add(plainNum(tail[1])); v += Number(plainNum(tail[1])); }
    for (const sc of [1, 1e3, 1e4, 1e6, 1e8, 1e9, 1e12]) {
      const x = v / sc;
      if (x < 1) continue;
      for (const f of [String(Math.round(x)), x.toFixed(1), x.toFixed(2), String(Number(x.toPrecision(12)))]) out.add(f.replace(/\.?0+$/, m => (f.includes(".") ? "" : m)));
    }
  }
  return [...out];
}

/** 번역 검증 — 오류 문자열 배열(빈 배열이면 통과). */
export function verifyBrandTranslation(src, tr) {
  const errors = [];
  if (!tr || typeof tr !== "object") return ["번역 결과가 객체가 아님"];
  if (!tr.lead || typeof tr.lead !== "string") errors.push("lead 없음");
  const sk = Object.keys(src.sections).sort().join(","), tk = Object.keys(tr.sections || {}).sort().join(",");
  if (sk !== tk) errors.push(`섹션 구성이 다름 (en: ${tk} / ko: ${sk})`);
  const sy = src.timeline.map(t => t.year).join(","), ty = (tr.timeline || []).map(t => t.year).join(",");
  if (sy !== ty) errors.push(`연표 연도 구성이 다름 (en: ${ty} / ko: ${sy})`);
  for (const t of tr.timeline || []) if (typeof t.text !== "string" || !t.text.trim()) errors.push(`연표 ${t.year} 번역 없음`);
  const allow = Array.isArray(tr.allowNumbers) ? tr.allowNumbers.map(String) : [];
  if (allow.length > 6) errors.push(`allowNumbers 가 너무 많음(${allow.length})`);
  const en = enText(tr);
  if (HANGUL.test(en)) errors.push(`한글이 남아 있음: …${en.match(/.{0,15}[가-힣]+.{0,10}/)?.[0]}…`);
  errors.push(...numberDiff(koText(src), en, [...allow, ...unitEquivalents(koText(src))]));
  if (tr.industry && HANGUL.test(tr.industry)) errors.push("industry 에 한글이 남아 있음");
  return errors;
}

export const enPath = (root, slug) => path.join(root, EN_DIR, `${slug}.json`);

/** 저장된 번역 전부(Map slug → 번역). */
export function loadEnBrands(root) {
  const dir = path.join(root, EN_DIR);
  const out = new Map();
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()) {
    try { const tr = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); if (tr && tr.slug) out.set(tr.slug, tr); } catch { /* 깨진 파일은 건너뛴다 */ }
  }
  return out;
}

export const COUNTRY_EN = { 한국: "South Korea" };
export const enBrandUrl = (slug) => `${ORIGIN}/en/brand/${encodeURIComponent(slug)}.html`;
