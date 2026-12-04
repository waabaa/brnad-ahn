// 짧은 한국 브랜드 항목의 본문 보강분 — content/brand-enrich/<slug>.json 을 데이터에 반영한다(멱등).
// 정의(definition)는 바꾸지 않는다: countryOf()·foundedYear() 가 거기서 값을 뽑는다.
import fs from "node:fs";
import path from "node:path";

export const ENRICH_DIR = "content/brand-enrich";

// 기존 글은 지우지 않고 보강분을 그 뒤에 덧붙인다(2026-12-04 사용자 지시 — 덮어쓰면 검수한 사실이 사라진다).
// 항상 보강 전 본문(sectionsBefore)에서 다시 합치므로 몇 번을 돌려도 같은 결과다.
export function mergeSections(before, added) {
  const out = structuredClone(before);
  for (const [key, section] of Object.entries(added)) {
    const text = withoutSourceMentions(section.body), old = String(out[key]?.body || "").trim();
    if (!text) continue;
    if (!old) out[key] = { ...section, body: text };
    else if (!old.includes(text)) out[key] = { ...out[key], body: join(old, text) };
  }
  return out;
}

// 렌더러(app.js isSafePublicText)는 '위키백과'가 든 섹션을 통째로 숨긴다 — 그 문장만 빼야 기존 글이 같이 사라지지 않는다.
const withoutSourceMentions = (body) => String(body || "").split(/(?<=다\.)\s+/).filter(s => !/위키백과|위키피디아/.test(s)).join(" ").trim();
// '항목: 값; …' 형식의 글 뒤에는 별도 항목으로 붙인다(마지막 값에 문장이 이어 붙지 않게).
const join = (old, text) => /^[^:;.]{1,18}:/.test(old) ? `${old}; 상세: ${text}` : `${old}${/[.!?。]$/.test(old) ? "" : "."} ${text}`;

export function applyEnrichment(data, doc) {
  let changed = 0;
  for (const b of [...(data.brands || []), ...data.allBrands]) {
    if ((b.urlSlug || b.slug) !== doc.slug || (b.enrichedAt === doc.at && b.enrichMode === "append")) continue;
    b.sectionsBefore ??= b.sections || {};
    b.sections = mergeSections(b.sectionsBefore, doc.sections);
    b.insight ||= withoutSourceMentions(doc.sections.identity?.body);
    b.sourceNote = doc.sourceNote;
    b.enrichedAt = doc.at;
    b.enrichMode = "append";
    changed++;
  }
  return changed;
}

export function loadEnrichments(root) {
  const dir = path.join(root, ENRICH_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith(".json") && !f.startsWith("_")).sort().map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
}
