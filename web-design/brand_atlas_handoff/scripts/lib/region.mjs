// 지역 브랜드(/region/, /en/region/) 데이터 로더 — build-region 과 build-seo-extras 가 함께 쓴다.
import fs from "node:fs";
import path from "node:path";

export const PROVINCES = [
  // slug, 한글 정식명, 한글 약칭(검색어), 영문명, 영문 약칭(검색어)
  ["seoul", "서울특별시", "서울", "Seoul", "Seoul"],
  ["busan", "부산광역시", "부산", "Busan", "Busan"],
  ["daegu", "대구광역시", "대구", "Daegu", "Daegu"],
  ["incheon", "인천광역시", "인천", "Incheon", "Incheon"],
  ["jeonnam-gwangju", "전남광주통합특별시", "전남·광주", "Jeonnam-Gwangju", "Jeonnam & Gwangju"],
  ["daejeon", "대전광역시", "대전", "Daejeon", "Daejeon"],
  ["ulsan", "울산광역시", "울산", "Ulsan", "Ulsan"],
  ["sejong", "세종특별자치시", "세종", "Sejong", "Sejong"],
  ["gyeonggi", "경기도", "경기", "Gyeonggi Province", "Gyeonggi"],
  ["gangwon", "강원특별자치도", "강원", "Gangwon State", "Gangwon"],
  ["chungbuk", "충청북도", "충북", "North Chungcheong Province", "Chungbuk"],
  ["chungnam", "충청남도", "충남", "South Chungcheong Province", "Chungnam"],
  ["jeonbuk", "전북특별자치도", "전북", "Jeonbuk State", "Jeonbuk"],
  ["gyeongbuk", "경상북도", "경북", "North Gyeongsang Province", "Gyeongbuk"],
  ["gyeongnam", "경상남도", "경남", "South Gyeongsang Province", "Gyeongnam"],
  ["jeju", "제주특별자치도", "제주", "Jeju", "Jeju"],
].map(([slug, ko, shortKo, en, shortEn]) => ({ slug, ko, shortKo, en, shortEn, koSlug: shortKo.replace("·", "") }));

// 국문 주소는 한글(/지역/경남/거창/), 영문은 /en/region/…(2026-12-04 사용자 지시 — 지자체 지면은 국내 독자가 우선).
export const koPath = (p, c) => `/지역/${p ? `${p.koSlug}/${c ? `${c.koSlug}/` : ""}` : ""}`;
export const enPath = (p, c) => `/en/region/${c ? `city/${c.slug}.html` : p ? `${p.slug}.html` : ""}`;

const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { if (e.code === "ENOENT") return fallback; throw e; } };

/** 광역별로 묶은 품목·지자체 브랜드. 페이지는 내용(품목 또는 지자체 브랜드)이 있는 곳만 만든다. */
export function loadRegion(root) {
  const dir = path.join(root, "content/region");
  const gi = readJson(path.join(dir, "gi.json"), []);
  if (!gi.length) return null;
  const text = readJson(path.join(dir, "text.json"), {});
  const countiesEn = readJson(path.join(dir, "counties-en.json"), {});
  const brands = readJson(path.join(dir, "provinces.json"), []);
  const meta = readJson(path.join(dir, "meta.json"), { updated: "2026-12-03" });
  const items = gi.map(x => ({ ...x, ...(text[x.id] ? { nameEn: text[x.id].nameEn, typeEn: text[x.id].typeEn, ko: text[x.id].ko, en: text[x.id].en } : {}), countyEn: countiesEn[x.county] || "" }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const provinces = PROVINCES.map(p => {
    const brand = brands.find(b => b.nameKo === p.ko) || null;
    const own = items.filter(x => x.province === p.slug);
    const hasBrand = !!(brand && (brand.slogan || brand.mascot || (brand.agriBrand || []).length));
    return { ...p, brand, items: own, hasPage: own.length > 0 || hasBrand };
  });
  // 시·군 — 페이지는 지리적표시 품목이 있거나 공식 누리집에서 확인한 항목이 2개 이상인 곳만 만든다. 1개뿐이면 만들어도 noindex.
  const cities = readJson(path.join(dir, "cities.json"), []).map(c => {
    const own = items.filter(x => x.province === c.province && x.county === c.ko);
    const facts = [c.cityBrand, c.ci, c.mascot, c.agriBrand?.length, c.specialties?.items?.length, c.symbols].filter(Boolean).length;
    const short = c.ko.length > 2 ? c.ko.replace(/[시군]$/, "") : c.ko;
    return { ...c, short, shortEn: c.nameEn.replace(/ (County|City)$/, ""), items: own, facts, hasPage: own.length > 0 || facts >= 2, indexable: own.length > 0 || facts >= 3 };
  }).sort((a, b) => a.ko.localeCompare(b.ko, "ko"));
  // 같은 광역 안에서 줄인 이름이 겹치면 '시·군'을 붙인 이름을 쓴다.
  for (const c of cities) c.koSlug = cities.filter(x => x.province === c.province && x.short === c.short).length > 1 ? c.ko : c.short;
  for (const p of provinces) {
    p.cities = cities.filter(c => c.province === p.slug && c.hasPage);
    p.hasPage = p.hasPage || p.cities.length > 0;
  }
  return { items, provinces, cities, nationwide: items.filter(x => x.province === "nationwide"), updated: meta.updated };
}

/** sitemap 항목 [경로, lastmod]. 영문 경로는 en/ 으로 시작한다. */
export function regionUrls(root) {
  const data = loadRegion(root);
  if (!data) return { ko: [], en: [] };
  const pages = [[], ...data.provinces.filter(p => p.hasPage).map(p => [p])];
  pages.push(...data.cities.filter(c => c.hasPage && c.indexable).map(c => [data.provinces.find(p => p.slug === c.province), c]));
  const list = (toPath) => pages.map(([p, c]) => toPath(p, c)).filter(u => fs.existsSync(path.join(root, u, u.endsWith("/") ? "index.html" : ""))).map(u => [encodeURI(u), data.updated]);
  return { ko: list(koPath), en: list(enPath) };
}
