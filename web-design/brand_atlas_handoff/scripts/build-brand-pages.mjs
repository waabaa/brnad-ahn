// SSG: 브랜드별 정적 페이지 /brand/<slug>.html
//
// 본문 산문·연표·BI/CI·관련 브랜드는 app.js의 렌더 함수를 Node VM 샌드박스에서 그대로 써서
// SPA와 결과가 같다. 페이지 골격(머리·팩트 표·목차·질문형 H2)은 lib/brand-render.mjs.
//
//   node scripts/build-brand-pages.mjs                 # 전량 빌드 + thin 리포트 + 신선도 원장
//   node scripts/build-brand-pages.mjs --sample gucci,nike   # /tmp 샘플, 원장 미기록
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  buildTitle, buildDescription, buildFaq, koreanName, latinName, displayName,
  countryOf, foundedYear, bodyTextLength, urlSlugOf, THIN_THRESHOLD,
} from "./lib/brand-seo.mjs";
import { page as shell, esc } from "./lib/page-shell.mjs";
import { loadEnBrands } from "./lib/brand-en.mjs";
import { renderBrandPage } from "./lib/brand-render.mjs";
import { isDirectory, isNoindex, byScore, isListed } from "./lib/archive.mjs";
import { publishedCollections } from "./lib/collections.mjs";
import { publishedGroups } from "./lib/groups.mjs";
import { loadArticles, referencedSlugs } from "./lib/magazine.mjs";
import { historyBySlug, yearLabel, HISTORY_PATH } from "./lib/brand-history.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ORIGIN = "https://brandatlas.co.kr";
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/brand-atlas.json"), "utf8"));
const BRANDS = DATA.allBrands || [];

const args = new Map(process.argv.slice(2).map((a, i, arr) => a.startsWith("--") ? [a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : true] : [a, true]));
const sampleSlugs = typeof args.get("sample") === "string" ? args.get("sample").split(",").map(s => s.trim()) : null;

// ---- VM shim: app.js를 브라우저 전역 흉내 위에서 로드 ----
const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const sandbox = {
  location: { pathname: "/pages/_ssg_", search: "", href: `${ORIGIN}/pages/_ssg_` },
  document: { addEventListener() {}, head: { querySelector: () => null, appendChild() {} }, createElement: () => ({ setAttribute() {}, appendChild() {} }), getElementById: () => null, querySelector: () => null },
  window: { addEventListener() {} },
  URL, console,
};
sandbox.window.brandAtlasData = DATA;
vm.createContext(sandbox);
vm.runInContext(appSrc, sandbox, { filename: "app.js" });
// /brand/<slug>.html 깊이에 맞춘 링크
sandbox.brandUrl = (b) => `../brand/${encodeURIComponent(urlSlugOf(b))}.html`;

// 국가 허브 존재 여부 — 머리 칩에서 국가 허브로 링크할지 결정한다(없는 파일로 링크 금지).
const collectionHubs = publishedCollections(BRANDS, isListed);
const groupHubs = new Map([...publishedGroups(BRANDS, isListed, urlSlugOf)].map(([k, { label }]) => [k, label]));
const countryHubs = new Set(fs.existsSync(path.join(ROOT, "country")) ? fs.readdirSync(path.join(ROOT, "country")).filter(f => f.endsWith(".html")).map(f => f.replace(/\.html$/, "")) : []);

// 영문판이 있는 브랜드(en/brand/<slug>.html)는 한국어 페이지 <head>에 hreflang 쌍을 단다 — 본문·신선도 원장에는 영향이 없다.
const EN_SLUGS = new Set([...loadEnBrands(ROOT).keys()].filter(s => fs.existsSync(path.join(ROOT, "en/brand", `${s}.html`))));

const PUBLISHER = {
  "@type": "Organization",
  name: "브랜드성장연구소 아키타이포스",
  url: `${ORIGIN}/`,
  logo: { "@type": "ImageObject", url: `${ORIGIN}/assets/objects/archetypos_logo.png`, width: 284, height: 66 },
};

// 사이트 자체 마크(플레이스홀더)는 브랜드 이미지가 아니다 — JSON-LD·og:image에 브랜드 이미지로 선언하지 않는다.
// 2026-09-12 기준 332개 페이지가 Organization/Article image로 브랜드 아틀라스 로고를 내보내고 있었다.
const brandImage = (brand) => (brand.image && !/brand_atlas_logo_mark/.test(String(brand.image)) ? absAsset(brand.image) : null);
function absAsset(src) {
  const clean = String(src || "").replace(/^\.\.\//, "").replaceAll("\\", "/");
  if (!clean) return null;
  return /^https?:\/\//.test(clean) ? clean : `${ORIGIN}/${clean}`;
}
const short = sandbox.short;

function jsonLd(brand, faq, dates, url) {
  const facts = brand.facts || {};
  const year = foundedYear(brand);
  const country = countryOf(brand);
  const ko = koreanName(brand), en = latinName(brand);
  const primary = ko || en || brand.name;
  const alternates = [...new Set([ko, en, brand.name, brand.nameEn, brand.nameKo].map(v => String(v || "").trim()).filter(v => v && v !== primary))];
  const wd = brand.wikidata || {};
  const logo = brand.logo ? absAsset(brand.logo) : undefined;
  const org = {
    "@type": "Organization",
    "@id": `${url}#brand`,
    name: primary,
    alternateName: alternates.length ? (alternates.length === 1 ? alternates[0] : alternates) : undefined,
    description: short(`${brand.definition || brand.summary || ""}`, 200) || undefined,
    url: facts.officialWebsite || brand.officialWebsite || undefined,
    logo,
    image: logo,
    foundingDate: year ? String(year) : undefined,
    foundingLocation: country ? { "@type": "Place", name: country } : undefined,
    founder: wd.founders && wd.founders.length ? wd.founders.map(n => ({ "@type": "Person", name: n })) : undefined,
    parentOrganization: wd.parent ? { "@type": "Organization", name: wd.parent } : undefined,
    location: wd.headquarters ? { "@type": "Place", name: wd.headquarters } : undefined,
    sameAs: brand.entityLinks?.sameAs?.length ? brand.entityLinks.sameAs : undefined,
  };
  const categoryUrl = brand.domainSlug ? `${ORIGIN}/category/${brand.domainSlug}.html` : `${ORIGIN}/pages/industry.html`;
  const breadcrumb = {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "브랜드 사전", item: `${ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: brand.industry || "산업", item: categoryUrl },
      { "@type": "ListItem", position: 3, name: displayName(brand), item: url },
    ],
  };
  const article = {
    "@type": "Article",
    headline: short(buildTitle(brand), 110),
    description: buildDescription(brand),
    image: logo || brandImage(brand) || undefined,
    inLanguage: "ko-KR",
    datePublished: dates.published,
    dateModified: dates.modified,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    about: { "@id": `${url}#brand` },
    isPartOf: { "@type": "WebSite", name: "브랜드 아틀라스", url: `${ORIGIN}/` },
    author: PUBLISHER,
    publisher: PUBLISHER,
  };
  const graph = [org, article, breadcrumb];
  if (faq && faq.length >= 2) {
    graph.push({ "@type": "FAQPage", mainEntity: faq.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
  }
  if (logo) {
    graph.push({ "@type": "ImageObject", contentUrl: logo, name: `${displayName(brand)} 로고`, caption: `${displayName(brand)} 로고`, representativeOfPage: true });
  }
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
}

// ─── 신선도 원장 ────────────────────────────────────────────────────────────
// 렌더 본문의 *텍스트* 해시가 바뀐 페이지만 dateModified를 갱신한다. 마크업 해시가 아니라
// 텍스트 해시를 쓰는 이유: 디자인·클래스명만 바뀐 재빌드가 전량 "오늘 갱신"으로 튀면
// sitemap lastmod와 마찬가지로 거짓 신선도 신호가 된다.
const DATES_PATH = path.join(ROOT, "reports", "page-dates.json");
// 한국 사이트이므로 날짜는 KST 기준으로 센다. UTC로 세면 새벽 빌드(주간 cron 월 05:10 KST)에서
// 이 빌더만 하루 이른 날짜를 찍어 build-seo-extras.mjs의 sitemap·RSS와 어긋난다(2026-09-08).
const kstDay = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const TODAY = kstDay(Date.now());
let dateLedger = { version: 2, pages: {} };
try { dateLedger = JSON.parse(fs.readFileSync(DATES_PATH, "utf8")); } catch { /* 최초 실행 */ }
dateLedger.pages = dateLedger.pages || {};

const textOf = (html) => html.replace(/<p class="page-updated">[\s\S]*?<\/p>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const contentHash = (text) => crypto.createHash("sha1").update(text).digest("hex").slice(0, 16);

/** 배포본에서 본문 텍스트를 떼어 해시 — 원장이 없거나 유실돼도 판정 가능(자기복구). */
function deployedBodyHash(slug) {
  let html;
  try { html = fs.readFileSync(path.join(ROOT, "brand", `${slug}.html`), "utf8"); } catch { return null; }
  const m = /<div class="brand-main" id="brandPage">([\s\S]*?)<!--related-->/.exec(html)
    || /<div id="brandPage">([\s\S]*)<\/div><footer/.exec(html);
  if (!m) return null;
  return contentHash(textOf(m[1]));
}
function fileDate(slug) {
  try { return kstDay(fs.statSync(path.join(ROOT, "brand", `${slug}.html`)).mtimeMs); }
  catch { return TODAY; }
}
function pageDates(slug, hash, robots) {
  const prev = dateLedger.pages[slug] || {};
  const seed = fileDate(slug);
  const published = prev.published || seed;
  const before = prev.hash || deployedBodyHash(slug);
  // 색인 상태가 바뀐 것도 갱신 사유다. 본문이 그대로여도 noindex → index로 바뀌었으면
  // 크롤러가 다시 와야 하는데, 본문 해시만 보면 lastmod가 옛 날짜로 남아 재수집이
  // 일어나지 않는다(2026-09-08, 디렉토리 등급 202건 색인 복귀 때 확인).
  // robots를 기록하지 않던 시절의 항목은 값이 없으므로 변경으로 치지 않는다.
  const robotsChanged = prev.robots !== undefined && prev.robots !== robots;
  const bodySame = before && before === hash;
  const modified = bodySame && !robotsChanged ? (prev.modified || seed) : TODAY;
  dateLedger.pages[slug] = { published, modified, hash, robots };
  return dateLedger.pages[slug];
}
const koDate = (iso) => { const [y, m, d] = iso.split("-"); return `${y}년 ${Number(m)}월 ${Number(d)}일`; };

const RENDERED_THIN_THRESHOLD = 700;
const renderedLen = new Map();
const tierOf = new Map();

// 같은 브랜드가 두 레코드인 경우 본문이 긴 쪽을 정본으로, 나머지는 canonical → 정본 + noindex.
const canonicalOverride = new Map();
{
  const normName = (b) => String(b.name || "").toLowerCase().replace(/[^a-z0-9가-힣]/g, "");
  for (const keyOf of [normName, (b) => buildTitle(b)]) {
    const groups = new Map();
    for (const b of BRANDS) {
      const k = keyOf(b);
      if (!k) continue;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(b);
    }
    for (const [, group] of groups) {
      if (group.length < 2) continue;
      if (group.every(b => canonicalOverride.has(urlSlugOf(b)))) continue;
      const primary = group.reduce((a, b) => (bodyTextLength(b) >= bodyTextLength(a) ? b : a));
      const primaryUrl = `${ORIGIN}/brand/${encodeURIComponent(urlSlugOf(primary))}.html`;
      for (const b of group) {
        if (b === primary || canonicalOverride.has(urlSlugOf(b))) continue;
        canonicalOverride.set(urlSlugOf(b), primaryUrl);
        console.log(`  dup → canonical: ${urlSlugOf(b)} → ${urlSlugOf(primary)}`);
      }
    }
  }
}

/** 본문 순수 텍스트 길이(관련 브랜드·사이드 제외). */
function mainText(bodyHtml) {
  const m = /<div class="brand-main" id="brandPage">([\s\S]*?)<!--related-->/.exec(bodyHtml);
  return textOf(m ? m[1] : bodyHtml);
}

// 아틀라스 매거진 역링크 — 이 브랜드가 나온 기사(공개일이 지난 것만). 본문 해시 뒤에 붙이므로 신선도 원장에 영향이 없다.
const MAG_BY_SLUG = new Map();
for (const a of loadArticles(ROOT)) for (const s of referencedSlugs(a)) { if (!MAG_BY_SLUG.has(s)) MAG_BY_SLUG.set(s, []); MAG_BY_SLUG.get(s).push(a); }
function magazineMentions(slug) {
  const list = MAG_BY_SLUG.get(slug);
  if (!list || !list.length) return "";
  return `<section class="mag-mention" aria-label="매거진에서 읽기"><h2>매거진에서 읽기</h2><ul>${list.map(a => `<li><a href="../magazine/${a.slug}.html"><small>아틀라스 매거진 No.${String(a.issue).padStart(2, "0")} · ${esc(a.kicker)}</small><b>${esc(a.title)}</b><span>${esc(a.dek)}</span></a></li>`).join("")}</ul></section>`;
}

// 브랜드 연대기 역링크 — 이 브랜드가 나오는 연대기 항목(content/brand-history/links.json). 매거진 역링크처럼 본문 해시 뒤에 붙인다.
const HISTORY_BY_SLUG = historyBySlug(ROOT);
function historyMentions(brand) {
  const list = HISTORY_BY_SLUG.get(brand.slug);
  if (!list || !list.length) return "";
  return `<section class="mag-mention" aria-label="브랜드 연대기에서 보기"><h2>브랜드 연대기에서 보기</h2><ul>${list.map(e => `<li><a href="../${HISTORY_PATH}#h-${e.i}"><small>${esc(yearLabel(e))} · ${esc(e.lane)}</small><b>${esc(e.t)}</b>${e.d ? `<span>${esc(e.d)}</span>` : ""}</a></li>`).join("")}</ul></section>`;
}

// 같은 달에 태어난 브랜드 — brand.founded가 있는 목록 브랜드끼리. 같은 날이 먼저, 그다음 품질 순. 본문 해시 뒤에 붙인다.
// 탄생 달력(month/MM.html)이 5곳 이상인 달만 허브가 있으므로 그때만 링크한다.
const BORN = new Map();
for (const b of BRANDS) if (isListed(b) && b.founded && /^\d{4}-\d{2}/.test(b.founded.date)) { const m = b.founded.date.slice(5, 7); if (!BORN.has(m)) BORN.set(m, []); BORN.get(m).push(b); }
const bornText = (f) => { const [y, m, d] = f.date.split("-").map(Number); return d ? `${y}년 ${m}월 ${d}일` : `${y}년 ${m}월`; };
function monthMentions(brand) {
  const f = brand.founded;
  if (!f || !/^\d{4}-\d{2}/.test(f.date)) return "";
  const mm = f.date.slice(5, 7), day = f.date.slice(8, 10), all = BORN.get(mm) || [];
  if (all.length < 5) return "";
  const others = all.filter(b => b.slug !== brand.slug).sort((a, b) => ((b.founded.date.slice(8, 10) === day && day) ? 1 : 0) - ((a.founded.date.slice(8, 10) === day && day) ? 1 : 0) || byScore(a, b)).slice(0, 6);
  return `<section class="mag-mention" aria-label="같은 달에 태어난 브랜드"><h2>${Number(mm)}월에 태어난 브랜드</h2><ul>${others.map(b => `<li><a href="../brand/${encodeURIComponent(urlSlugOf(b))}.html"><small>${esc(bornText(b.founded))}</small><b>${esc(displayName(b))}</b></a></li>`).join("")}<li><a href="../month/${mm}.html"><small>탄생 달력</small><b>${Number(mm)}월생 ${all.length}곳 모두 보기 →</b></a></li></ul></section>`;
}

function relatedFor(brand) {
  return sandbox.relatedBrands(brand, 12).filter(b => !isDirectory(b)).sort(byScore).slice(0, 8);
}

function pageHtml(brand) {
  const slug = urlSlugOf(brand);
  const url = `${ORIGIN}/brand/${encodeURIComponent(slug)}.html`;
  const title = buildTitle(brand);
  const desc = buildDescription(brand);
  const faq = buildFaq(brand);
  let bodyHtml = renderBrandPage(brand, { sandbox, faq, countryHubs, collectionHubs, groupHubs, related: relatedFor(brand) });

  const text = mainText(bodyHtml);
  const renderedChars = text.length;
  bodyHtml = bodyHtml.replace("<!--related-->", `<!--related-->${magazineMentions(slug)}${historyMentions(brand)}${monthMentions(brand)}`);
  const dupCanonical = canonicalOverride.get(slug);
  const directory = isDirectory(brand);
  // 디렉토리 등급이라도 본문이 충실하면 색인한다(2026-09-08). 등급은 목록·홈 노출을 가르는
  // 기준이고, 색인 여부는 페이지에 읽을 내용이 있느냐로 판단한다. 종전에는 등급만으로
  // noindex를 걸어, 네이버가 구 URL을 301로 따라와 도착한 곳이 색인 불가라 URL 교체가
  // 진행되지 않았다(웹마스터 '리다이렉션된 페이지' 진단 108건 중 41건이 이 경우).
  const robots = (dupCanonical || isNoindex(brand) || renderedChars < RENDERED_THIN_THRESHOLD) ? "noindex,follow" : "index,follow";
  // 신선도 원장은 robots까지 보고 판정하므로 robots를 먼저 확정한 뒤 호출한다.
  const dates = pageDates(slug, contentHash(text), robots);
  bodyHtml = bodyHtml.replace("__UPDATED__", `<p class="page-updated">최종 업데이트 <time datetime="${dates.modified}">${koDate(dates.modified)}</time></p>`);
  renderedLen.set(slug, dupCanonical ? 0 : renderedChars);
  tierOf.set(slug, directory ? "directory" : "listed");
  const canonical = dupCanonical || url;
  const ogImage = brand.logo ? absAsset(brand.logo) : (brandImage(brand) || undefined);

  return shell({
    title, desc, canonical, ogImage, ogType: "article", robots, prefix: "../", active: "ganada",
    jsonLd: jsonLd(brand, faq, dates, url), bodyHtml, bodyClass: "brand-page",
    alternates: EN_SLUGS.has(slug) && robots === "index,follow" && canonical === url ? [{ hreflang: "ko", href: url }, { hreflang: "en", href: `${ORIGIN}/en/brand/${encodeURIComponent(slug)}.html` }, { hreflang: "x-default", href: url }] : [],
  });
}

// ---- run ----
const outDir = sampleSlugs ? "/tmp/ssg-brand-sample" : path.join(ROOT, "brand");
fs.mkdirSync(outDir, { recursive: true });
const list = sampleSlugs ? BRANDS.filter(b => sampleSlugs.includes(urlSlugOf(b))) : BRANDS;
let written = 0, unchanged = 0, failed = 0;
for (const b of list) {
  try {
    const html = pageHtml(b);
    const out = path.join(outDir, `${urlSlugOf(b)}.html`);
    // 내용이 같으면 다시 쓰지 않는다(sitemap lastmod = mtime 이므로 전량 덮어쓰기는 거짓 신호).
    if (fs.existsSync(out) && fs.readFileSync(out, "utf8") === html) { unchanged++; continue; }
    fs.writeFileSync(out, html);
    written++;
  } catch (e) {
    failed++;
    console.error(`FAIL ${urlSlugOf(b)}: ${e.stack || e.message}`);
  }
}
console.log(`wrote ${written} pages, ${unchanged} unchanged, ${failed} failed → ${outDir}`);

if (!sampleSlugs) {
  // 데이터에서 사라진 브랜드의 고아 페이지를 지운다(배포는 --delete 미러링이지만 로컬 QA가 먼저 본다).
  const valid = new Set(BRANDS.map(b => `${urlSlugOf(b)}.html`));
  let orphans = 0;
  for (const f of fs.readdirSync(outDir).filter(f => f.endsWith(".html"))) {
    if (!valid.has(f)) { fs.unlinkSync(path.join(outDir, f)); orphans++; }
  }
  if (orphans) console.log(`고아 페이지 삭제 ${orphans}건`);

  fs.mkdirSync(path.join(ROOT, "reports"), { recursive: true });
  fs.writeFileSync(DATES_PATH, JSON.stringify(dateLedger, null, 1));
  const changedToday = Object.values(dateLedger.pages).filter(p => p.modified === TODAY).length;
  console.log(`page-dates: ${Object.keys(dateLedger.pages).length}건 원장, 오늘 갱신 ${changedToday}건`);

  const thin = BRANDS
    .filter(b => (renderedLen.get(urlSlugOf(b)) ?? 0) < RENDERED_THIN_THRESHOLD)
    .map(b => ({ slug: urlSlugOf(b), name: b.name, industry: b.industry || null, renderedChars: renderedLen.get(urlSlugOf(b)) ?? 0, sectionChars: bodyTextLength(b), tier: tierOf.get(urlSlugOf(b)) }))
    .sort((a, b) => a.renderedChars - b.renderedChars);
  const directory = BRANDS.filter(b => isNoindex(b)).map(b => urlSlugOf(b));
  const noindexSlugs = [...new Set([...thin.map(t => t.slug), ...directory])];
  fs.writeFileSync(path.join(ROOT, "reports", "thin-pages.json"), JSON.stringify({
    threshold: RENDERED_THIN_THRESHOLD,
    basis: "rendered main text (excludes header/footer/aside/related) + directory tier",
    total: BRANDS.length,
    noindexed: noindexSlugs.length,
    thinCount: thin.length,
    directoryCount: directory.length,
    slugs: noindexSlugs,
    directorySlugs: directory,
    pages: thin,
  }, null, 1));
  console.log(`noindex: thin ${thin.length} + directory ${directory.length} → ${noindexSlugs.length}/${BRANDS.length} (reports/thin-pages.json)`);
  console.log("run scripts/build-seo-extras.mjs next to regenerate hubs + sitemap");
}
