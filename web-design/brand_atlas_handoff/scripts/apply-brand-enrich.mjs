// content/brand-enrich/*.json → data/brand-atlas.json. 서버 빌드와 로컬 배포가 같이 쓴다(멱등).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyEnrichment, loadEnrichments } from "./lib/brand-enrich.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_PATH = path.join(ROOT, "data/brand-atlas.json");
const docs = loadEnrichments(ROOT);
const raw = fs.readFileSync(DATA_PATH, "utf8"), data = JSON.parse(raw);
const n = docs.reduce((s, d) => s + applyEnrichment(data, d), 0);
if (n) fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 1));
console.log(`apply-brand-enrich: 보강분 ${docs.length} · ${n ? `레코드 ${n}건 반영` : "변경 없음"}`);
