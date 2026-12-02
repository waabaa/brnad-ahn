// LLM 호출 공용(translate-brands-en · enrich-short-brands).
//   gateway: 서버(LLM_GATEWAY_URL·LLM_GATEWAY_KEY, 하루 한도는 게이트웨이가 관리) | claude: 로컬 `claude -p --model opus`
// 반환: 응답 문자열. 실패는 "", 게이트웨이 한도(429)는 null(호출부가 이번 실행을 접는다).
import { spawn } from "node:child_process";

const GW = process.env.LLM_GATEWAY_URL || "http://127.0.0.1:5055/v1/generate", GW_KEY = process.env.LLM_GATEWAY_KEY || "";

async function viaGateway(prompt) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(GW, { method: "POST", headers: { Authorization: `Bearer ${GW_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ provider: "claude", prompt, fallback: false, timeout_ms: 300000, max_tokens: 8000 }), signal: AbortSignal.timeout(310000) });
      const j = await res.json().catch(() => null);
      if (j?.ok && j.content) return String(j.content);
      const err = j?.error;
      // 한도(429)는 기다리지 않는다 — 재시도 루프 없이 이번 실행을 접고 다음 날 이어 간다(게이트웨이 세션 요청 2026-12-02).
      if (err?.code === "rate_limit") { console.warn(`  게이트웨이 한도(${err.limit_scope || "?"}) — 이번 실행 중단`); return null; }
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

export const ask = (engine, prompt) => engine === "gateway" ? viaGateway(prompt) : viaClaude(prompt);
export const parseJson = (s) => { const a = s.indexOf("{"), b = s.lastIndexOf("}"); if (a < 0 || b <= a) return null; try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
