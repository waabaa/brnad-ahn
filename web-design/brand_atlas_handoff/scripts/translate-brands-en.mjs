// 브랜드 영문판 번역기 — 한국 기원 core 브랜드를 하루 N곳씩 영문으로 옮겨 content/brands-en/<slug>.json 에 저장한다.
//
// 근거는 한국어 브랜드 항목뿐이다. 번역문의 숫자·연도·월일이 원문과 다르면 1회 다시 시키고, 그래도 어긋나면 저장하지 않는다
// (reports/brand-en-ledger.json 에 사유를 남기고 다음 날 다시 후보). 이미 번역된 곳은 건너뛴다.
//
// Usage: node scripts/translate-brands-en.mjs [--limit 20] [--engine gateway|claude] [--only slug,slug] [--dry]
//   gateway: 서버(LLM_GATEWAY_URL·LLM_GATEWAY_KEY, 하루 한도는 게이트웨이가 관리) | claude: 로컬 `claude -p --model opus`(서버 키 발급 전 시험·시드용)
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { koreanName, latinName, urlSlugOf } from "./lib/brand-seo.mjs";
import { makeSandbox, orderedTargets, sourceHash, verifyBrandTranslation, enPath, EN_DIR } from "./lib/brand-en.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d; };
const LIMIT = Number(opt("limit", 20)), ENGINE = opt("engine", process.env.LLM_GATEWAY_KEY ? "gateway" : "claude");
const ONLY = opt("only", "") ? new Set(opt("only", "").split(",")) : null, DRY = argv.includes("--dry");
const CONC = ENGINE === "claude" ? 3 : 1;
const GW = process.env.LLM_GATEWAY_URL || "http://127.0.0.1:5055/v1/generate", GW_KEY = process.env.LLM_GATEWAY_KEY || "";
const LEDGER = path.join(ROOT, "reports/brand-en-ledger.json");

const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/brand-atlas.json"), "utf8"));
const sandbox = makeSandbox(ROOT, DATA);
const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, "utf8")) : { rejected: {} };
const targets = orderedTargets(DATA.allBrands, sandbox);
const todo = targets.filter(t => (!ONLY || ONLY.has(t.slug)) && !fs.existsSync(enPath(ROOT, t.slug))).slice(0, LIMIT);
console.log(`영문화 대상 ${targets.length}곳 중 번역됨 ${targets.filter(t => fs.existsSync(enPath(ROOT, t.slug))).length}곳, 이번 실행 ${todo.length}곳 (engine=${ENGINE})`);

function promptFor(t, feedback) {
  const ko = koreanName(t.brand) || "", en = latinName(t.brand) || "";
  return `You translate one Korean brand-dictionary entry into English for the Brand Atlas English edition.
Return ONLY one JSON object, no code fence, no commentary.

Brand: Korean name "${ko}", original/Latin name "${en}". In English text always write the brand as "${en || ko}" (use the original/Latin name; if none, romanize with Revised Romanization). Never invent names or facts.

Rules:
- Natural, calm, precise encyclopedic English. Do not add any fact, number, year or claim that is not in the source. Do not drop any.
- Keep every number, year and date with the same value (digits). Month/day may be written as words (12월 8일 -> December 8).
- Korean units (억, 만, 조, 원, 세기 etc.): you may convert them (e.g. 30만원 -> 300,000 won, 19세기 -> 19th century). Every converted figure's digits that are not in the source must be listed in "allowNumbers" (max 6 entries, digits only, no commas).
- Korean institutions/people: standard English spelling if certain, otherwise Revised Romanization.
- No Hangul anywhere in the output.
- Keep paragraph breaks (\\n) of each section. Keep the same keys. Keep the timeline entries in order with the same "year".
- "industry": a short English label for the Korean industry name given.

Output JSON shape:
{"lead": "...", "industry": "...", "sections": {<same keys as input>: "..."}, "timeline": [{"year": <same>, "text": "..."}], "allowNumbers": []}

Source (JSON):
${JSON.stringify({ lead: t.src.lead, industry: t.src.industry, sections: t.src.sections, timeline: t.src.timeline })}
${feedback ? `\nYour previous answer failed verification. Fix exactly these problems and return the full JSON again:\n- ${feedback.join("\n- ")}\n` : ""}`;
}

async function viaGateway(prompt) {
  let waited = 0;
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(GW, { method: "POST", headers: { Authorization: `Bearer ${GW_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ provider: "claude", prompt, fallback: false, timeout_ms: 300000, max_tokens: 8000 }), signal: AbortSignal.timeout(310000) });
      const j = await res.json().catch(() => null);
      if (j?.ok && j.content) return String(j.content);
      const err = j?.error;
      if (err?.code === "rate_limit") {
        const w = (Number(err.retry_after_s) || 120) + 5; waited += w;
        if (w > 600 || waited > 900) { console.warn(`  게이트웨이 한도(${err.limit_scope}) — 이번 실행 중단`); return null; }
        await new Promise(r => setTimeout(r, w * 1000)); i--; continue;
      }
      if (err) console.warn(`  게이트웨이 오류: ${JSON.stringify(err).slice(0, 160)}`);
    } catch (e) { console.warn(`  게이트웨이 연결 실패(${e.message})`); }
    await new Promise(r => setTimeout(r, 8000 * (i + 1)));
  }
  return "";
}

function viaClaude(prompt) {
  return new Promise((resolve) => {
    const p = spawn("claude", ["-p", "--model", "opus"], { stdio: ["pipe", "pipe", "pipe"] });
    let out = ""; p.stdout.on("data", d => out += d); p.stderr.on("data", () => {});
    const timer = setTimeout(() => { p.kill(); resolve(""); }, 420000);
    p.on("close", () => { clearTimeout(timer); resolve(out); });
    p.stdin.end(prompt);
  });
}

const parseJson = (s) => { const a = s.indexOf("{"), b = s.lastIndexOf("}"); if (a < 0 || b <= a) return null; try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
let stop = false;
async function translate(t) {
  let feedback = null, tr = null, errors = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = ENGINE === "gateway" ? await viaGateway(promptFor(t, feedback)) : await viaClaude(promptFor(t, feedback));
    if (raw === null) { stop = true; return "limit"; }
    tr = parseJson(raw);
    errors = tr ? verifyBrandTranslation(t.src, tr) : ["JSON 파싱 실패"];
    if (!errors.length) break;
    feedback = errors.slice(0, 8);
  }
  if (errors.length) { ledger.rejected[t.slug] = { at: new Date().toISOString(), errors: errors.slice(0, 6) }; return "rejected"; }
  const out = { slug: t.slug, nameKo: koreanName(t.brand) || null, nameEn: latinName(t.brand) || null, sourceHash: sourceHash(t.src), translatedAt: new Date().toISOString().slice(0, 10), engine: ENGINE, lead: tr.lead.trim(), industry: String(tr.industry || "").trim(), sections: tr.sections, timeline: tr.timeline.map(x => ({ year: x.year, text: String(x.text).trim() })), allowNumbers: tr.allowNumbers || [] };
  fs.mkdirSync(path.join(ROOT, EN_DIR), { recursive: true });
  fs.writeFileSync(enPath(ROOT, t.slug), JSON.stringify(out, null, 1) + "\n");
  delete ledger.rejected[t.slug];
  return "ok";
}

if (DRY) { console.log(todo.map(t => t.slug).join(" ")); console.log(promptFor(todo[0] || targets[0]).slice(0, 1500)); process.exit(0); }
const stats = { ok: 0, rejected: 0, limit: 0 };
let next = 0;
await Promise.all(Array.from({ length: CONC }, async () => {
  while (!stop && next < todo.length) {
    const t = todo[next++];
    const r = await translate(t);
    stats[r]++;
    console.log(`  ${r === "ok" ? "✓" : r === "limit" ? "…" : "✗"} ${t.slug}${r === "rejected" ? ` — ${ledger.rejected[t.slug].errors[0]}` : ""}`);
  }
}));
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 1) + "\n");
console.log(`번역 ${stats.ok}곳, 기각 ${stats.rejected}곳${stats.limit ? ", 한도로 중단" : ""}`);
