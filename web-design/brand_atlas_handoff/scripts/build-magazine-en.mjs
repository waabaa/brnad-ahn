// 아틀라스 매거진 영문판 빌더 — content/magazine-en/*.md → en/magazine/index.html, en/magazine/<en-slug>.html
//
// 한글 원고(content/magazine)의 번역본이다. 공개일·호·표지·브랜드 목록은 한글 원고에서 물려받고(loadTranslations),
// 번역이 한글 원고와 같은 브랜드·숫자를 쓰는지 verifyTranslation()이 확인한다 — 어긋나면 빌드를 멈춘다.
// 브랜드 링크는 한글 브랜드 페이지로 간다(브랜드 사전 자체는 번역하지 않는다 — 다국어 계획 §1단계).
//
// 순서: build-magazine → build-magazine-en → build-seo-extras (sitemap이 영문 기사 목록을 읽는다).
// Usage: node scripts/build-magazine-en.mjs [--preview]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { ORIGIN, latinName, koreanName, urlSlugOf } from "./lib/brand-seo.mjs";
import { esc, page } from "./lib/page-shell.mjs";
import { hasLogo } from "./lib/archive.mjs";
import { assetHref, brandHref } from "./lib/markup.mjs";
import { loadArticles, loadTranslations, verifyTranslation, referencedSlugs, readingMinutesEn } from "./lib/magazine.mjs";

const PREVIEW = process.argv.includes("--preview");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/brand-atlas.json"), "utf8"));
const bySlug = new Map();
for (const b of DATA.allBrands) { bySlug.set(urlSlugOf(b), b); if (b.slug && !bySlug.has(b.slug)) bySlug.set(b.slug, b); }
const OUT = path.join(ROOT, "en/magazine");
const P = "../../"; // en/magazine/ → 사이트 루트
export const MAG_EN_CSS_V = "20261117b";
const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,600..900&family=Hahmlet:wght@300..700&display=swap">`;
const extraHead = `${FONTS}<link rel="stylesheet" href="${P}magazine.css?v=${MAG_EN_CSS_V}">`;

const writeIfChanged = (file, html) => {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === html) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  return true;
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDate = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}, ${d.slice(0, 4)}`;
const monthOf = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const issueLabel = (n) => `No.${String(n).padStart(2, "0")}`;
const enName = (b) => latinName(b) || b.name || koreanName(b);

// ─── 영문 셸 ───────────────────────────────────────────────────────────────
const LOGO = `<a class="logo" href="./"><span class="logo-mark"></span><span>Brand Atlas<small>ATLAS MAGAZINE</small></span></a>`;
function enHeader(koHref) {
  return `<header class="site-header"><div class="bar">${LOGO}<nav class="nav" aria-label="Main"><a class="active" aria-current="page" href="./">Magazine</a><a href="${P}index.html" hreflang="ko" lang="ko">한국어 사이트</a>${koHref ? `<a href="${koHref}" hreflang="ko" lang="ko">한국어로 읽기</a>` : ""}</nav></div></header>`;
}
const enFooter = () => `<footer class="site-footer"><div class="inner"><div class="brand">${LOGO}<p>Brand Atlas is a Korean-language brand dictionary. Atlas Magazine reads across its entries: who drew a logo, why a company changed its name, which colors a brand chose. Facts come only from the entries.</p></div><div><h4>Read</h4><ul><li><a href="./">Atlas Magazine</a></li><li><a href="${P}index.html" hreflang="ko" lang="ko">브랜드 아틀라스 (Korean)</a></li><li><a href="${P}pages/about.html" hreflang="ko" lang="ko">About (Korean)</a></li></ul></div></div></footer>`;

// ─── 본문 렌더 ─────────────────────────────────────────────────────────────
function inline(s) {
  return esc(s).replace(/\[([^\]]+)\]\(brand:([a-z0-9-]+)\)/g, (_, t, slug) => {
    const b = bySlug.get(slug);
    return `<a class="bl" href="${brandHref(b, P)}" hreflang="ko">${t}</a>`;
  });
}
function logoTile(b) {
  const name = enName(b);
  const img = hasLogo(b) ? `<img src="${assetHref(b.logo, P)}" alt="${esc(name)} logo" loading="lazy" decoding="async">` : `<span class="wm">${esc(name)}</span>`;
  return `<a class="mount" href="${brandHref(b, P)}" hreflang="ko"><span class="art">${img}</span><span class="cap">${esc(name)}</span></a>`;
}
const castOf = (a) => referencedSlugs(a).map(s => bySlug.get(s)).filter(Boolean);
const paletteOf = (bs, max = 28) => [...new Set(bs.flatMap(b => (b.brandArchive?.colors || []).map(c => String(c.hex || "").toUpperCase())).filter(h => /^#[0-9A-F]{6}$/.test(h)))].slice(0, max);

// '함께 읽기' — 한글판과 같은 규칙(링크한 브랜드의 산업을 다른 기사가 3곳 이상 다뤘을 때). 산업명은 한글 데이터라 영문에는 싣지 않고 브랜드 수만 쓴다.
const MAX_XREF = 3, MIN_XREF_BRANDS = 3;
const BROAD_INDUSTRY = new Set(["브랜드·비즈니스"]);
const industryTally = (y) => { const m = new Map(); for (const b of castOf(y)) if (b.industry) m.set(b.industry, (m.get(b.industry) || 0) + 1); return m; };
function xrefFor(a, slugs, used, articles) {
  let best = null;
  for (const s of slugs) {
    const ind = bySlug.get(s)?.industry;
    if (!ind || BROAD_INDUSTRY.has(ind)) continue;
    for (const y of articles) {
      if (y === a || used.has(y.slug)) continue;
      const n = industryTally(y).get(ind) || 0;
      if (n < MIN_XREF_BRANDS) continue;
      if (!best || n > best.n || (n === best.n && y.date > best.y.date)) best = { y, n };
    }
  }
  return best;
}

function renderBody(a, counter, articles) {
  const out = [];
  const usedX = new Set();
  for (const blk of a.body.split(/\n{2,}/)) {
    const t = blk.trim();
    if (!t) continue;
    if (t.startsWith("## ")) { out.push(`<h2 id="s${out.length}">${inline(t.slice(3).trim())}</h2>`); continue; }
    const cmd = /^::(plate|palette|quote)\s+([^|]+?)(?:\s*\|\s*([\s\S]+))?$/.exec(t);
    if (cmd) {
      const [, kind, arg, cap = ""] = cmd;
      if (kind === "plate") {
        const bs = arg.split(",").map(s => bySlug.get(s.trim())).filter(Boolean);
        const n = ++counter.plate;
        out.push(`<figure class="plate n${Math.min(bs.length, 6)}"><div class="board">${bs.map(logoTile).join("")}</div><figcaption><span class="pl">Plate ${n}</span>${inline(cap)}</figcaption></figure>`);
      } else if (kind === "palette") {
        const b = bySlug.get(arg.trim());
        const cols = (b.brandArchive?.colors || []).map(c => c.hex).filter(Boolean);
        const n = ++counter.plate;
        out.push(`<figure class="swatch"><div class="strip">${cols.map(h => `<span style="--c:${esc(h)}"><i>${esc(h)}</i></span>`).join("")}</div><figcaption><span class="pl">Plate ${n}</span>${inline(cap)}</figcaption></figure>`);
      } else {
        out.push(`<blockquote class="pull"><p>${inline(arg.trim())}</p>${cap ? `<cite>${inline(cap.trim())}</cite>` : ""}</blockquote>`);
      }
      continue;
    }
    out.push(`<p>${inline(t.replace(/\n/g, " "))}</p>`);
    if (usedX.size < MAX_XREF) {
      const linked = [...t.matchAll(/\]\(brand:([a-z0-9-]+)\)/g)].map(m => m[1]);
      const x = linked.length ? xrefFor(a, [...new Set(linked)], usedX, articles) : null;
      if (x) {
        usedX.add(x.y.slug);
        out.push(`<aside class="xref" aria-label="Related reading"><span class="k">Related reading</span><a href="${x.y.slug}.html">${esc(x.y.title)}</a><small>Covers ${x.n} brands from the same industry</small></aside>`);
      }
    }
  }
  return out.join("\n");
}

function relatedFor(a, pool, exclude) {
  const mine = new Set(referencedSlugs(a));
  const day = (d) => Date.parse(d) / 864e5;
  return pool.filter(x => x !== a && !exclude.includes(x))
    .map(x => ({ x, overlap: referencedSlugs(x).filter(s => mine.has(s)).length, kick: x.kicker === a.kicker ? 1 : 0, gap: Math.abs(day(x.date) - day(a.date)) }))
    .sort((p, q) => q.overlap - p.overlap || q.kick - p.kick || p.gap - q.gap || p.x.slug.localeCompare(q.x.slug))
    .slice(0, 3).map(r => r.x);
}

const koUrl = (a) => `${ORIGIN}/magazine/${a.koSlug}.html`;
const enUrl = (a) => `${ORIGIN}/en/magazine/${a.slug}.html`;
const alternatesFor = (a) => [{ hreflang: "ko", href: koUrl(a) }, { hreflang: "en", href: enUrl(a) }, { hreflang: "x-default", href: koUrl(a) }];

function articleJsonLd(a, cast) {
  const url = enUrl(a);
  return JSON.stringify({ "@context": "https://schema.org", "@graph": [
    { "@type": "Article", headline: a.title, description: a.dek, url, datePublished: a.date, dateModified: a.modified || a.date, inLanguage: "en",
      translationOfWork: { "@type": "Article", headline: a.koTitle, url: koUrl(a), inLanguage: "ko-KR" },
      author: { "@type": "Organization", name: "Brand Atlas Editorial", url: `${ORIGIN}/pages/about.html` },
      publisher: { "@type": "Organization", name: "Brand Atlas", url: `${ORIGIN}/`, logo: { "@type": "ImageObject", url: `${ORIGIN}/assets/objects/brand_atlas_logo_mark.png` } },
      isPartOf: { "@type": "PublicationIssue", issueNumber: String(a.issue), isPartOf: { "@type": "Periodical", name: "Atlas Magazine" } },
      mentions: cast.map(b => ({ "@type": "Brand", name: enName(b), url: `${ORIGIN}/brand/${encodeURIComponent(urlSlugOf(b))}.html` })) },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Atlas Magazine", item: `${ORIGIN}/en/magazine/` },
      { "@type": "ListItem", position: 2, name: a.title, item: url }] },
  ] });
}

// ─── 빌드 ─────────────────────────────────────────────────────────────────
const ko = loadArticles(ROOT, { includeFuture: PREVIEW });
const articles = loadTranslations(ROOT, ko);
let failed = 0;
for (const a of articles) {
  const errs = verifyTranslation(a, ko.find(k => k.slug === a.koSlug), bySlug);
  if (errs.length) { failed++; console.error(`✗ ${a.slug} (← ${a.koSlug})\n  ${errs.join("\n  ")}`); }
}
if (failed) { console.error(`번역 원고 ${failed}건이 검증을 통과하지 못했습니다 — 영문 매거진을 빌드하지 않습니다.`); process.exit(1); }

const written = [];
articles.forEach((a, i) => {
  const cast = castOf(a);
  const prev = articles[i - 1], next = articles[i + 1];
  const hero = (a.cover || []).map(s => bySlug.get(s)).filter(Boolean);
  const band = paletteOf(cast);
  const crumbs = `<nav class="crumbs" aria-label="Breadcrumb"><a href="./">Atlas Magazine</a> <span>›</span> <b>${esc(a.title)}</b></nav>`;
  const rel = relatedFor(a, articles, [prev, next].filter(Boolean));
  const body = `<article class="mag-article">
<header class="opener"><div class="mw">${crumbs}
<p class="eyebrow"><a href="./">Atlas Magazine</a><span>${issueLabel(a.issue)}</span><span>${esc(a.kicker)}</span></p>
<h1>${esc(a.title)}</h1><p class="dek">${esc(a.dek)}</p>
<p class="byline"><span>Brand Atlas Editorial</span><time datetime="${a.date}">${longDate(a.date)}</time><span>${readingMinutesEn(a)} min read</span><span>${cast.length} brands</span></p></div>
${hero.length ? `<div class="hero-board mw-wide" style="--n:${hero.length}">${hero.map(logoTile).join("")}</div>` : ""}
${band.length >= 6 ? `<div class="band" aria-hidden="true">${band.map(h => `<span style="--c:${h}"></span>`).join("")}</div>` : ""}
</header>
<div class="mw article-grid"><div class="prose">${renderBody(a, { plate: 0 }, articles)}
<aside class="source"><h2>Sources</h2><p>The facts in this article come from the brand entries in Brand Atlas, a Korean-language brand dictionary. Years, names and color values are only those recorded in the entries and their archive material. Brand links lead to the Korean entries. <a href="${koUrl(a)}" hreflang="ko" lang="ko">Read the original Korean article</a>.</p></aside></div>
<aside class="cast" aria-label="Brands in this article"><h2>Brands in this article</h2><ul>${cast.map(b => `<li><a href="${brandHref(b, P)}" hreflang="ko">${hasLogo(b) ? `<img src="${assetHref(b.logo, P)}" alt="" loading="lazy" decoding="async">` : `<span class="dot"></span>`}<span>${esc(enName(b))}</span></a></li>`).join("")}</ul></aside></div>
${rel.length ? `<aside class="more-reads mw" aria-labelledby="mr-${a.slug}"><h2 id="mr-${a.slug}"><span>Keep reading</span>More from the magazine</h2><ul>${rel.map(r => `<li><a href="${r.slug}.html"><span class="k">${esc(r.kicker)} · ${issueLabel(r.issue)}</span><b>${esc(r.title)}</b><p>${esc(r.dek)}</p></a></li>`).join("")}</ul></aside>` : ""}
<nav class="next mw" aria-label="More articles">${prev ? `<a class="prev" href="${prev.slug}.html"><small>Previous</small><b>${esc(prev.title)}</b></a>` : "<span></span>"}${next ? `<a class="nxt" href="${next.slug}.html"><small>Next</small><b>${esc(next.title)}</b></a>` : `<a class="nxt" href="./#issue-${a.issue}"><small>${issueLabel(a.issue)}</small><b>Back to contents</b></a>`}</nav>
</article>`;
  const ogImage = hero[0] && hasLogo(hero[0]) ? `${ORIGIN}/${String(hero[0].logo).replace(/^\.?\//, "")}` : undefined;
  const html = page({ title: `${a.title} | Atlas Magazine`, desc: a.dek, canonical: enUrl(a), bodyHtml: body, jsonLd: articleJsonLd(a, cast), ogType: "article", ogImage, extraHead, bodyClass: "mag", prefix: P, lang: "en", alternates: alternatesFor(a), headerHtml: enHeader(koUrl(a)), footerHtml: enFooter() });
  if (writeIfChanged(path.join(OUT, `${a.slug}.html`), html)) written.push(a.slug);
});

if (articles.length) {
  const issue = Math.max(...articles.map(a => a.issue));
  const inIssue = articles.filter(a => a.issue === issue);
  const cover = inIssue[0];
  const coverCast = (cover.cover || []).map(s => bySlug.get(s)).filter(Boolean);
  const band = paletteOf(inIssue.flatMap(castOf), 40);
  const url = `${ORIGIN}/en/magazine/`;
  const logos = (a) => castOf(a).filter(hasLogo).slice(0, 4).map(b => `<img src="${assetHref(b.logo, P)}" alt="" loading="lazy" decoding="async">`).join("");
  const card = (a, i) => `<a class="story s${i}" href="${a.slug}.html"><span class="no">${String(a.order).padStart(2, "0")}</span><span class="k">${esc(a.kicker)}</span><b>${esc(a.title)}</b><p>${esc(a.dek)}</p><span class="logos">${logos(a)}</span></a>`;
  const archCard = (a) => `<a class="arch" href="${a.slug}.html"><span class="k">${esc(a.kicker)}</span><b>${esc(a.title)}</b><p>${esc(a.dek)}</p><span class="meta"><time datetime="${a.date}">${longDate(a.date)}</time><span>${readingMinutesEn(a)} min read</span></span><span class="logos">${logos(a)}</span></a>`;
  const pastNos = [...new Set(articles.map(a => a.issue))].filter(n => n !== issue).sort((x, y) => y - x);
  const pastHtml = pastNos.map(n => {
    const list = articles.filter(a => a.issue === n).sort((x, y) => x.order - y.order);
    return `<section class="past-issue" id="issue-${n}" aria-labelledby="ph-${n}"><h3 id="ph-${n}"><span class="red">${issueLabel(n)}</span>${monthOf(list[0].date)}<small>${list.length} articles</small></h3><div class="arch-grid">${list.map(archCard).join("")}</div></section>`;
  }).join("");
  const body = `<section class="cover"><div class="mw-wide">
<p class="masthead" aria-label="Atlas Magazine"><span>Atlas</span><span>Magazine</span></p>
<p class="issue-line"><span class="red">${issueLabel(issue)}</span><span>${monthOf(cover.date)}</span><span>Reading brands, from Brand Atlas</span><time datetime="${cover.date}">Published ${longDate(cover.date)}</time></p>
<a class="cover-story" href="${cover.slug}.html"><div class="cs-text"><span class="k">Cover story</span><h1>${esc(cover.title)}</h1><p>${esc(cover.dek)}</p><span class="go">Read the article</span></div><div class="cs-board">${coverCast.slice(0, 9).map(b => `<span class="mount"><span class="art">${hasLogo(b) ? `<img src="${assetHref(b.logo, P)}" alt="${esc(enName(b))} logo">` : `<span class="wm">${esc(enName(b))}</span>`}</span></span>`).join("")}</div></a>
${band.length >= 6 ? `<div class="band tall" role="img" aria-label="${band.length} real brand colors from this issue"><span class="band-label">Colors of this issue — ${band.length} brand palette colors</span>${band.map(h => `<span style="--c:${h}" title="${h}"></span>`).join("")}</div>` : ""}
</div></section>
<section class="toc-sec" id="issue-${issue}"><div class="mw-wide"><h2 class="sec-h"><span>In this issue</span>Contents</h2><div class="stories">${inIssue.map(card).join("")}</div></div></section>
${pastNos.length ? `<section class="archive-sec"><div class="mw-wide"><h2 class="sec-h"><span>Back issues</span>Earlier issues</h2>${pastHtml}</div></section>` : ""}
<section class="about-mag"><div class="mw-wide"><h2>About Atlas Magazine</h2><p>Atlas Magazine reads across the entries of Brand Atlas, a Korean-language brand dictionary. Placing several brands side by side shows patterns a single entry cannot: who drew a logo, why a company renamed itself, which colors a brand chose. Every fact comes from the entries. The English edition translates the Korean articles; brand links lead to the Korean entries.</p></div></section>`;
  const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@type": "CollectionPage", name: "Atlas Magazine", url, inLanguage: "en", hasPart: [...articles].reverse().map(a => ({ "@type": "Article", headline: a.title, url: enUrl(a) })) });
  const alternates = [{ hreflang: "ko", href: `${ORIGIN}/magazine/` }, { hreflang: "en", href: url }, { hreflang: "x-default", href: `${ORIGIN}/magazine/` }];
  const html = page({ title: `Atlas Magazine ${issueLabel(issue)} — ${cover.title} | Brand Atlas`, desc: `${monthOf(cover.date)}. ${inIssue.map(a => a.title).join(" · ")}`, canonical: url, bodyHtml: body, jsonLd, extraHead, bodyClass: "mag mag-index", prefix: P, lang: "en", alternates, headerHtml: enHeader(`${ORIGIN}/magazine/`), footerHtml: enFooter() });
  if (writeIfChanged(path.join(OUT, "index.html"), html)) written.push("index");
}
if (fs.existsSync(OUT)) for (const f of fs.readdirSync(OUT)) if (f.endsWith(".html") && f !== "index.html" && !articles.some(a => `${a.slug}.html` === f)) fs.rmSync(path.join(OUT, f));
console.log(`magazine-en: 기사 ${articles.length}건, 갱신 ${written.length}건${written.length ? ` (${written.join(", ")})` : ""}`);
