// 영문판 공용 셸 — 헤더·푸터. 매거진(en/magazine/)과 브랜드(en/brand/)가 함께 쓴다.
// P: 루트까지의 상대 경로("../../"). koHref: 같은 내용의 한국어 페이지 주소.
import { ORIGIN } from "./brand-seo.mjs";

export const enHeader = (P, koHref, active = "") => {
  const logo = `<a class="logo" href="${P}en/"><span class="logo-mark"></span><span>Brand Atlas<small>KOREAN BRANDS IN ENGLISH</small></span></a>`;
  const cur = (k) => (k === active ? ' class="active" aria-current="page"' : "");
  return `<header class="site-header"><div class="bar">${logo}<nav class="nav" aria-label="Main"><a${cur("brands")} href="${P}en/brand/">Brands</a><a${cur("region")} href="${P}en/region/">Regions</a><a${cur("magazine")} href="${P}en/magazine/">Magazine</a><a href="${koHref || `${ORIGIN}/`}" hreflang="ko" lang="ko">한국어로 읽기</a></nav></div></header>`;
};

export const enFooter = (P) => {
  const logo = `<a class="logo" href="${P}en/"><span class="logo-mark"></span><span>Brand Atlas<small>KOREAN BRANDS IN ENGLISH</small></span></a>`;
  return `<footer class="site-footer"><div class="inner"><div class="brand">${logo}<p>Brand Atlas is a Korean-language brand dictionary. This English edition translates entries on brands of Korean origin, a few each day. Facts come only from the Korean entries.</p></div><div><h4>Read</h4><ul><li><a href="${P}en/brand/">Korean brands</a></li><li><a href="${P}en/region/">Korean regions and specialties</a></li><li><a href="${P}en/magazine/">Atlas Magazine</a></li><li><a href="${P}index.html" hreflang="ko" lang="ko">브랜드 아틀라스 (Korean)</a></li></ul></div></div></footer>`;
};
