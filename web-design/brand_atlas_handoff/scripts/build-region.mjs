// 지역 브랜드 빌더 — content/region/ → 지역/**/index.html, en/region/*.html
//
// 사실은 content/region 밖으로 나가지 않는다: 지리적표시 공식 등록 목록(gi.json), 그 특징 원문을 옮긴 설명(text.json),
// 광역 지자체 공식 누리집에서 확인한 도시브랜드(provinces.json). 근거가 없는 칸은 만들지 않는다.
// 검색어(2026-12-03 네이버 실측·구글 자동완성): 국문 "{지역} 특산물"·품목명, 영문 "{region} famous food / specialties", "what is {county} known for".
// Usage: node scripts/build-region.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ORIGIN } from "./lib/brand-seo.mjs";
import { esc, page, breadcrumbs, collectionJsonLd } from "./lib/page-shell.mjs";
import { enHeader, enFooter } from "./lib/en-shell.mjs";
import { loadRegion, koPath, enPath } from "./lib/region.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = loadRegion(ROOT);
if (!data) { console.log("region: content/region/gi.json 없음 — 건너뜀"); process.exit(0); }
const { items, provinces, nationwide, updated } = data;
const pages = provinces.filter(p => p.hasPage);
const CSS = (P) => `<link rel="stylesheet" href="${P}assets/region.css?v=20261203c">`;

const writeIfChanged = (file, html) => {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === html) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  return true;
};
const koDate = (d) => d ? d.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (m, y, mo, dd) => `${y}년 ${Number(mo)}월 ${Number(dd)}일`) : "";
const enDate = (d) => d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
const CAT = { agri: ["농산물", "Agricultural"], fish: ["수산물", "Fishery"], forest: ["임산물", "Forest"] };
const short = (county) => county.length > 2 ? county.replace(/[시군]$/, "") : county;
const shortEn = (countyEn) => countyEn.replace(/ (County|District)$/, "");
const countyAnchor = (county) => county ? `c-${county}` : "c-province";
const byCounty = (list) => {
  const map = new Map();
  for (const x of list) { if (!map.has(x.county)) map.set(x.county, []); map.get(x.county).push(x); }
  return [...map].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "ko"));
};
const names = (list, key, n = 4) => list.slice(0, n).map(x => x[key]).filter(Boolean);
const url = (lang, p, c) => `${ORIGIN}${lang === "en" ? enPath(p, c) : encodeURI(koPath(p, c))}`;
const alternates = (p, c) => [{ hreflang: "ko", href: url("ko", p, c) }, { hreflang: "en", href: url("en", p, c) }, { hreflang: "x-default", href: url("ko", p, c) }];
const extLink = (href, label) => href && /^https?:\/\//.test(href) ? `<a href="${esc(href)}" rel="noopener nofollow" target="_blank">${esc(label)}</a>` : "";

const SOURCES = {
  ko: `<p class="src">지리적표시: 국립농산물품질관리원 지리적표시 등록현황(공공데이터, 2026년 3월 17일 기준)·국립수산물품질관리원 지리적표시 등록현황${items.some(x => x.cat === "forest") ? "·산림청 임산물 지리적표시 등록현황" : ""}. 등록 이후 단체나 대상 지역이 바뀌었을 수 있어 정확한 현황은 해당 기관에서 확인하세요. 도시브랜드는 각 지자체 공식 누리집을 따랐습니다.</p>`,
  en: `<p class="src">Geographical indications: official registration lists of the National Agricultural Products Quality Management Service (as of 17 March 2026) and the National Fishery Products Quality Management Service${items.some(x => x.cat === "forest") ? ", and the Korea Forest Service" : ""}. Registrants and areas may have changed since registration. City brands follow each government's official website.</p>`,
};

// ─── 품목 ──────────────────────────────────────────────────────────────
const productKo = (x) => {
  const rows = [["분류", `${CAT[x.cat][0]}${x.item ? ` · ${x.item}` : ""}`], ["등록", `지리적표시 ${x.no}${x.date ? `, ${koDate(x.date)}` : ""}`],
    [x.cat === "fish" ? "등록 단체 소재지" : "대상 지역", x.area], ["등록 단체", x.org]].filter(([, v]) => v);
  return `<article class="gi" id="${x.id}"><h3>${esc(x.nameKo)}${x.nameEn ? ` <small lang="en">${esc(x.nameEn)}</small>` : ""}</h3>${x.ko ? `<p>${esc(x.ko)}</p>` : ""}<dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></article>`;
};
const productEn = (x) => {
  const rows = [["Type", `${x.typeEn || ""}${x.typeEn ? " · " : ""}${CAT[x.cat][1]}`], ["Registration", `GI ${CAT[x.cat][1].toLowerCase()} No. ${x.no.replace(/\D/g, "")}${x.date ? `, ${enDate(x.date)}` : ""}`],
    ["Area", x.countyEn || (x.province === "nationwide" ? "Nationwide" : provinces.find(p => p.slug === x.province)?.en || "")]].filter(([, v]) => v);
  return `<article class="gi" id="${x.id}"><h3>${esc(x.nameEn || x.nameKo)} <small lang="ko">${esc(x.nameKo)}</small></h3>${x.en ? `<p>${esc(x.en)}</p>` : ""}<dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></article>`;
};

// ─── 지자체 브랜드 ─────────────────────────────────────────────────────
const logoImg = (p, P, alt) => {
  const file = p.brand?.logo?.file;
  return file && fs.existsSync(path.join(ROOT, "images/region", file))
    ? `<figure class="cb-logo"><img src="${P}images/region/${encodeURIComponent(file)}" alt="${esc(alt)}" width="320" height="180" decoding="async">${p.brand.logo.sourceUrl ? `<figcaption>${extLink(p.brand.logo.sourceUrl, alt.endsWith("logo") ? "Source: official website" : "출처: 공식 누리집")}</figcaption>` : ""}</figure>`
    : "";
};

function brandBlockKo(p, P) {
  const b = p.brand;
  if (!b) return "";
  const rows = [];
  if (b.cityBrand) rows.push(["도시브랜드", `<b lang="en">${esc(b.cityBrand.text)}</b> ${extLink(b.cityBrand.sourceUrl, "출처")}`]);
  if (b.slogan) rows.push([b.slogan.label || "시·도정 슬로건", `<b>${esc(b.slogan.text)}</b>${b.slogan.year ? ` (${b.slogan.year}년)` : ""}${b.slogan.meaningKo ? `<br>${esc(b.slogan.meaningKo)}` : ""} ${extLink(b.slogan.sourceUrl, "출처")}`]);
  if (b.mascot) rows.push(["캐릭터", `<b>${esc(b.mascot.nameKo)}</b>${b.mascot.descKo ? `<br>${esc(b.mascot.descKo)}` : ""} ${extLink(b.mascot.sourceUrl, "출처")}`]);
  for (const a of b.agriBrand || []) rows.push(["특산물 공동브랜드", `<b>${esc(a.nameKo)}</b>${a.descKo ? `<br>${esc(a.descKo)}` : ""} ${extLink(a.sourceUrl, "출처")}`]);
  if (b.officialSite) rows.push(["공식 누리집", extLink(b.officialSite, b.officialSite.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, ""))]);
  if (!rows.length) return "";
  return `<section class="section" id="city-brand"><h2>${esc(p.shortKo)} 도시브랜드·로고·캐릭터</h2><div class="cb">${logoImg(p, P, `${p.ko} 브랜드 로고`)}<dl class="cb-list">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></div></section>`;
}

function brandBlockEn(p, P) {
  const b = p.brand, t = b?.en;
  if (!b) return "";
  const rows = [];
  if (b.cityBrand) rows.push(["City brand", `<b>${esc(b.cityBrand.text)}</b> ${extLink(b.cityBrand.sourceUrl, "Source")}`]);
  if (b.slogan) rows.push([b.slogan.label ? "City vision" : "Government slogan", `<b>${esc(b.slogan.text)}</b>${b.slogan.year ? ` (${b.slogan.year})` : ""}${t?.sloganGloss ? ` — ${esc(t.sloganGloss)}` : ""}${t?.sloganMeaning ? `<br>${esc(t.sloganMeaning)}` : ""} ${extLink(b.slogan.sourceUrl, "Source (Korean)")}`]);
  if (b.mascot && t?.mascotName) rows.push(["Mascot", `<b>${esc(t.mascotName)}</b> <span lang="ko">(${esc(b.mascot.nameKo)})</span>${t.mascotDesc ? `<br>${esc(t.mascotDesc)}` : ""} ${extLink(b.mascot.sourceUrl, "Source (Korean)")}`]);
  (b.agriBrand || []).forEach((a, i) => { const e = t?.agriBrand?.[i]; if (e?.name) rows.push(["Regional product brand", `<b>${esc(e.name)}</b> <span lang="ko">(${esc(a.nameKo)})</span>${e.desc ? `<br>${esc(e.desc)}` : ""} ${extLink(a.sourceUrl, "Source (Korean)")}`]); });
  if (b.officialSite) rows.push(["Official website", extLink(b.officialSite, b.officialSite.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, ""))]);
  if (!rows.length) return "";
  return `<section class="section" id="city-brand"><h2>${esc(p.shortEn)} city brand, logo and mascot</h2><div class="cb">${logoImg(p, P, `${p.en} brand logo`)}<dl class="cb-list">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></div></section>`;
}

// ─── FAQ (답은 전부 등록 목록·도시브랜드 값에서 만든다) ─────────────────
const faqHtml = (title, qa) => qa.length ? `<section class="section" id="faq"><h2>${title}</h2><div class="faq">${qa.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}</div></section>` : "";
const faqLd = (qa) => qa.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }));
const withFaq = (ld, qa) => { if (!qa.length) return ld; const j = JSON.parse(ld); j["@graph"].push({ "@type": "FAQPage", mainEntity: faqLd(qa) }); return JSON.stringify(j); };

const faqKo = (p) => {
  const qa = [];
  for (const [county, list] of byCounty(p.items).filter(([c]) => c).slice(0, 5))
    qa.push([`${short(county)} 특산물에는 무엇이 있나요?`, `${county}에서 지리적표시로 등록된 품목은 ${list.map(x => x.nameKo).join(", ")}입니다. 지리적표시 등록 품목만 적은 것으로, 지역의 특산물 전체 목록은 아닙니다.`]);
  if (p.brand?.cityBrand) qa.push([`${p.shortKo}의 도시브랜드는 무엇인가요?`, `${p.ko}의 도시브랜드는 '${p.brand.cityBrand.text}'입니다.`]);
  else if (p.brand?.slogan) qa.push([`${p.shortKo}의 슬로건은 무엇인가요?`, `${p.ko}의 슬로건은 '${p.brand.slogan.text}'입니다.`]);
  return qa;
};
const faqEn = (p) => {
  const qa = [];
  for (const [county, list] of byCounty(p.items).filter(([c]) => c && list0(c, p)).slice(0, 5))
    qa.push([`What is ${shortEn(list[0].countyEn)} known for?`, `${list[0].countyEn} has these registered geographical indication products: ${list.map(x => x.nameEn).join(", ")}. This lists registered GI products only, not every local specialty.`]);
  if (p.brand?.cityBrand) qa.push([`What is the city brand of ${p.shortEn}?`, `The city brand of ${p.en} is "${p.brand.cityBrand.text}".`]);
  return qa;
};
const list0 = (county, p) => p.items.find(x => x.county === county)?.countyEn;

// ─── 광역 페이지 ───────────────────────────────────────────────────────
const others = (lang, current) => pages.filter(p => p.slug !== current).map(p => `<a class="chip" href="${lang === "en" ? `${p.slug}.html` : `../${p.koSlug}/`}">${esc(lang === "en" ? p.shortEn : p.shortKo)}</a>`).join("");

function provinceKo(p) {
  const P = "../../", groups = byCounty(p.items), top = names(p.items, "nameKo");
  const title = p.items.length ? `${p.shortKo} 특산물 — ${top.slice(0, 3).join("·")} 지리적표시와 지역 브랜드 | 브랜드 아틀라스` : `${p.shortKo} 도시브랜드 — 슬로건·로고·캐릭터 | 브랜드 아틀라스`;
  const lead = [p.items.length ? `${p.ko}의 특산물 가운데 지리적표시로 등록된 ${p.items.length}개 품목을 ${groups.filter(([c]) => c).length > 1 ? "시·군별로 " : ""}정리했습니다.` : "",
    p.brand?.cityBrand ? `${p.items.length ? "" : `${p.ko}의 `}도시브랜드는 '${p.brand.cityBrand.text}'입니다.` : ""].filter(Boolean).join(" ") || `${p.ko}의 도시브랜드와 캐릭터를 정리했습니다.`;
  const desc = p.items.length ? `${p.shortKo} 특산물: ${names(p.items, "nameKo", 6).join(", ")} 등 지리적표시 ${p.items.length}품목의 등록일·대상 지역·특징과 ${p.shortKo} 도시브랜드.` : `${p.ko}의 ${p.brand?.cityBrand ? `도시브랜드 ${p.brand.cityBrand.text}, ` : ""}슬로건, 로고, 캐릭터를 공식 누리집 기준으로 정리했습니다.`;
  const qa = faqKo(p);
  const products = groups.map(([county, list]) => `<section class="section" id="${countyAnchor(county)}"><h2>${county ? `${esc(short(county))} 특산물` : `${esc(p.shortKo)} 전역`}</h2><div class="gi-list">${list.map(productKo).join("")}</div></section>`).join("");
  const toc = groups.length > 1 ? `<nav class="chips toc-chips" aria-label="시·군 바로가기">${groups.map(([c, l]) => `<a class="chip" href="#${countyAnchor(c)}">${esc(c ? short(c) : "전역")} <small>${l.length}</small></a>`).join("")}</nav>` : "";
  const body = `<div class="page-head"><div class="wrap">${breadcrumbs([{ name: "홈", href: "../../index.html" }, { name: "지역 브랜드", href: "../" }, { name: p.shortKo }])}<h1>${esc(p.shortKo)} ${p.items.length ? "특산물과 지역 브랜드" : "도시브랜드"}</h1><p class="lead">${esc(lead)}</p>${toc}<p class="lang-link"><a href="${P}en/region/${p.slug}.html" hreflang="en" lang="en">Read in English</a></p></div></div><div class="wrap region">${brandBlockKo(p, P)}${cityIndex(p, "ko")}${products}${faqHtml("자주 묻는 질문", qa)}<section class="section"><h2>다른 지역</h2><nav class="chips" aria-label="다른 지역">${others("ko", p.slug)}</nav>${SOURCES.ko}</section></div>`;
  const ld = collectionJsonLd({ name: `${p.shortKo} ${p.items.length ? "특산물과 지역 브랜드" : "도시브랜드"}`, description: desc, url: url("ko", p), crumbs: [{ name: "홈", url: `${ORIGIN}/` }, { name: "지역 브랜드", url: url("ko") }, { name: p.shortKo, url: url("ko", p) }], items: p.items.map(x => ({ name: x.nameKo, url: `${url("ko", p)}#${x.id}` })) });
  return page({ title, desc, canonical: url("ko", p), bodyHtml: body, jsonLd: withFaq(ld, qa), extraHead: CSS(P), prefix: P, active: "region", alternates: alternates(p) });
}

function provinceEn(p) {
  const P = "../../", groups = byCounty(p.items), top = names(p.items, "nameEn", 3);
  const title = p.items.length ? `${p.shortEn} Famous Food & Local Specialties: ${top.slice(0, 2).join(", ")} | Brand Atlas` : `${p.shortEn} City Brand${p.brand?.cityBrand ? ` "${p.brand.cityBrand.text}"` : ""}: Slogan, Logo and Mascot | Brand Atlas`;
  const lead = [p.items.length ? `What is ${p.shortEn} famous for? Here are the ${p.items.length} products of ${p.en}, South Korea, registered as geographical indications (GI)${groups.filter(([c]) => c).length > 1 ? ", grouped by city and county" : ""}.` : "",
    p.brand?.cityBrand ? `The city brand is "${p.brand.cityBrand.text}".` : ""].filter(Boolean).join(" ") || `The city brand and mascot of ${p.en}, South Korea.`;
  const desc = p.items.length ? `${p.shortEn} local specialties: ${names(p.items, "nameEn", 4).join(", ")} and more. ${p.items.length} Korean geographical indication products, plus the ${p.shortEn} city brand.` : `${p.en} brand slogan, logo and mascot.`;
  const qa = faqEn(p);
  const products = groups.map(([county, list]) => `<section class="section" id="${county ? `c-${shortEn(list[0].countyEn).toLowerCase()}` : "c-province"}"><h2>${county && list[0].countyEn ? `What is ${esc(shortEn(list[0].countyEn))} known for?` : `${esc(p.shortEn)}-wide products`}</h2><div class="gi-list">${list.map(productEn).join("")}</div></section>`).join("");
  const body = `<div class="page-head"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="${P}en/">Brand Atlas</a> <span>›</span> <a href="./">Korean regions</a> <span>›</span> <b>${esc(p.shortEn)}</b></nav><h1>${esc(p.shortEn)} ${p.items.length ? "famous food and local brands" : "city brand and mascot"}</h1><p class="lead">${esc(lead)}</p><p class="lang-link"><a href="${P}지역/${p.koSlug}/" hreflang="ko" lang="ko">한국어로 읽기</a></p></div></div><div class="wrap region">${brandBlockEn(p, P)}${cityIndex(p, "en")}${products}${faqHtml("Frequently asked questions", qa)}<section class="section"><h2>Other regions of Korea</h2><nav class="chips" aria-label="Other regions">${others("en", p.slug)}</nav>${SOURCES.en}</section></div>`;
  const ld = collectionJsonLd({ name: `${p.shortEn} local specialties and city brand`, description: desc, url: url("en", p), crumbs: [{ name: "Brand Atlas", url: `${ORIGIN}/en/` }, { name: "Korean regions", url: url("en") }, { name: p.shortEn, url: url("en", p) }], items: p.items.map(x => ({ name: x.nameEn, url: `${url("en", p)}#${x.id}` })) }).replace('"ko-KR"', '"en"').replace('"브랜드 아틀라스"', '"Brand Atlas"');
  return page({ title, desc, canonical: url("en", p), bodyHtml: body, jsonLd: withFaq(ld, qa), extraHead: CSS(P), prefix: P, lang: "en", alternates: alternates(p), headerHtml: enHeader(P, url("ko", p), "region"), footerHtml: enFooter(P) });
}

// ─── 시·군 페이지(지역/광역/시군/, en/region/city/) ────────────────────────
const cities = data.cities.filter(c => c.hasPage);
const provinceOf = (c) => provinces.find(p => p.slug === c.province);
const cityLogo = (c, P, lang) => {
  if (!c.logo?.file || !fs.existsSync(path.join(ROOT, "images/region/city", c.logo.file))) return "";
  const alt = lang === "en" ? `${c.shortEn} ${c.logo.kind === "brand" ? "brand" : "symbol mark"} logo` : `${c.ko} ${c.logo.kind === "brand" ? "브랜드" : "심벌마크"} 로고`;
  return `<figure class="cb-logo"><img src="${P}images/region/city/${encodeURIComponent(c.logo.file)}" alt="${esc(alt)}" width="320" height="180" decoding="async">${c.logo.sourceUrl ? `<figcaption>${extLink(c.logo.sourceUrl, lang === "en" ? "Source: official website" : "출처: 공식 누리집")}</figcaption>` : ""}</figure>`;
};
const dl = (rows) => `<dl class="cb-list">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const named = (name, desc, source, label) => `<b>${esc(name)}</b>${desc ? `<br>${esc(desc)}` : ""}${source ? ` ${extLink(source, label)}` : ""}`;
const siteRow = (c) => c.officialSite ? extLink(c.officialSite, c.officialSite.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "")) : "";
const SYMBOL = { flower: ["꽃", "Flower"], tree: ["나무", "Tree"], bird: ["새", "Bird"] };

function cityRows(c, lang) {
  const en = lang === "en", t = c.en || {}, src = en ? "Source (Korean)" : "출처", rows = [];
  if (c.cityBrand) rows.push([en ? "City brand" : "브랜드·슬로건", named(brandName(c, lang), en ? (/[가-힣]/.test(c.cityBrand.text) ? t.brandMeaning : [t.brandGloss, t.brandMeaning].filter(Boolean).join(". ").replace(/\.\./g, ".")) : c.cityBrand.meaningKo, c.cityBrand.sourceUrl, src)]);
  if (c.ci?.meaningKo && (!en || t.ciMeaning)) rows.push([en ? "Symbol mark" : "심벌마크(CI)", `${esc(en ? t.ciMeaning : c.ci.meaningKo)} ${extLink(c.ci.sourceUrl, src)}`]);
  if (c.mascot && (!en || t.mascotName)) rows.push([en ? "Mascot" : "캐릭터", named(en ? t.mascotName : c.mascot.nameKo, en ? t.mascotDesc : c.mascot.descKo, c.mascot.sourceUrl, src)]);
  (c.agriBrand || []).forEach((a, i) => { const e = t.agriBrand?.[i]; if (!en || e?.name) rows.push([en ? "Farm product brand" : "농특산물 공동브랜드", named(en ? e.name : a.nameKo, en ? e.desc : a.descKo, a.sourceUrl, src)]); });
  if (c.symbols) {
    const list = Object.entries(SYMBOL).filter(([k]) => c.symbols[k] && (!en || t.symbols?.[k])).map(([k, [ko, label]]) => `${en ? label : ko}: ${esc(en ? t.symbols[k] : c.symbols[k])}`);
    if (list.length) rows.push([en ? "Official symbols" : "상징", `${list.join(" · ")} ${extLink(c.symbols.sourceUrl, src)}`]);
  }
  if (siteRow(c)) rows.push([en ? "Official website" : "공식 누리집", siteRow(c)]);
  return rows;
}
// 영문판에서 한글 브랜드명은 뜻을 먼저 적고 원문을 괄호에 둔다.
const brandName = (c, lang) => {
  const t = c.cityBrand?.text, gloss = c.en?.brandGloss;
  return lang === "en" && gloss && /[가-힣]/.test(t || "") ? `${gloss} (${t})` : t;
};
const specialtyNames = (c, lang) => lang === "en" ? (c.en?.specialties || []) : (c.specialties?.items || []);
const specialtySection = (c, lang) => {
  const list = specialtyNames(c, lang);
  if (!list.length) return "";
  return `<section class="section" id="specialties"><h2>${lang === "en" ? `${esc(c.shortEn)} local specialties` : `${esc(c.short)} 특산물`}</h2><ul class="spec">${list.map(x => `<li>${esc(x)}</li>`).join("")}</ul><p class="src">${lang === "en" ? "As listed on the official website of the local government." : "지자체 공식 누리집에 실린 특산물 목록입니다."} ${extLink(c.specialties.sourceUrl, lang === "en" ? "Source (Korean)" : "출처")}</p></section>`;
};
const siblings = (c) => provinceOf(c).cities.filter(x => x !== c);
const cityChips = (list, lang, href) => list.map(x => `<a class="chip" href="${href(x)}">${esc(lang === "en" ? x.shortEn : x.short)}</a>`).join("");

function cityPage(c, lang) {
  const en = lang === "en", P = "../../../", p = provinceOf(c);
  const specs = specialtyNames(c, lang), gi = c.items, giNames = gi.map(x => en ? x.nameEn : x.nameKo);
  const featured = [...new Set([...giNames, ...specs])].slice(0, 5);
  const brand = brandName(c, lang), mascot = en ? c.en?.mascotName : c.mascot?.nameKo;
  const title = en
    ? (featured.length ? `What Is ${c.shortEn} Famous For? Local Specialties, Brand & Logo | Brand Atlas` : `${c.nameEn} Brand, Logo & Mascot | Brand Atlas`)
    : (featured.length ? `${c.short} 특산물 — ${featured.slice(0, 3).join("·")}, ${c.ko} 브랜드·로고 | 브랜드 아틀라스` : `${c.ko} 브랜드·로고·캐릭터 | 브랜드 아틀라스`);
  const lead = en
    ? [featured.length ? `What is ${c.shortEn} known for? ${c.nameEn} in ${p.en}, South Korea, is associated with ${featured.join(", ")}.` : `The brand and symbols of ${c.nameEn} in ${p.en}, South Korea.`, brand ? `Its city brand or slogan is "${brand}".` : "", mascot ? `The mascot is ${mascot}.` : ""].filter(Boolean).join(" ")
    : [featured.length ? `${p.ko} ${c.ko}의 특산물은 ${featured.join(", ")} 등입니다.` : `${p.ko} ${c.ko}의 브랜드와 상징을 정리했습니다.`, brand ? `브랜드·슬로건은 '${brand}'입니다.` : "", mascot ? `캐릭터 이름은 '${mascot}'입니다.` : ""].filter(Boolean).join(" ");
  const desc = lead.length > 155 ? `${lead.slice(0, 154).replace(/[\s,]+\S*$/, "")}…` : lead;
  const qa = [];
  if (gi.length) qa.push(en ? [`Which products of ${c.shortEn} are registered geographical indications?`, `${giNames.join(", ")}.`] : [`${c.short}에서 지리적표시로 등록된 특산물은 무엇인가요?`, `${giNames.join(", ")}입니다.`]);
  if (specs.length) qa.push(en ? [`What are the local specialties of ${c.shortEn}?`, `The local government lists ${specs.join(", ")}.`] : [`${c.short} 특산물에는 무엇이 있나요?`, `${c.ko} 누리집은 ${specs.join(", ")} 등을 특산물로 소개합니다.`]);
  if (mascot) qa.push(en ? [`What is the mascot of ${c.shortEn}?`, `The mascot of ${c.nameEn} is ${mascot}.`] : [`${c.short} 캐릭터 이름은 무엇인가요?`, `${c.ko}의 캐릭터는 '${mascot}'입니다.`]);
  const logo = cityLogo(c, P, lang), rows = cityRows(c, lang);
  const brandSec = logo || rows.length ? `<section class="section" id="city-brand"><h2>${en ? `${esc(c.shortEn)} brand, logo and mascot` : `${esc(c.short)} 브랜드·로고·캐릭터`}</h2><div class="cb">${logo}${dl(rows)}</div></section>` : "";
  const giSec = gi.length ? `<section class="section" id="gi"><h2>${en ? `Geographical indication products of ${esc(c.shortEn)}` : `${esc(c.short)} 지리적표시 특산물`}</h2><div class="gi-list">${gi.map(en ? productEn : productKo).join("")}</div></section>` : "";
  const more = siblings(c).length ? `<section class="section"><h2>${en ? `Other cities and counties in ${esc(p.shortEn)}` : `${esc(p.shortKo)}의 다른 시·군`}</h2><nav class="chips" aria-label="${en ? "Other cities" : "다른 시·군"}">${cityChips(siblings(c), lang, x => en ? `${x.slug}.html` : `../${x.koSlug}/`)}</nav>${SOURCES[lang]}</section>` : `<section class="section">${SOURCES[lang]}</section>`;
  const crumbs = `<nav class="crumbs" aria-label="${en ? "Breadcrumb" : "현재 위치"}"><a href="${en ? `${P}en/` : `${P}index.html`}">${en ? "Brand Atlas" : "홈"}</a> <span>›</span> <a href="${en ? "../" : "../../"}">${en ? "Korean regions" : "지역 브랜드"}</a> <span>›</span> <a href="${en ? `../${p.slug}.html` : "../"}">${esc(en ? p.shortEn : p.shortKo)}</a> <span>›</span> <b>${esc(en ? c.shortEn : c.ko)}</b></nav>`;
  const other = en ? `<a href="${P}지역/${p.koSlug}/${c.koSlug}/" hreflang="ko" lang="ko">한국어로 읽기</a>` : `<a href="${P}en/region/city/${c.slug}.html" hreflang="en" lang="en">Read in English</a>`;
  const h1 = en ? `${c.shortEn}: ${featured.length ? "local specialties and brand" : "brand, logo and mascot"}` : `${c.ko} ${featured.length ? "특산물과 브랜드" : "브랜드·로고"}`;
  const body = `<div class="page-head"><div class="wrap">${crumbs}<h1>${esc(h1)}</h1><p class="lead">${esc(lead)}</p><p class="lang-link">${other}</p></div></div><div class="wrap region">${brandSec}${giSec}${specialtySection(c, lang)}${faqHtml(en ? "Frequently asked questions" : "자주 묻는 질문", qa)}${more}</div>`;
  const self = url(lang, p, c);
  let ld = collectionJsonLd({ name: h1, description: desc, url: self, crumbs: [{ name: en ? "Brand Atlas" : "홈", url: en ? `${ORIGIN}/en/` : `${ORIGIN}/` }, { name: en ? "Korean regions" : "지역 브랜드", url: url(lang) }, { name: en ? p.shortEn : p.shortKo, url: url(lang, p) }, { name: en ? c.shortEn : c.ko, url: self }], items: gi.map(x => ({ name: en ? x.nameEn : x.nameKo, url: `${self}#${x.id}` })) });
  if (en) ld = ld.replace('"ko-KR"', '"en"').replace('"브랜드 아틀라스"', '"Brand Atlas"');
  return page({ title, desc, canonical: self, bodyHtml: body, jsonLd: withFaq(ld, qa), extraHead: CSS(P), prefix: P, lang, active: "region", robots: c.indexable ? "index,follow" : "noindex,follow", alternates: alternates(p, c), ...(en ? { headerHtml: enHeader(P, url("ko", p, c), "region"), footerHtml: enFooter(P) } : {}) });
}
// 광역 페이지에서 시·군으로 가는 링크 블록.
const cityIndex = (p, lang) => p.cities.length ? `<section class="section" id="cities"><h2>${lang === "en" ? `Cities and counties of ${esc(p.shortEn)}` : `${esc(p.shortKo)} 시·군별 특산물과 브랜드`}</h2><div class="rg-grid">${p.cities.map(c => `<a class="rg-card" href="${lang === "en" ? `city/${c.slug}.html` : `${c.koSlug}/`}"><b>${esc(lang === "en" ? c.shortEn : c.ko)}</b>${c.cityBrand ? `<span class="slogan">${esc(brandName(c, lang))}</span>` : ""}<span>${esc([...new Set([...c.items.map(x => lang === "en" ? x.nameEn : x.nameKo), ...specialtyNames(c, lang)])].slice(0, 3).join(", ") || (lang === "en" ? "Brand and symbols" : "브랜드·상징"))}</span></a>`).join("")}</div></section>` : "";

// ─── 허브 ──────────────────────────────────────────────────────────────
const hrefOf = (x, lang) => x.province === "nationwide" ? `#${x.id}` : `${lang === "en" ? `${x.province}.html` : `${provinces.find(p => p.slug === x.province).koSlug}/`}#${x.id}`;

function hub(lang) {
  const en = lang === "en", P = en ? "../../" : "../";
  const cards = pages.map(p => `<a class="rg-card" href="${en ? `${p.slug}.html` : `${p.koSlug}/`}"><b>${esc(en ? p.shortEn : p.shortKo)}</b>${p.brand?.cityBrand || p.brand?.slogan ? `<span class="slogan">${esc(p.brand.cityBrand?.text || (en && p.brand.en?.sloganGloss) || p.brand.slogan.text)}</span>` : ""}<span>${p.items.length ? esc(names(p.items, en ? "nameEn" : "nameKo", 3).join(", ")) : (en ? "City brand and mascot" : "도시브랜드·캐릭터")}</span>${p.items.length ? `<small>${en ? `${p.items.length} GI products` : `지리적표시 ${p.items.length}품목`}</small>` : ""}</a>`).join("");
  const regionName = (x) => x.province === "nationwide" ? (en ? "Nationwide" : "전국") : en ? (x.countyEn || provinces.find(p => p.slug === x.province).shortEn) : (x.county || provinces.find(p => p.slug === x.province).shortKo);
  const head = en ? ["Product", "Korean name", "Region", "Registered"] : ["품목", "영문명", "지역", "등록"];
  const table = `<div class="table-scroll" role="region" tabindex="0" aria-label="${en ? "All geographical indication products" : "지리적표시 전체 목록"}"><table class="gi-table"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${items.map(x => `<tr><th scope="row"><a href="${hrefOf(x, lang)}">${esc(en ? x.nameEn : x.nameKo)}</a></th><td lang="${en ? "ko" : "en"}">${esc(en ? x.nameKo : x.nameEn || "")}</td><td>${esc(regionName(x))}</td><td>${x.date.slice(0, 4)}</td></tr>`).join("")}</tbody></table></div>`;
  const nation = nationwide.length ? `<section class="section" id="nationwide"><h2>${en ? "Nationwide and cross-boundary products" : "전국·광역 경계 품목"}</h2><div class="gi-list">${nationwide.map(en ? productEn : productKo).join("")}</div></section>` : "";
  const h1 = en ? "Korean local specialties and city brands" : "지역 특산물과 지자체 브랜드";
  const lead = en
    ? `What is each part of Korea famous for? ${items.length} products registered as geographical indications, from Boseong green tea to Hoengseong Hanwoo beef, together with the brand slogans of Korea's provinces and metropolitan cities.`
    : `지리적표시로 등록된 ${items.length}개 지역 특산물과 광역 지자체의 도시브랜드를 지역별로 정리했습니다. 보성녹차부터 청송사과까지, 이름에 지역이 붙은 품목을 한곳에서 찾아봅니다.`;
  const title = en ? "Korean Local Specialties by Region: What Each Area Is Famous For | Brand Atlas" : "지역 특산물과 지자체 브랜드 — 지리적표시 전국 목록 | 브랜드 아틀라스";
  const desc = en ? `A region-by-region guide to ${items.length} Korean geographical indication products (green tea, Hanwoo beef, pears, apples, gochujang, soju) and city brand slogans.`
    : `전국 지리적표시 ${items.length}품목의 지역·등록일·특징 목록과 광역 지자체 도시브랜드 슬로건·로고·캐릭터. 시·도별 특산물을 찾아보세요.`;
  const crumbs = en ? `<nav class="crumbs" aria-label="Breadcrumb"><a href="${P}en/">Brand Atlas</a> <span>›</span> <b>Korean regions</b></nav>` : breadcrumbs([{ name: "홈", href: "../index.html" }, { name: "지역 브랜드" }]);
  const other = en ? `<a href="${P}지역/" hreflang="ko" lang="ko">한국어로 읽기</a>` : `<a href="../en/region/" hreflang="en" lang="en">Read in English</a>`;
  const cityLinks = cities.length ? `<section class="section" id="cities"><h2>${en ? "Cities and counties" : "시·군 바로가기"}</h2>${pages.filter(p => p.cities.length).map(p => `<h3 class="rg-sub">${esc(en ? p.shortEn : p.shortKo)}</h3><nav class="chips" aria-label="${esc(en ? p.shortEn : p.shortKo)}">${cityChips(p.cities, lang, x => en ? `city/${x.slug}.html` : `${p.koSlug}/${x.koSlug}/`)}</nav>`).join("")}</section>` : "";
  const body = `<div class="page-head"><div class="wrap">${crumbs}<h1>${h1}</h1><p class="lead">${esc(lead)}</p><p class="lang-link">${other}</p></div></div><div class="wrap region"><section class="section"><h2>${en ? "Browse by region" : "지역별로 보기"}</h2><div class="rg-grid">${cards}</div></section>${cityLinks}<section class="section" id="all"><h2>${en ? "All geographical indication products" : "지리적표시 전체 목록"}</h2>${table}</section>${nation}<section class="section">${SOURCES[lang]}</section></div>`;
  const ld = collectionJsonLd({ name: h1, description: desc, url: url(lang), crumbs: [{ name: en ? "Brand Atlas" : "홈", url: en ? `${ORIGIN}/en/` : `${ORIGIN}/` }, { name: en ? "Korean regions" : "지역 브랜드", url: url(lang) }], items: pages.map(p => ({ name: en ? p.en : p.ko, url: url(lang, p) })) });
  return page({ title, desc, canonical: url(lang), bodyHtml: body, jsonLd: en ? ld.replace('"ko-KR"', '"en"').replace('"브랜드 아틀라스"', '"Brand Atlas"') : ld, extraHead: CSS(P), prefix: P, lang, active: "region", alternates: alternates(), ...(en ? { headerHtml: enHeader(P, url("ko"), "region"), footerHtml: enFooter(P) } : {}) });
}

let changed = 0;
const outputs = [["지역", "index.html", hub("ko")], ["en/region", "index.html", hub("en")],
  ...pages.flatMap(p => [[`지역/${p.koSlug}`, "index.html", provinceKo(p)], ["en/region", `${p.slug}.html`, provinceEn(p)]]),
  ...cities.flatMap(c => [[`지역/${provinceOf(c).koSlug}/${c.koSlug}`, "index.html", cityPage(c, "ko")], ["en/region/city", `${c.slug}.html`, cityPage(c, "en")]])];
for (const [dir, file, html] of outputs) if (writeIfChanged(path.join(ROOT, dir, file), html)) changed++;
// 이번에 만들지 않은 지역 페이지는 지운다. region/ 은 한글 주소로 옮기기 전의 산출물이다(301은 nginx map).
const kept = new Set(outputs.map(([d, file]) => `${d}/${file}`));
for (const dir of ["지역", "en/region"]) if (fs.existsSync(path.join(ROOT, dir))) for (const f of fs.readdirSync(path.join(ROOT, dir), { recursive: true }))
  if (f.endsWith(".html") && !kept.has(`${dir}/${f}`)) fs.rmSync(path.join(ROOT, dir, f));
fs.rmSync(path.join(ROOT, "region"), { recursive: true, force: true });
console.log(`region: 품목 ${items.length}, 페이지 ${outputs.length}, 갱신 ${changed}, 갱신일 ${updated}`);
