// 짧은 한국 브랜드 항목의 본문 보강분 — content/brand-enrich/<slug>.json 을 데이터에 반영한다(멱등).
// 정의(definition)는 바꾸지 않는다: countryOf()·foundedYear() 가 거기서 값을 뽑는다.
import fs from "node:fs";
import path from "node:path";

export const ENRICH_DIR = "content/brand-enrich";

export function applyEnrichment(data, doc) {
  let changed = 0;
  for (const b of [...(data.brands || []), ...data.allBrands]) {
    if ((b.urlSlug || b.slug) !== doc.slug || b.enrichedAt === doc.at) continue;
    b.sectionsBefore ??= b.sections || {};
    b.sections = structuredClone(doc.sections);
    if (doc.sections.identity) b.insight = doc.sections.identity.body;
    b.sourceNote = doc.sourceNote;
    b.enrichedAt = doc.at;
    changed++;
  }
  return changed;
}

export function loadEnrichments(root) {
  const dir = path.join(root, ENRICH_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith(".json") && !f.startsWith("_")).sort().map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
}
