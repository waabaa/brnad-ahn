// 브랜드 영문판 빌더 — content/brands-en/*.json → en/brand/<slug>.html, en/brand/index.html, en/index.html
//
// 번역이 저장된 브랜드만 만든다(하루 20곳씩 늘어난다). 번역은 한국어 항목 밖으로 나가지 않는다(translate-brands-en 이 검증).
// 순서: build-brand-pages → build-magazine → build-magazine-en → build-brand-pages-en → build-seo-extras (sitemap-en.xml 이 이 결과를 읽는다).
// Usage: node scripts/build-brand-pages-en.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ORIGIN, koreanName, latinName, urlSlugOf, countryOf, foundedYear } from "./lib/brand-seo.mjs";
import { esc, page } from "./lib/page-shell.mjs";
import { hasLogo } from "./lib/archive.mjs";
import { assetHref } from "./lib/markup.mjs";
import { enHeader, enFooter } from "./lib/en-shell.mjs";
import { loadEnBrands, loadEnDemand, enBrandTitle, COUNTRY_EN, enBrandUrl } from "./lib/brand-en.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/brand-atlas.json"), "utf8"));
const bySlug = new Map();
for (const b of DATA.allBrands) { const s = urlSlugOf(b); if (!bySlug.has(s)) bySlug.set(s, b); }
const OUT = path.join(ROOT, "en/brand");
const DEMAND = loadEnDemand(ROOT);
const P = "../../";
const EN_CSS_V = "20261202a";
const extraHead = `<link rel="stylesheet" href="${P}assets/en.css?v=${EN_CSS_V}">`;

const writeIfChanged = (file, html) => {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === html) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  return true;
};
const SECTION_TITLES = {
  overview: (n) => `What is ${n}?`,
  origin: (n) => `How did ${n} begin and grow?`,
  identity: (n) => `What is the brand identity of ${n}?`,
  products: (n) => `What does ${n} make and offer?`,
  people: (n) => `Who built and led ${n}?`,
  current: (n) => `Where does ${n} stand today?`,
  external: () => "More to know",
};
const paras = (t) => String(t).split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => `<p>${esc(s)}</p>`).join("");
const cut = (s, n) => { const t = String(s).replace(/\s+/g, " ").trim(); if (t.length <= n) return t; const c = t.slice(0, n); return c.slice(0, Math.max(c.lastIndexOf(". ") + 1, c.lastIndexOf(" "))).replace(/[,;:\s]+$/, "") + (c.includes(". ") ? "" : "…"); };

const translations = loadEnBrands(ROOT);
const items = [];
for (const [slug, tr] of translations) {
  const b = bySlug.get(slug);
  if (!b || countryOf(b) !== "한국") continue; // 데이터가 바뀌어 대상에서 빠진 브랜드는 만들지 않는다
  const nameEn = tr.nameEn || latinName(b) || tr.nameKo || b.name, nameKo = tr.nameKo || koreanName(b);
  items.push({ slug, b, tr, nameEn, nameKo });
}
items.sort((x, y) => x.nameEn.localeCompare(y.nameEn, "en"));

const logoOf = (it, { eager = false } = {}) => hasLogo(it.b)
  ? `<img src="${assetHref(it.b.logo, P)}" alt="${esc(it.nameEn)} logo" width="240" height="180"${eager ? "" : ' loading="lazy"'} decoding="async">`
  : `<span class="brand-wordmark"><strong>${esc(it.nameEn)}</strong></span>`;
const card = (it) => `<a class="tile" href="${encodeURIComponent(it.slug)}.html"><span class="art">${logoOf(it)}</span><span class="txt"><b>${esc(it.nameEn)}</b>${it.nameKo && it.nameKo !== it.nameEn ? `<small lang="ko">${esc(it.nameKo)}</small>` : ""}${it.tr.industry ? `<em>${esc(it.tr.industry)}</em>` : ""}</span></a>`;
const koUrl = (it) => `${ORIGIN}/brand/${encodeURIComponent(it.slug)}.html`;
const alternates = (it) => [{ hreflang: "ko", href: koUrl(it) }, { hreflang: "en", href: enBrandUrl(it.slug) }, { hreflang: "x-default", href: koUrl(it) }];

function relatedOf(it) {
  const same = items.filter(x => x !== it && x.tr.industry && x.tr.industry === it.tr.industry);
  const rest = items.filter(x => x !== it && !same.includes(x));
  return [...same, ...rest].slice(0, 6);
}

function jsonLd(it, desc) {
  const b = it.b, url = enBrandUrl(it.slug), y = foundedYear(b);
  const same = (b.entityLinks && b.entityLinks.sameAs) || [];
  return JSON.stringify({ "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", name: it.nameEn, ...(it.nameKo && it.nameKo !== it.nameEn ? { alternateName: [it.nameKo] } : {}), description: desc, url,
      ...(y ? { foundingDate: String(y) } : {}), ...(same.length ? { sameAs: same } : {}), ...(hasLogo(b) ? { logo: `${ORIGIN}/${String(b.logo).replace(/^\.?\//, "")}` } : {}),
      foundingLocation: { "@type": "Country", name: COUNTRY_EN["한국"] } },
    { "@type": "WebPage", url, inLanguage: "en", name: `${it.nameEn} — Brand Atlas`, isPartOf: { "@type": "WebSite", name: "Brand Atlas", url: `${ORIGIN}/en/` }, dateModified: it.tr.translatedAt, translationOfWork: { "@type": "WebPage", url: koUrl(it), inLanguage: "ko-KR" } },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Korean brands", item: `${ORIGIN}/en/brand/` },
      { "@type": "ListItem", position: 2, name: it.nameEn, item: url }] },
  ] });
}

const written = [];
for (const it of items) {
  const { b, tr, nameEn, nameKo } = it;
  const dupOfLead = (k) => k === "overview" && tr.sections[k].replace(/\s+/g, " ").trim().startsWith(tr.lead.replace(/\s+/g, " ").trim()) && tr.sections[k].length - tr.lead.length < 60;
  const sections = Object.keys(SECTION_TITLES).filter(k => tr.sections && tr.sections[k] && !dupOfLead(k)).map(k => `<section id="${k}"${k === "overview" ? ' class="feature"' : ""}><h2>${esc(SECTION_TITLES[k](nameEn))}</h2><div class="prose">${paras(tr.sections[k])}</div></section>`);
  if (tr.timeline && tr.timeline.length) sections.push(`<section id="timeline" class="timeline"><h2>${esc(nameEn)} timeline</h2><ol class="en-timeline">${tr.timeline.map(t => `<li><b>${t.year}</b><span>${esc(t.text)}</span></li>`).join("")}</ol></section>`);
  const rel = relatedOf(it);
  const related = rel.length ? `<section id="related" class="related"><h2>More Korean brands</h2><div class="tiles">${rel.map(card).join("")}</div></section>` : "";
  const site = b.facts?.officialWebsite || b.officialWebsite;
  const y = foundedYear(b);
  const rows = [];
  if (nameKo && nameKo !== nameEn) rows.push(["Korean name", `<span lang="ko">${esc(nameKo)}</span>`]);
  if (tr.industry) rows.push(["Industry", esc(tr.industry)]);
  rows.push(["Origin", esc(COUNTRY_EN["한국"])]);
  if (y) rows.push(["Founded", String(y)]);
  if (site && /^https?:\/\//.test(site)) { let host = site; try { host = new URL(site).hostname.replace(/^www\./, ""); } catch {} rows.push(["Official site", `<a href="${esc(site)}" rel="noopener nofollow" target="_blank">${esc(host)}</a>`]); }
  const facts = `<div class="facts"><h2>Brand facts</h2><table><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join("")}</tbody></table><p class="src">Translated from the Korean entry. <a href="${koUrl(it)}" hreflang="ko" lang="ko">한국어 항목 보기</a></p></div>`;
  const toc = `<nav class="toc" aria-label="Contents"><h2>Contents</h2><ol>${[...sections.map(s => /id="(\w+)"/.exec(s)[1]), ...(rel.length ? ["related"] : [])].map(id => `<li><a href="#${id}">${esc(id === "timeline" ? "Timeline" : id === "related" ? "More Korean brands" : SECTION_TITLES[id](nameEn).replace(/^What is (.+)\?$/, "About $1"))}</a></li>`).join("")}</ol></nav>`;
  const desc = cut(tr.lead, 155);
  const body = `<div class="brand-head"><div class="wrap"><div class="grid"><div class="info"><nav class="crumbs" aria-label="Breadcrumb"><a href="./">Korean brands</a> <span>›</span> <b>${esc(nameEn)}</b></nav><h1>${esc(nameEn)}${nameKo && nameKo !== nameEn ? ` <small class="h1-en" lang="ko">${esc(nameKo)}</small>` : ""}</h1><p class="lead">${esc(tr.lead)}</p><div class="meta">${tr.industry ? `<span class="chip">${esc(tr.industry)}</span>` : ""}<span class="chip">${esc(COUNTRY_EN["한국"])}</span></div></div><div class="logo-panel${hasLogo(b) ? "" : " is-wordmark"}">${logoOf(it, { eager: true })}</div></div></div></div><div class="wrap brand-body"><div class="brand-main" id="brandPage">${sections.join("")}${related}</div><aside class="aside">${facts}${toc}</aside></div>`;
  const ogImage = hasLogo(b) ? `${ORIGIN}/${String(b.logo).replace(/^\.?\//, "")}` : undefined;
  const html = page({ title: enBrandTitle({ nameEn, nameKo, tr, demand: DEMAND[it.slug] }), desc, canonical: enBrandUrl(it.slug), bodyHtml: body, jsonLd: jsonLd(it, desc), ogImage, extraHead, prefix: P, lang: "en", alternates: alternates(it), headerHtml: enHeader(P, koUrl(it), "brands"), footerHtml: enFooter(P) });
  if (writeIfChanged(path.join(OUT, `${it.slug}.html`), html)) written.push(it.slug);
}

// 목록(en/brand/) — 번역된 브랜드 전부. 크롤러가 새 페이지를 이 목록에서 발견한다.
const listUrl = `${ORIGIN}/en/brand/`;
const listBody = `<div class="brand-head"><div class="wrap"><div class="info"><nav class="crumbs" aria-label="Breadcrumb"><a href="${P}en/">Brand Atlas</a> <span>›</span> <b>Korean brands</b></nav><h1>Korean brands</h1><p class="lead">The histories, identities and logos of ${items.length} brands that began in Korea, translated from the Korean entries of Brand Atlas. New brands are added every day.</p></div></div></div><div class="wrap"><div class="tiles">${items.map(card).join("")}</div></div>`;
const listJson = JSON.stringify({ "@context": "https://schema.org", "@type": "CollectionPage", name: "Korean brands", url: listUrl, inLanguage: "en", hasPart: items.map(it => ({ "@type": "WebPage", name: it.nameEn, url: enBrandUrl(it.slug) })) });
const listAlt = [{ hreflang: "ko", href: `${ORIGIN}/` }, { hreflang: "en", href: listUrl }, { hreflang: "x-default", href: `${ORIGIN}/` }];
if (items.length) writeIfChanged(path.join(OUT, "index.html"), page({ title: "Korean brands — histories, identities and logos | Brand Atlas", desc: `Histories, identities and logos of ${items.length} brands that began in Korea, translated from the Korean entries of Brand Atlas.`, canonical: listUrl, bodyHtml: listBody, jsonLd: listJson, extraHead, prefix: P, lang: "en", alternates: listAlt, headerHtml: enHeader(P, `${ORIGIN}/`, "brands"), footerHtml: enFooter(P) }) ) && written.push("brand/index");

// 영문판 첫 화면(en/) — 최근 번역분·매거진 안내.
const latest = [...items].sort((x, y) => y.tr.translatedAt.localeCompare(x.tr.translatedAt) || x.nameEn.localeCompare(y.nameEn)).slice(0, 12);
const homeUrl = `${ORIGIN}/en/`;
const homeBody = `<div class="brand-head"><div class="wrap"><div class="info"><h1>Brand Atlas <small class="h1-en">Korean brands in English</small></h1><p class="lead">Brand Atlas is a Korean-language brand dictionary. This English edition translates its entries on brands of Korean origin, a few every day, and the articles of Atlas Magazine.</p><div class="meta"><a class="chip" href="${P}en/brand/">Korean brands (${items.length})</a><a class="chip" href="${P}en/region/">Regions and local specialties</a><a class="chip" href="${P}en/magazine/">Atlas Magazine</a></div></div></div></div><div class="wrap"><section class="section"><h2>Recently added</h2><div class="tiles">${latest.map(it => card({ ...it }).replace('href="', 'href="brand/')).join("")}</div></section></div>`;
const homeAlt = [{ hreflang: "ko", href: `${ORIGIN}/` }, { hreflang: "en", href: homeUrl }, { hreflang: "x-default", href: `${ORIGIN}/` }];
if (items.length) writeIfChanged(path.join(ROOT, "en/index.html"), page({ title: "Brand Atlas — Korean brands in English", desc: "Histories, identities and logos of brands that began in Korea, translated from the Korean entries of Brand Atlas, plus Atlas Magazine.", canonical: homeUrl, bodyHtml: homeBody, jsonLd: JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: "Brand Atlas (English)", url: homeUrl, inLanguage: "en" }), extraHead, prefix: "../", lang: "en", alternates: homeAlt, headerHtml: enHeader("../", `${ORIGIN}/`, ""), footerHtml: enFooter("../") }).replaceAll('"../../', '"../')) && written.push("index");

// 번역이 없어진 페이지 정리
if (fs.existsSync(OUT)) for (const f of fs.readdirSync(OUT)) if (f.endsWith(".html") && f !== "index.html" && !items.some(it => `${it.slug}.html` === f)) fs.rmSync(path.join(OUT, f));
console.log(`brand-en: 번역 ${items.length}곳, 갱신 ${written.length}건`);
