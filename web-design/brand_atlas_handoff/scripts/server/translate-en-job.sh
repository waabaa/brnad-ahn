#!/usr/bin/env bash
# 브랜드 영문판 일일 번역(2026-12-02 사용자 지시 — "하루에 조금씩 바꿔 가자, sitemap에 적용해서 구글이 가져가게").
# 본문이 짧은 한국 브랜드를 하루 5곳 위키백과 근거로 보강(enrich-short-brands) → 한국 브랜드를 하루 20곳 번역 → 빌드 → 공개.
# brandatlas-translate.timer 가 매일 부른다. 두 작업이 같은 키(하루 60)를 쓴다.
# 키: ~/brandatlas-admin/llm-gateway-key-translate (게이트웨이 brandatlas-translate 클라이언트, 하루 한도는 게이트웨이가 관리).
# 키가 없으면 아무것도 하지 않는다(게이트웨이 세션이 발급하기 전). 번역이 0건이면 빌드·공개도 하지 않는다.
set -uo pipefail
. /home/developer/brandatlas-src/scripts/server/common.sh
KEY="$ADMIN_HOME/llm-gateway-key-translate"
LIMIT="${TRANSLATE_LIMIT:-20}"
ENRICH="${ENRICH_LIMIT:-5}"
[ -s "$KEY" ] || { echo "$(date '+%F %T') 번역 키 없음 — 건너뜀"; exit 0; }
exec 9>"$ADMIN_HOME/.translate-en.lock"; flock -n 9 || { echo "$(date '+%F %T') 이전 실행이 도는 중 — 건너뜀"; exit 0; }
export LLM_GATEWAY_URL=http://127.0.0.1:5055/v1/generate
LLM_GATEWAY_KEY="$(cat "$KEY")"; export LLM_GATEWAY_KEY
cd "$SRC" || exit 1
exec 7>"$BUILD_LOCK"; flock -w 3600 7 || { echo "  ! 빌드 잠금 대기 초과"; exit 1; }
count() { ls content/brands-en/*.json 2>/dev/null | wc -l; }
enriched() { ls content/brand-enrich/[!_]*.json 2>/dev/null | wc -l; }
before=$(count); ebefore=$(enriched)
echo "$(date '+%F %T') 본문 보강 시작 (현재 ${ebefore}곳, 목표 +${ENRICH})"
node scripts/enrich-short-brands.mjs --limit "$ENRICH" --engine gateway || echo "  ! 보강 스크립트 오류"
node scripts/apply-brand-enrich.mjs || echo "  ! 보강 반영 실패"
echo "$(date '+%F %T') 번역 시작 (현재 ${before}곳, 목표 +${LIMIT})"
node scripts/translate-brands-en.mjs --limit "$LIMIT" --engine gateway || echo "  ! 번역 스크립트 오류"
after=$(count); eafter=$(enriched)
[ "$after" -gt "$before" ] || [ "$eafter" -gt "$ebefore" ] || { echo "$(date '+%F %T') 새 보강·번역 없음 — 공개 생략"; exit 0; }
echo "$(date '+%F %T') 새 보강 $((eafter - ebefore))곳 · 새 번역 $((after - before))곳 — 빌드·공개"
if build_site && publish_site; then echo "$(date '+%F %T') 완료: 영문 ${after}곳 공개"; else echo "$(date '+%F %T') ! 빌드·공개 실패"; exit 1; fi
