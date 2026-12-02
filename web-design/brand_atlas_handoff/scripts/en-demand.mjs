// 영문판 번역·본문 보강 순서의 근거 — 한국 기원 브랜드마다 ① 영문 위키백과 문서가 있는가 ② 영어권에서 얼마나 찾는가.
//
// ① 위키데이터 sitelinks(QID 확정분). QID가 없으면 원어 표기와 제목이 정확히 같은 영문 문서가 있는지만 본다(순서 결정용 — 본문·sameAs에는 쓰지 않는다).
// ② 구글 자동완성(hl=en, gl=us): 브랜드명으로 시작하는 제안어 수와 제안어 목록. 구글은 일반 검색량 API가 없어 공개된 대리 지표를 쓴다.
//    영문 문서가 있으면 영문 위키백과 조회수(최근 3개월)도 함께 남긴다.
// 결과: data/en-demand.json — lib/brand-en.mjs 의 orderedTargets() 가 읽는다. 없으면 종전 순서(목록 점수)로 돈다.
//
// Usage: node scripts/en-demand.mjs [--refresh]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { latinName, urlSlugOf, countryOf } from "./lib/brand-seo.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data/en-demand.json");
const REFRESH = process.argv.includes("--refresh");
const UA = "BrandAtlasBot/1.0 (+https://brandatlas.co.kr/)";
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function getJson(url, headers = {}) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: AbortSignal.timeout(20000) });
      if (res.status === 404) return null;
      if (res.ok) return JSON.parse(new TextDecoder(/charset=([\w-]+)/i.exec(res.headers.get("content-type") || "")?.[1] || "utf-8").decode(await res.arrayBuffer()));
    } catch { /* retry */ }
    await sleep(1500 * (i + 1));
  }
  return undefined;
}

const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/brand-atlas.json"), "utf8"));
const seen = new Set();
const targets = DATA.allBrands.filter(b => countryOf(b) === "한국" && !seen.has(urlSlugOf(b)) && seen.add(urlSlugOf(b))).map(brand => ({ brand, slug: urlSlugOf(brand) }));
const prev = !REFRESH && fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")).brands : {};
const out = {};
for (const t of targets) out[t.slug] = prev[t.slug] || { name: latinName(t.brand) || "", qid: t.brand.entityLinks?.wikidata || null };
// 영어·외국어에서 다른 뜻으로 더 많이 쓰이는 이름 — 제안어가 브랜드를 가리키지 않는다(육안 확인 2026-12-02).
const AMBIGUOUS = new Set(["handsome", "andar", "daesang", "socar", "vatech", "zalman", "cyon", "kurly", "news1", "hite", "hansot", "wisely", "sajo",
  "clio", "cu", "oci", "hmm", "tbc", "orion", "morning-glory", "apr", "hy", "sbs", "sisa-in", "central-city"]);
for (const t of targets) if (AMBIGUOUS.has(t.slug)) out[t.slug].ambiguous = true;
const todo = targets.filter(t => !prev[t.slug]);
console.log(`대상 ${targets.length}곳, 새로 조회 ${todo.length}곳`);

// ① 영문 위키백과 문서
const withQid = todo.filter(t => out[t.slug].qid);
for (let i = 0; i < withQid.length; i += 50) {
  const chunk = withQid.slice(i, i + 50);
  const j = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${chunk.map(t => out[t.slug].qid).join("|")}&props=sitelinks&format=json`);
  for (const t of chunk) {
    const links = j?.entities?.[out[t.slug].qid]?.sitelinks || {};
    const wikis = Object.keys(links).filter(k => /^[a-z_]+wiki$/.test(k) && !["commonswiki", "specieswiki", "metawiki"].includes(k));
    out[t.slug].enTitle = links.enwiki?.title || "";
    out[t.slug].wikis = wikis.length;
  }
  await sleep(300);
}
const noQid = todo.filter(t => !out[t.slug].qid && out[t.slug].name);
for (let i = 0; i < noQid.length; i += 40) {
  const chunk = noQid.slice(i, i + 40);
  const j = await getJson(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(chunk.map(t => out[t.slug].name).join("|"))}&redirects=1&prop=pageprops&ppprop=disambiguation&format=json`);
  const pages = Object.values(j?.query?.pages || {}).filter(p => !("missing" in p) && !p.pageprops);
  const norm = new Map([...(j?.query?.normalized || []), ...(j?.query?.redirects || [])].map(x => [x.from, x.to]));
  for (const t of chunk) {
    let title = out[t.slug].name;
    for (let k = 0; k < 3 && norm.has(title); k++) title = norm.get(title);
    // 넘겨주기로 다른 제목에 닿은 것은 다른 개체일 수 있다(Anua → Anua, American Samoa) — 제목이 표기와 같을 때만 인정한다.
    out[t.slug].enTitle = pages.some(p => p.title === title) && title.toLowerCase() === out[t.slug].name.toLowerCase() ? title : "";
    out[t.slug].enTitleBy = "title";
    out[t.slug].wikis = 0;
  }
  await sleep(300);
}

// ② 영어권 수요
const now = new Date(), ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, "");
const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), from = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() - 3, 1));
let n = 0;
for (const t of todo) {
  const o = out[t.slug];
  if (o.enTitle) {
    const j = await getJson(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(o.enTitle.replace(/ /g, "_"))}/monthly/${ymd(from)}00/${ymd(to)}00`);
    o.enViews = (j?.items || []).reduce((s, x) => s + x.views, 0);
  }
  if (o.name) {
    const j = await getJson(`https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=${encodeURIComponent(o.name.toLowerCase() + " ")}`);
    const low = o.name.toLowerCase();
    o.suggest = Array.isArray(j?.[1]) ? j[1].map(String).filter(s => s.toLowerCase().startsWith(low + " ")).slice(0, 10) : null;
    await sleep(1200);
  }
  if (++n % 25 === 0) { console.log(`  ${n}/${todo.length}`); fs.writeFileSync(OUT, JSON.stringify({ fetchedAt: now.toISOString().slice(0, 10), brands: out }, null, 1) + "\n"); }
}
fs.writeFileSync(OUT, JSON.stringify({ fetchedAt: now.toISOString().slice(0, 10), brands: out }, null, 1) + "\n");
const v = Object.values(out);
console.log(`영문 문서 없음 ${v.filter(o => !o.enTitle).length}곳 / 있음 ${v.filter(o => o.enTitle).length}곳, 자동완성 제안 있음 ${v.filter(o => o.suggest?.length).length}곳`);
