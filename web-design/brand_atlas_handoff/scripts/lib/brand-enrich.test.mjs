import test from "node:test";
import assert from "node:assert/strict";
import { applyEnrichment } from "./brand-enrich.mjs";

const doc = { slug: "x", at: "t1", sourceNote: "n", sections: { overview: { title: "개요", body: "새 개요이다." }, products: { title: "제품", body: "새 제품이다." }, identity: { title: "정체성", body: "새 정체성이다." } } };
const record = () => ({ slug: "x", insight: "원래 관점", sections: { overview: { title: "개요", body: "원래 개요이다." }, people: { title: "사람들", body: "창업자: 갑" } } });

test("appends to existing text, keeps untouched sections and insight, and is idempotent", () => {
  const data = { allBrands: [record()] };
  assert.equal(applyEnrichment(data, doc), 1);
  const [b] = data.allBrands;
  assert.equal(b.sections.overview.body, "원래 개요이다. 새 개요이다.");
  assert.equal(b.sections.people.body, "창업자: 갑");
  assert.equal(b.sections.products.body, "새 제품이다.");
  assert.equal(b.insight, "원래 관점");
  assert.equal(applyEnrichment(data, doc), 0);
});

test("repairs a record that an earlier version overwrote", () => {
  const data = { allBrands: [{ ...record(), sectionsBefore: record().sections, sections: structuredClone(doc.sections), enrichedAt: "t1" }] };
  assert.equal(applyEnrichment(data, doc), 1);
  assert.equal(data.allBrands[0].sections.overview.body, "원래 개요이다. 새 개요이다.");
});

test("drops source mentions and keeps appended prose out of key-value fields", () => {
  const data = { allBrands: [{ slug: "x", sections: { current: { title: "현재", body: "산업: 음악" } } }] };
  applyEnrichment(data, { slug: "x", at: "t1", sections: { current: { title: "현재", body: "새 소식이다. 영문 위키백과 기준으로 그렇다." } } });
  assert.equal(data.allBrands[0].sections.current.body, "산업: 음악; 상세: 새 소식이다.");
});
