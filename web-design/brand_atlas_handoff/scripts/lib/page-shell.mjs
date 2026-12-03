// 정적 페이지 공용 셸 — 헤더(검색·모바일 메뉴)·푸터·<head>.
// 모든 허브·브랜드 페이지가 이 셸을 쓴다. app.js는 붙이지 않는다(허브는 정적으로 완결).
// 모바일 메뉴는 <dialog> 서랍이다. 버튼은 Invoker Commands(commandfor/command)로 JS 없이 열고 닫고,
// 미지원 브라우저(Chrome<135·Safari<26.2·Firefox<144)만 MENU_FALLBACK이 같은 동작을 붙인다.

import { ORIGIN, CSS_V, gaSnippet } from "./brand-seo.mjs";

export const esc = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// [표시명, 경로, 활성 키]
export const NAV = [
  ["매거진", "magazine/", "magazine"],
  ["연대기", "brand-history/", "history"],
  ["지역", "region/", "region"],
  ["브랜드 사전", "pages/ganada.html", "ganada"],
  ["산업별", "pages/industry.html", "industry"],
  ["국가별", "pages/countries.html", "countries"],
  ["컬렉션", "pages/collections.html", "collections"],
  ["로고 아카이브", "pages/bici.html", "bici"],
  ["타임라인", "pages/timeline.html", "timeline"],
  ["인사이트", "pages/insights.html", "insights"],
];

const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

export const MENU_BUTTON = '<button type="button" class="menu-btn" commandfor="mobile-menu" command="show-modal" aria-haspopup="dialog" aria-label="메뉴 열기"><span></span><span></span><span></span></button>';
export const MENU_HEAD = '<div class="mm-head"><b>메뉴</b><button type="button" class="mm-close" commandfor="mobile-menu" command="close" aria-label="메뉴 닫기" autofocus><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>';
// Invoker Commands·closedby 미지원 브라우저용. 지원 브라우저에서는 아무것도 붙이지 않는다(이중 토글 방지).
export const MENU_FALLBACK = '<script>(()=>{const d=document.getElementById("mobile-menu");if(!d||!d.showModal)return;if(!("commandForElement" in HTMLButtonElement.prototype))document.querySelectorAll("[commandfor=mobile-menu]").forEach(b=>b.addEventListener("click",()=>b.getAttribute("command")==="close"?d.close():d.showModal()));if(!("closedBy" in HTMLDialogElement.prototype))d.addEventListener("click",e=>{if(e.target===d)d.close()})})()</script>';

/** prefix: 루트 기준 상대 경로 접두("" 또는 "../"). */
export function header(active = "", prefix = "../") {
  const links = NAV.map(([name, href, key]) =>
    `<a class="${key === active ? "active" : ""}"${key === active ? ' aria-current="page"' : ""} href="${prefix}${href}">${name}</a>`).join("");
  const search = (id) => `<form class="hdr-search" role="search" action="${prefix}pages/search.html" method="get"><label class="sr-only" for="${id}">브랜드 검색</label><input id="${id}" name="q" type="search" placeholder="브랜드명·초성으로 검색" autocomplete="off"><button type="submit" aria-label="검색">${SEARCH_ICON}</button></form>`;
  return `<header class="site-header"><div class="bar"><a class="logo" href="${prefix}index.html"><span class="logo-mark"></span><span>브랜드 아틀라스<small>BRAND ATLAS</small></span></a><nav class="nav" aria-label="주 메뉴">${links}</nav>${search("hdr-q")}${MENU_BUTTON}</div><dialog class="mobile-menu" id="mobile-menu" closedby="any" aria-label="메뉴"><div class="inner">${MENU_HEAD}<form role="search" action="${prefix}pages/search.html" method="get"><label class="sr-only" for="m-q">브랜드 검색</label><input id="m-q" name="q" type="search" placeholder="브랜드명·초성으로 검색"><button type="submit">검색</button></form><nav aria-label="모바일 메뉴">${links}<a href="${prefix}pages/about.html">소개</a></nav></div></dialog>${MENU_FALLBACK}</header>`;
}

export const ARCHETYPOS_URL = "https://www.archetypos.co.kr/";

export function footer(prefix = "../") {
  const col = (title, items) => `<div><h4>${title}</h4><ul>${items.map(([n, h]) => `<li><a href="${/^https?:/.test(h) ? h : prefix + h}">${n}</a></li>`).join("")}</ul></div>`;
  return `<footer class="site-footer"><div class="inner"><div class="brand"><a class="logo" href="${prefix}index.html"><span class="logo-mark"></span><span>브랜드 아틀라스<small>BRAND ATLAS</small></span></a><p>브랜드의 역사·아이덴티티·로고 변천을 한글로 정리한 브랜드 사전. 검증된 사실만 싣고, 없는 표기는 만들지 않습니다.</p></div>${col("찾아보기", [["가나다 · ABC 색인", "pages/ganada.html"], ["산업별 브랜드", "pages/industry.html"], ["국가별 브랜드", "pages/countries.html"], ["테마별 컬렉션", "pages/collections.html"], ["모기업별 그룹", "pages/groups.html"], ["전체 브랜드 목록", "pages/brands.html"], ["브랜드 검색", "pages/search.html"]])}${col("아카이브", [["아틀라스 매거진", "magazine/"], ["브랜드 연대기", "brand-history/"], ["지역 특산물·지자체 브랜드", "region/"], ["탄생 달력", "month/"], ["로고 아카이브", "pages/bici.html"], ["브랜드 타임라인", "pages/timeline.html"], ["브랜드 인사이트", "pages/insights.html"]])}${col("안내", [["브랜드 아틀라스 소개", "pages/about.html"], ["편집 원칙", "pages/about.html#principles"], ["문의", "pages/contact.html"], ["개인정보 처리방침", "pages/privacy.html"], ["KoreaTripAdvisor · 외국인을 위한 한국 여행 가이드", "https://www.koreatripadvisor.com/"]])}</div><div class="legal"><a class="legal-org" href="${ARCHETYPOS_URL}" rel="noopener" target="_blank"><img src="${prefix}assets/objects/archetypos_logo.png" alt="브랜드성장연구소 아키타이포스 로고" width="284" height="66" loading="lazy" decoding="async"><span>운영 브랜드성장연구소 아키타이포스</span></a><span>© 브랜드 아틀라스. 로고·상표의 권리는 각 브랜드 소유자에게 있습니다.</span></div></footer>`;
}

/**
 * 아키타이포스(브랜드 아틀라스 운영사) 디자인·컨설팅 의뢰 배너.
 * variant: "home"(전폭 배너) | "aside"(브랜드 상세 사이드바 카드).
 * 색은 archetypos.co.kr 원본(잉크 #141414·라임 #c9ff3d·블루 #2349d8)을 가져왔다. 서체는 2026-11-14부터 본문과 같은 Pretendard
 * (구글 폰트 DM Sans·Noto Sans KR은 배너 하나 때문에 모든 페이지가 받던 렌더 차단 요청이라 뺐다).
 */
export function archetyposBanner(variant = "home") {
  if (variant === "aside") {
    return `<a class="ac-card" href="${ARCHETYPOS_URL}" rel="noopener" target="_blank"><span class="ac-card-eyebrow">STUDIO ARCHETYPOS</span><b class="ac-card-headline">브랜드, 다시 설계가<br>필요한 순간</b><span class="ac-card-desc">아이덴티티·리포지셔닝 컨설팅</span><span class="ac-card-cta">아키타이포스 의뢰하기 <i>→</i></span></a>`;
  }
  return `<section class="section ac-section"><div class="wrap"><a class="ac-banner" href="${ARCHETYPOS_URL}" rel="noopener" target="_blank"><span class="ac-orbit" aria-hidden="true"><i></i><i></i><i></i></span><div class="ac-copy"><span class="ac-eyebrow">STUDIO ARCHETYPOS · 브랜드 디자인 &amp; 전략 컨설팅</span><h2 class="ac-headline">브랜드가 <em>자기다워지는</em><br>결정적 순간을 설계합니다</h2><p class="ac-lead">브랜드 아틀라스를 만든 브랜드성장연구소 아키타이포스(Archetypos)가 아이덴티티·리포지셔닝·브랜드북 작업을 함께합니다.</p></div><span class="ac-cta">디자인 · 컨설팅 의뢰하기 <i>→</i></span></a></div></section>`;
}

/** <head> 공용부. */
export function head({ title, desc, canonical, ogImage, ogType = "website", robots = "index,follow", prefix = "../", jsonLd = "", extraHead = "", lang = "ko", alternates = [] }) {
  const en = lang === "en";
  const alt = alternates.map(a => `<link rel="alternate" hreflang="${a.hreflang}" href="${a.href}">`).join("");
  const img = ogImage || `${ORIGIN}/assets/objects/brand_atlas_logo_mark.png`;
  const ld = jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : "";
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="robots" content="${robots}"><meta property="og:type" content="${ogType}"><meta property="og:site_name" content="${en ? "Brand Atlas" : "브랜드 아틀라스"}"><meta property="og:locale" content="${en ? "en_US" : "ko_KR"}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${img}"><meta name="twitter:card" content="${ogImage ? "summary_large_image" : "summary"}"><link rel="icon" href="${prefix}assets/objects/brand_atlas_logo_mark.png"><link rel="manifest" href="${prefix}site.webmanifest"><link rel="canonical" href="${canonical}">${alt}<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"><link rel="stylesheet" href="${prefix}styles.css?v=${CSS_V}">${ld}${extraHead}${gaSnippet()}</head>`;
}

/** 완성 HTML. */
export function page({ title, desc, canonical, bodyHtml, jsonLd, active = "", prefix = "../", ogImage, ogType, robots, extraHead = "", bodyClass = "", lang = "ko", alternates = [], headerHtml, footerHtml }) {
  return `${head({ title, desc, canonical, ogImage, ogType, robots, prefix, jsonLd, extraHead, lang, alternates })}
<body${bodyClass ? ` class="${bodyClass}"` : ""}><a href="#main-content" class="skip-nav">${lang === "en" ? "Skip to content" : "본문 바로가기"}</a>${headerHtml ?? header(active, prefix)}<main id="main-content">${bodyHtml}</main>${footerHtml ?? footer(prefix)}</body></html>`;
}

export function collectionJsonLd({ name, description, url, crumbs, items }) {
  const graph = [
    { "@type": "CollectionPage", name, description, url, inLanguage: "ko-KR", isPartOf: { "@type": "WebSite", name: "브랜드 아틀라스", url: `${ORIGIN}/` } },
    { "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.url })) },
  ];
  if (items && items.length) {
    graph.push({ "@type": "ItemList", numberOfItems: items.length, itemListElement: items.slice(0, 200).map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: it.url })) });
  }
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
}

export const breadcrumbs = (items) => `<nav class="crumbs" aria-label="현재 위치">${items.map((it, i) => i === items.length - 1 ? `<b>${esc(it.name)}</b>` : `<a href="${it.href}">${esc(it.name)}</a> <span>›</span>`).join(" ")}</nav>`;
