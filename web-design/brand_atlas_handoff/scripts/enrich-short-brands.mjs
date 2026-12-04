// 본문이 짧아 영문판에서 빠진 한국 브랜드를 위키백과 근거로 보강한다(2026-12-02 사용자 지시) — 외국인 검색 수요 순.
//
// 근거는 한국어·영문 위키백과 문서(QID 확정분)와 위키데이터 팩트뿐이다. 근거에 없는 숫자가 하나라도 있거나
// 격식체·추측 표현이 있으면 1회 다시 시키고, 그래도 어긋나면 저장하지 않는다(CLAUDE.md §2).
// 결과: content/brand-enrich/<slug>.json (서버가 만든다) → apply-brand-enrich.mjs 가 데이터에 반영 → 영문 번역 대상이 된다.
// 위키 문서가 없거나 짧은 곳은 보강하지 않는다. 기각 사유는 content/brand-enrich/_ledger.json(reports/ 는 로컬 배포가 덮어쓴다).
//
// Usage: node scripts/enrich-short-brands.mjs [--limit 5] [--engine gateway|claude] [--only slug,slug] [--dry]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { urlSlugOf, countryOf, bodyTextLength, THIN_THRESHOLD, koreanName, latinName } from "./lib/brand-seo.mjs";
import { archiveTier } from "./lib/archive.mjs";
import { loadEnDemand, consumerSuggest } from "./lib/brand-en.mjs";
import { UA, verifyText, tidy } from "./lib/wikidata-brand.mjs";
import { ENRICH_DIR } from "./lib/brand-enrich.mjs";
import { ask, parseJson } from "./lib/llm.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d; };
const LIMIT = Number(opt("limit", 5)), ENGINE = opt("engine", process.env.LLM_GATEWAY_KEY ? "gateway" : "claude");
const ONLY = opt("only", "") ? new Set(opt("only", "").split(",")) : null, DRY = argv.includes("--dry");
const MIN_EVIDENCE = 1200;
const KEYS = { overview: "개요", origin: "시작과 성장", products: "제품과 서비스", current: "현재", identity: "브랜드 정체성" };
const LEDGER = path.join(ROOT, ENRICH_DIR, "_ledger.json");
const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, "utf8")) : { rejected: {} };
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/brand-atlas.json"), "utf8"));
const demand = loadEnDemand(ROOT);
const fileOf = (slug) => path.join(ROOT, ENRICH_DIR, `${slug}.json`);
const qidOf = (b) => b.entityLinks?.wikidata || b.wikidata?.qid || null;
const score = (slug) => [consumerSuggest(demand[slug]).length, demand[slug]?.enViews || 0];

const seen = new Set();
const candidates = DATA.allBrands.filter(b => {
  const slug = urlSlugOf(b);
  if (seen.has(slug)) return false;
  seen.add(slug);
  if (ONLY) return ONLY.has(slug);
  // 근거 부족 기각은 30일 동안 다시 보지 않는다(문서가 늘어날 수 있다). 그래야 같은 곳이 매일 목표를 차지하지 않는다.
  const r = ledger.rejected[slug];
  if (r && Date.now() - Date.parse(r.at) < 30 * 864e5) return false;
  return countryOf(b) === "한국" && archiveTier(b) !== "directory" && bodyTextLength(b) < THIN_THRESHOLD && qidOf(b)
    && !fs.existsSync(fileOf(slug)) && score(slug).some(Boolean);
}).sort((a, b) => { const x = score(urlSlugOf(a)), y = score(urlSlugOf(b)); return y[0] - x[0] || y[1] - x[1]; });
console.log(`보강 후보 ${candidates.length}곳, 이번 목표 ${LIMIT}곳 (engine=${ENGINE})`);
if (DRY) { console.log(candidates.slice(0, 40).map(urlSlugOf).join(" ")); process.exit(0); }

async function getJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function evidenceOf(brand) {
  const qid = qidOf(brand);
  const e = (await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=sitelinks&format=json`)).entities?.[qid];
  const docs = [];
  for (const [lang, label] of [["ko", "한국어"], ["en", "영문"]]) {
    const title = e?.sitelinks?.[`${lang}wiki`]?.title;
    if (!title) continue;
    const j = await getJson(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=plain&titles=${encodeURIComponent(title)}&format=json`);
    const text = String(Object.values(j.query?.pages || {})[0]?.extract || "").replace(/\n{2,}/g, "\n")
      .replace(/^(각주|참고 문헌|외부 링크|같이 보기|References|External links|Notes|Further reading|See also)[\s\S]*$/m, "").trim().slice(0, 4500);
    if (text) docs.push({ lang, label, title, text });
    await new Promise(r => setTimeout(r, 500));
  }
  const w = brand.wikidata || {};
  const facts = [["국가", w.country], ["설립", w.inception], ["본사", w.headquarters], ["창업자", (w.founders || []).join("·")], ["모기업", w.parent]].filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(", ");
  return { qid, docs, facts, chars: docs.reduce((s, d) => s + d.text.length, 0) };
}

const promptFor = (brand, ev, feedback) => `너는 한국어 브랜드 사전의 편집자다. 아래 "근거"만 사용해 이 브랜드의 사전 본문을 쓴다.

절대 규칙:
- 근거에 없는 사실(연도, 수치, 인물, 지명, 제품명, 순위)을 절대 쓰지 마라. 모르면 그 내용을 빼라.
- 근거가 다른 회사·동명이인을 설명하는 부분이면 쓰지 마라.
- 두 근거가 같은 항목(점포 수·매출·순위 등)을 다르게 말하면 기준 시점이 더 최근인 쪽만 쓰고 다른 값은 빼라.
- 본문에 근거의 출처(위키백과 등)를 언급하지 마라.
- 추측·홍보 표현·과장 금지. 문장 끝은 '~이다/~한다/~했다' 평서형. '~입니다/~습니다'는 쓰지 마라.
- 브랜드명은 첫 문장에서 "한글명(원어)" 형태로 한 번만 병기한다. 한글명이 "(없음)"이면 음차를 만들지 말고 원어만 쓴다.
- 영문 근거는 한국어로 옮기되 단위 환산(billion→억 등)은 하지 마라. 환산이 필요한 숫자는 빼라.
- overview 4~6문장(300~500자), origin 3~5문장(250~450자), products 3~5문장(250~450자), current 2~4문장(150~350자), identity 1~2문장(60~140자).
  근거가 없는 항목은 빈 문자열 "". 분량을 채우려고 지어내지 마라. 전체 합계는 900자 이상이 되도록 근거를 충실히 쓴다.

출력은 JSON 객체만: {"overview":"...","origin":"...","products":"...","current":"...","identity":"..."}

한글명: ${koreanName(brand) || "(없음)"}
원어: ${latinName(brand) || "(없음)"}
위키데이터 팩트: ${ev.facts || "(없음)"}
${ev.docs.map(d => `[${d.label} 위키백과 「${d.title}」]\n${d.text}`).join("\n\n")}
${feedback ? `\n직전 답이 검증에 실패했다. 이 문제를 고쳐 JSON 전체를 다시 출력하라: ${feedback}\n` : ""}`;

async function enrich(brand) {
  const slug = urlSlugOf(brand);
  const reject = (why) => { ledger.rejected[slug] = { at: new Date().toISOString(), why }; console.log(`  ✗ ${slug} — ${why}`); return "rejected"; };
  const ev = await evidenceOf(brand);
  if (ev.chars < MIN_EVIDENCE) return reject(`근거 짧음(${ev.chars}자)`);
  const sourceText = `${ev.docs.map(d => d.text).join(" ")} ${ev.facts} ${koreanName(brand) || ""} ${latinName(brand) || ""}`;
  let why = "", sections = null;
  for (let attempt = 0; attempt < 2 && !sections; attempt++) {
    const raw = await ask(ENGINE, promptFor(brand, ev, why));
    if (raw === null) return "limit";
    if (!raw) return "error";   // 호출 실패는 원장에 남기지 않는다(다음 날 다시 후보)
    const g = parseJson(raw);
    if (!g) { why = "JSON 파싱 실패"; continue; }
    const made = Object.fromEntries(Object.entries(KEYS).map(([k, title]) => [k, { title, body: tidy(g[k]) }]).filter(([k, v]) => v.body.length >= (k === "identity" ? 30 : 80)));
    const text = Object.values(made).map(v => v.body).join(" ");
    const length = Object.values(made).reduce((s, v) => s + v.body.length, 0);
    why = verifyText(text, sourceText) || (!made.overview ? "개요 없음" : length < THIN_THRESHOLD ? `본문 ${length}자(800자 미만)` : "");
    if (!why) sections = made;
  }
  if (!sections) return reject(why);
  const doc = { slug, qid: ev.qid, at: new Date().toISOString(), engine: ENGINE, sourceNote: `${ev.docs.map(d => `${d.label} 위키백과 「${d.title}」`).join("·")} 본문과 위키데이터 ${ev.qid} 팩트를 근거로 편집`, sections };
  fs.mkdirSync(path.join(ROOT, ENRICH_DIR), { recursive: true });
  fs.writeFileSync(fileOf(slug), JSON.stringify(doc, null, 1) + "\n");
  delete ledger.rejected[slug];
  console.log(`  ✓ ${slug}`);
  return "ok";
}

let ok = 0;
for (const brand of candidates) {
  if (ok >= LIMIT) break;
  let r;
  try { r = await enrich(brand); } catch (e) { console.warn(`  ! ${urlSlugOf(brand)} — ${e.message}`); continue; }
  if (r === "ok") ok++;
  if (r === "limit") { console.warn("  게이트웨이 한도 — 중단"); break; }
}
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 1) + "\n");
console.log(`보강 ${ok}곳`);
