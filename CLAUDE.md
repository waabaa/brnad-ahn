# brand-atlas — 프로젝트 규칙

브랜드 아틀라스(https://brandatlas.co.kr) — 브랜드 사전·매거진 정적 사이트.
빌드 소스는 `web-design/brand_atlas_handoff/`, 배포는 `deploy/deploy-brandatlas.sh`.

---

## 1. 브랜드 표기 규칙 (기본 규칙)

**사람이 읽는 모든 브랜드 표기는 한글과 원어를 함께 쓴다.**

같은 브랜드를 한글로 찾는 사람과 영문으로 찾는 사람이 모두 있다. 표기가 하나만
노출되면 다른 쪽 검색어에는 걸리지 않는다.

| 위치 | 형식 | 예 |
|---|---|---|
| `<title>` | `한글(원어) — 수식어 \| 브랜드 아틀라스` | `코치넬레(Coccinelle) — 이탈리아 1978년 설립 …` |
| `<h1>` | 한글 + 작은 원어 (`.h1-en`) | `코치넬레` / `Coccinelle` |
| `<meta description>` | 첫머리에 `한글(원어)` | `코치넬레(Coccinelle)는 1978년 …` |
| `og:image:alt` | `한글(원어) 브랜드 이미지` | |
| 이미지 `alt` | `한글(원어) 로고` / `… 대표 로고` | 이미지 검색이 실제 유입원이다 |
| 카드·목록의 브랜드명 | `한글(원어)` | |
| JSON-LD | `name`은 한글 우선, `alternateName`에 나머지 표기 전부 | 검색엔진이 두 표기를 한 개체로 묶는다 |

구현: `app.js`의 `bilingualName()` (SPA·SSG 공용), `scripts/lib/brand-seo.mjs`의
`displayName()`/`headingMarkup()` (메타·title용).

### 하지 않는 것

- **없는 표기를 만들지 않는다.** 한글 표기가 데이터에 없으면 원어만 쓴다.
  음차를 생성하면 그것은 할루시네이션이다. BMW·KFC·DKNY·H&M처럼 한국에서도 원어로
  검색하는 브랜드가 많아 억지 음차는 오히려 해롭다.
- **URL slug에는 한글을 넣지 않는다.** 한글 URL은 `%EC%BD%94…`로 인코딩되어 공유·로그·
  분석에서 읽을 수 없게 되고, 랭킹 기여는 title·h1·본문에 비해 미미하다. 무엇보다
  2026-08에 slug 523건을 이미 이전해 301로 재색인 중이라, 다시 바꾸면 리다이렉트
  체인이 생기고 재색인이 처음부터 시작된다. **slug는 원어 기반 ASCII로 고정한다.**
  원어 표기가 없는 브랜드만 한글명을 로마자로 옮긴다(`romanizeKorean`).
  **예외: 지역 지면은 한글 주소다**(`/지역/경남/거창/`, §2-j, 2026-12-04 사용자 지시). 영문은 `/en/region/…`.

---

## 2. 데이터 신뢰성

**`country`·`foundedYear`·`foundedLocation` 필드를 쓰지 말 것.** 2026-08-15 감사에서
신뢰 불가로 확인됐다 — `country`에는 설립국이 아니라 현 소유주 국적이 섞여 있고
(구찌="프랑스", 아크테릭스="중국", 코치넬레="한국") 소유와 무관한 오류도 다수다
(롤렉스="영국", 지멘스="러시아"). `foundedYear`도 모기업 창업연도가 섞여 281건 불일치.

국가·설립연도가 필요하면 `scripts/lib/brand-seo.mjs`의 `countryOf()`/`foundedYear()`를
쓴다. 사람이 검수한 `definition`에서 기원 문맥이 확정된 경우만 추출하고, 근거가 없으면
해당 수식어를 생성하지 않는다. **커버리지보다 정확도가 우선이다.**

무할루시네이션 원칙은 FAQ에도 적용된다 — 답변은 전부 기존 필드에서 인용하고,
근거가 없는 질문은 만들지 않는다.

---

**본문 보강(`content/brand-enrich/`)은 기존 글을 덮어쓰지 않고 뒤에 덧붙인다**(2026-12-04 사용자 지시, `lib/brand-enrich.mjs`).
`insight`는 비어 있을 때만 채우고, '위키백과'를 언급한 문장은 뺀다(렌더러가 그 섹션을 통째로 숨긴다). 보강 전 본문은 `sectionsBefore`.

---

## 2-b. 아카이브 등급 (2026-09-07)

등급은 저장하지 않고 `scripts/lib/archive.mjs`의 `archiveTier()`가 매번 계산한다.

| 등급 | 조건 | 취급 |
|---|---|---|
| `core` | 한글 표기 + 로고 + 본문 800자 이상 | 홈 "주요 브랜드"·허브 상단 타일 |
| `standard` | 한글 표기 또는 로고 중 하나 이상 | 목록 노출 |
| `directory` | 한글 표기 없음 **그리고** 로고 없음 | 목록·홈·llms 제외, `pages/directory.html`과 카테고리 하단 접힘 목록에서만 링크 |

한글 표기 없는 레코드 749건의 절반이 해외 음반사·지역 소매점 스크랩이었다. 삭제하지 않는 이유는
URL이 이미 색인·301 그래프에 들어 있어서다. 로고나 한글 표기가 확인되면 자동으로 올라간다.

**색인 제외는 등급이 아니라 본문 분량으로 가른다**(`isNoindex()` = `directory` 그리고 본문 800자 미만,
2026-09-08). 등급은 목록·홈 노출을 정하는 기준이고, 그 안에서도 읽을 내용이 있는 페이지는 색인·sitemap에
남긴다. 종전에는 등급만으로 `noindex`를 걸어, 이미 색인·301 그래프에 들어간 URL이 새 URL로 교체되지
못했다 — 네이버 웹마스터 '리다이렉션된 페이지' 진단 108건 중 41건이 301 목적지가 `noindex`인 경우였다.
226건 중 202건이 이 기준으로 색인에 복귀했다. 등급 안내 문구는 2026-09-13에 페이지에서 없앴다(§2-e) —
다시 넣는다면 실제 `robots` 값과 일치시킬 것.

**외부 이미지는 핫링크하지 않는다.** `scripts/localize-external-assets.mjs`가 로고·대표 이미지·BI/CI를
`images/logos|photos|bici/`로 내려받는다(namu.wiki는 봇 차단이라 불가 → 로고 없음 처리 후 공식 사이트에서
재수집). 위키미디어는 호스트별 직렬화·식별 UA가 없으면 429를 돌려준다.

**대표 사진(2026-09-23)**: `scripts/fetch-wikidata-photos.mjs`가 QID 확정 core 브랜드에서 P18을 `images/photos/<slug>-wd-*.jpg`로 받고
저작자·라이선스를 `brand.imageCredit`에 남긴다(자유 라이선스·600px 이상·SVG/로고 파일 제외). 사진을 싣는 곳에는 저작자를 표기한다.
인물 사진은 초상권 때문에 싣지 않는다 — 육안 검수 후 스크립트의 `EXCLUDE`에 넣는다.
홈 '오늘의 브랜드'는 core + 로고 + 본문 200자 이상 전체가 후보이고(사진 없으면 로고 카드), 날짜 해시 최솟값으로 고르되
직전 `pool/2`일(최대 365일)에 나온 브랜드는 뺀다 — 상태 파일 없이 2026-09-01부터 매일을 재계산한다(`build-seo-extras.mjs`).

**Wikidata 팩트(`brand.wikidata`)**는 `scripts/enrich-wikidata-facts.mjs`가 entityLinks(QID 확정분)에서만
P17·P571·P159·P112·P749·P154를 가져온다. `countryOf()`/`foundedYear()`는 definition 근거가 없을 때만 이
값을 폴백으로 쓴다. 팩트 표(`factRows()`)는 값마다 출처를 남긴다.

## 2-c. 신규 브랜드 수록 (2026-09-07)

수록 후보는 `scripts/discover-wikidata-brands.mjs`가 Wikidata에서 찾고,
`scripts/import-wikidata-brands.mjs`가 레코드로 만든다.

**채택 조건**: ① 한국어 위키백과 문서가 있다(= 한글 표기가 실재한다) ② `P31/P279*`가 기업·브랜드·
소매체인·상표 ③ 사람·대학·리그·행정구역·작품은 P31 차단 목록으로 배제 ④ 한국어 본문 500자 이상.

**본문은 근거 밖으로 나가지 않는다.** 근거는 한국어 위키백과 문서 본문(앞 4,500자)과 Wikidata 팩트뿐이고,
LLM은 그 근거를 사전 문체로 다시 쓰는 일만 한다. 생성문에 **근거에 없는 숫자가 하나라도 있으면 그 브랜드는
수록하지 않는다**(`verifyText`). 격식체·추측 표현도 같은 기준으로 기각한다. 기각 사유는
`reports/wikidata-brand-import.json`에 남는다.

`entityLinks.source`는 `wikidata ko sitelink (import ...)`로 적는다 — 이 레코드는 그 개체에서 만들어졌으므로
§2의 P856 일치 규칙(기존 레코드에 sameAs를 붙일 때의 규칙)과는 근거가 다르다는 뜻이다.

LLM 호출은 배포 서버의 게이트웨이를 SSH 터널로 쓴다(`ssh -L 15055:127.0.0.1:5055`). 터널이 끊기면 전부
"파싱 실패"로 기각되므로 워치독으로 유지한다. 대량 수록은 `--no-fallback --concurrency 2 --batch 1~2`로 돌린다 —
Gemini 폴백은 research 키의 작은 Gemini 몫을 태우고, 소진되면 1시간짜리 429가 돌아온다.
수록 스크립트는 5배치마다 데이터를, 끝에서만 원장(`reports/wikidata-brand-import.json`)을 쓰므로 도중에 멈추면
원장을 데이터에서 복원한 뒤 재실행한다(안 그러면 저장분이 "이미 수록"으로 기각 기록된다).

**영문 근거 수록(`--source en`, 2026-09-12 사용자 승인).** 기준 목록(S&P 500·나스닥100 — `reports/index-coverage-*.json`)
기업 중 한국어 문서가 없거나 너무 짧은 개체는 영문 위키백과 본문 + 위키데이터 팩트를 근거로 수록한다. 숫자 검증·문체
규칙은 같고, 단위 환산(billion→억)은 근거 밖 숫자로 기각된다. 한글 표기는 위키데이터 ko 레이블이 있을 때만 쓰고,
없으면 원어만 쓴다(§1 음차 금지). `entityLinks.source`는 `wikidata en sitelink (import ...)`.

**새 레코드의 로고는 수록 직후 육안 검수한다.** Wikidata P154도 다른 개체 로고·옛 로고·간판 사진이 섞여 있다.

**주간 수록(2026-09-14, 배포 서버).** 매주 월 05:10 주간 리프레시 `[0-b]`가 `scripts/server/catalog-job.sh`를 부른다 — 사람들이 찾는
브랜드부터 주 20곳(어드민 '브랜드 수록' 탭에서 ON/OFF·목표 1~40).

```
후보 풀  discover-wikidata-brands --min-global 10 --min-kr 2 --out data/catalog/pool.json   (28일마다, 약 1,800곳)
   ↓     BLOCK_P31 + 기업 근거 속성(BUSINESS_PROPS: P452·P159·P1454·P176·P414·P1128·P127 중 하나) — 영화 시리즈·로고 문서 차단
수요     국내 = 네이버 데이터랩(기준어 '파타고니아' 대비 비율, 조회수 상위 120곳만 측정)
         국외 = 영문 위키백과 조회수(3개월) — 구글은 일반 검색량 API가 없어 공개된 대리 지표를 쓴다
         보조 = 서치 콘솔 검색어 중 페이지가 없던 브랜드(맨 앞)          → brand-demand.mjs, 국내·국외 번갈아 목표×1.6
수록     import-wikidata-brands --target 20 --records-dir content/brands --ledger data/catalog/ledger.json (키: brandatlas-catalog, 하루 40)
반영     apply-auto-brands.mjs — 서버 build_site 첫 단계 + 로컬 배포가 받아 온 뒤(멱등). 로고는 자동 게재(기본 ON), 어드민에서 '내리기'로 반려
```
- 서버의 `content/brands/`가 수록 레코드의 원본이다(매거진 원고와 같은 구조 — 미러 올릴 때 제외, 로컬 배포가 먼저 받아 간다). 로컬 데이터에는
  배포 때 반영되므로 그 뒤 커밋해 이력을 남긴다.
- **로고는 묻지 않고 싣는다(2026-09-14 사용자: "로고 다 승인했어. 앞으로 물어보지 말고 그냥 진행해줘").** 어드민 설정 `logoAutoApprove`(기본 ON).
  틀린 로고는 사용자가 어드민에서 내린다 — 세션에서 로고 검수를 요청하지 말 것.
- 로고 승인·반려는 매거진 trigger로 서버 작업을 깨우고, 공개 지문(`magazine-fp.mjs`)에 검수 결과가 들어 있어 즉시 다시 공개된다.
  작업이 도는 동안(빌드 11분) 누른 신호는 path 유닛이 버리므로, magazine-job.sh가 끝날 때 신호 파일이 시작 이후 바뀌었으면 다시 돈다.
- 게이트웨이·위키 API 장애로 난 기각은 원장에 남기지 않는다(다음 주에 다시 후보). 목표에 도달해 못 쓴 후보도 마찬가지.
- **브랜드 요청(2026-09-22)**: 어드민 '브랜드 수록' 탭 맨 위 '브랜드 요청 추가'에서 이름으로 검색(위키데이터 레이블·별칭 + 한국어 위키백과) →
  정확도 순(이름 일치 > 기업 근거 속성 > 한국어 문서 > 문서 언어 수) → '사전에 추가'가 `data/catalog/requests.json`에 넣고 trigger를 건다.
  `magazine-job.sh` ②-b가 `scripts/server/catalog-requests.mjs`로 주간 수록과 같은 검증(`import-wikidata-brands.mjs --only`, 한국어 근거 → 짧으면 영문)을 돌리고,
  수록되면 공개 지문이 바뀌어 같은 실행에서 빌드·공개된다. 판정(`_entity_view`)은 수록 스크립트의 BLOCK_P31·BUSINESS_PROPS를 읽어 쓴다.
  위키백과 문서가 없는 브랜드는 근거가 없어 수록하지 않는다(§2). 같은 원장·키(brandatlas-catalog, 하루 40)를 쓴다.
- **로고 직접 올리기(2026-09-22)**: 어드민 '로고 올리기' 탭. 브라우저가 800px로 줄여 PNG/JPEG로 보내고(SVG는 여기서 PNG가 된다 —
  서버는 PNG·JPEG·WebP만 받는다. SVG는 사이트 출처에서 스크립트가 돌 수 있다), 어드민이 `~/brandatlas-admin/data/logo-uploads/`(manifest.json +
  `<slug>-up-<hash8>.<ext>`)에 둔다. 서버 `build_site`가 `apply-logo-uploads.mjs --from`으로 `content/logo-uploads/`에 옮겨 반영하고(자동 수집 로고보다 우선,
  지우면 `logoBeforeUpload`로 복귀), 공개 지문에 manifest가 들어 있어 올리는 즉시 다시 공개된다. 로컬 배포는 `content/logo-uploads/`를 받아 와 반영한다(미러 제외).

## 2-d. 테마 컬렉션 (2026-09-12)

업종(`domainSlug`)과 별개의 가로축. 정의는 `scripts/lib/collections.mjs`(P452·P31 QID 목록 + include/exclude),
편입은 `scripts/assign-collections.mjs`가 `brand.collections`에 쓰고 근거를 `reports/collections.json`에 남긴다.
편입 기준은 Wikidata 클레임뿐이다 — 이름·설명 키워드로 넣지 않는다. 5건 미만 컬렉션은 허브를 만들지 않는다.

`industry` 필드가 있는 컬렉션(현재 `ai`)은 허브 대신 **산업 분류로 발행**한다 — 편입 브랜드의 `domainSlug`를
그 산업으로 옮기고 원래 값은 `industryBefore`에 남긴다(편입에서 빠지면 되돌린다). 같은 목록의 허브가 두 벌 생기지
않도록 `collection/ai.html`은 `category/ai.html`로 301. `data.industries[].pinned` 산업은 모든 산업 목록의 맨 앞에,
홈·산업별 카드 그리드에서는 줄 전체 폭으로 놓인다.

**한글 표기 보강**은 `scripts/add-korean-labels.mjs` — QID가 확정된 레코드에 한해 Wikidata ko 레이블이나
한국어 위키백과 문서 제목을 넣는다. 음차 생성은 금지(§1)이므로 근거가 없으면 비워 둔다.

## 2-e. 아틀라스 매거진 (2026-09-13)

브랜드 여러 곳을 한 주제로 엮는 기획 기사. 원고는 `content/magazine/*.md`(`---json` 메타 + 본문), 빌더는
`scripts/build-magazine.mjs`, 지면 스타일은 `magazine.css`(사이트 CSS 위에 얹음). 애드센스 심사의 '가치 없는 콘텐츠'
판정 대응으로 만들었다 — 위키 재서술과 달리 여러 항목을 가로질러 읽는 편집 콘텐츠다.

- **발행 주기**: 월간 호(No.01 = 2026년 9월호) + 매주 한 편. 원고의 `date`가 공개일이고, 공개일 전 원고는 빌드에서 빠진다
  (표지에 '공개 예정'만 표시). 주간 리프레시(월 05:10)가 그날 기사를 자동 공개한다. 미리 보기는 `--preview`(배포 금지).
- **사실은 브랜드 데이터 밖으로 나가지 않는다.** `verifyArticle()`이 본문의 숫자가 참조 브랜드의 본문·팩트·아카이브 값에
  없으면 빌드를 멈춘다. 시대 표기처럼 근거가 필요 없는 숫자만 메타 `allowNumbers`에 적는다. 연도·인명·색상값은 항목에 있는 것만 쓴다.
- **문체**: im-not-ai(humanize-korean)의 규칙을 따른다 — 연결어미 뒤 쉼표, 번역투, 과장 어휘, 결말 공식을 쓰지 않는다.
  원고마다 `prepare_monolith_input.py`로 위험도를 재고 low/light가 아니면 고친다.
- 본문 문법: `## 소제목`, `::plate slug, … | 캡션`(로고 도판), `::palette slug | 캡션`(brandArchive 색상 띠),
  `::quote 문장 | 출처`, `[글](brand:slug)`.
- 연결: 홈 '아틀라스 매거진'(최신 3편), 브랜드 페이지 '매거진에서 읽기'(본문 해시 뒤에 붙여 신선도 원장에 영향 없음),
  sitemap-hubs(lastmod = 원고 date/modified), llms.txt.
- 빌드 순서: `build-brand-pages` → `build-magazine` → `build-brand-history` → `build-seo-extras`.

**매거진 관련 작업은 전부 배포 서버에서 돈다(2026-09-13 사용자 지시 — "이거 중요해").** 원고의 원본도 서버다.

```
[배포 서버]
 /home/developer/brandatlas-src/            사이트 소스 미러(로컬 배포가 올림) — content/magazine/ 만은 서버 소유(로컬이 덮어쓰지 않음)
 /home/developer/brandatlas-admin/data/magazine/  settings·decisions·drafts(.json/.md)·queue.json·.published-fp
 systemd 사용자 유닛 brandatlas-magazine.{service,timer,path} → brandatlas-src/scripts/server/magazine-job.sh  (로그 ~/brandatlas-logs/magazine.log)
   · 주 1회: 월 05:10 주간 리프레시(brandatlas-weekly)가 먼저 `magazine-job.sh --no-publish`(초안·배정)를 부르고, 전체 빌드에서 그날 공개일 기사를 연다
   · path: 어드민 '지금 시작'·승인·반려 → data/magazine/trigger 변경 → 즉시 실행(③ 공개까지)
   · 게이트웨이 키: 매거진 전용 클라이언트 brandatlas-magazine(하루 20, research와 한도 분리, 2026-09-14) — ~/brandatlas-admin/llm-gateway-key
   · 모델: provider "claude"(2026-09-23) — model은 보내지 않는다(게이트웨이가 claude-sonnet-5로 정한다). timeout_ms 480000(5분이면 잘린다)
   ① 자동 준비 ON이고 (예약 ≤14일치 → 하루 1회 | '지금 시작') → magazine-auto.mjs: 각도 선정 → 게이트웨이(127.0.0.1:5055) 초안
      → 자동 검증(숫자·slug·국가 혼동·금지 표현·분량·humanize) → 실패 시 1회 재작성 → 대기열. 한도로 오래 기다려야 하면 exit 75(다음 시각 재시도)
   ② magazine-sync.mjs: 어드민 승인·반려 반영, 승인분을 그 달 빈 월요일에 배정해 content/magazine/으로(meta.auto=true)
   ③ 원고 지문(파일+공개일 도래 수)이 바뀌면 서버에서 전체 빌드(약 11분) → staging → 웹루트(flock 공유 잠금)
[로컬]
 deploy-brandatlas.sh: 서버 원고를 먼저 받아 옴(바뀌었으면 다시 빌드) → 소스 미러 올림(원고 폴더 제외) → 공개. 서버 원고가 비어 있으면 받아 오기 생략(안전장치)
 주간 리프레시도 서버에서 돈다(2026-09-14) — 로컬 deploy/weekly-refresh.sh 는 서버 유닛을 깨우는 래퍼일 뿐이다
```
- 설치·재설치: `deploy/setup-server-jobs.sh`(멱등 — 도구·키(600)·미러·지문(처음만)·systemd 유닛). 공개 제외 목록은 `scripts/server/publish-excludes.txt` 하나를 로컬 배포와 서버 공개가 같이 쓴다.
- **로컬에서 매거진 원고를 직접 고치면 서버에 반영되지 않는다**(원고 폴더는 서버 소유라 미러에서 제외). 사람이 쓴 원고는 서버 `brandatlas-src/content/magazine/`에 올린다.
- 자동 공개는 없다 — 승인(또는 '검증 통과 시 자동 예약', 기본 OFF)된 초안만 예약된다. 서버 원고는 git에 자동으로 들어가지 않으므로
  세션에서 `rsync`로 받아 커밋해 이력을 남긴다.

**독자에게 운영 용어를 보이지 않는다(2026-09-13).** "디렉토리 등급", "수록 자료를 그대로 옮긴 것", "메타데이터 중심으로 관리"
같은 문구는 미완성·복제 신호로 읽혀 광고 심사에서 걸린다. 등급 안내문은 없앴고(`brand-render.mjs`), 아카이브 수집분의 운영 문장은
`scripts/clean-archive-boilerplate.mjs`(멱등)가 구조화 값으로 다시 쓴다. 디렉토리 목록의 공개 명칭은 '원어 표기 브랜드'.
지수 구성 기업(S&P 500·나스닥100, `b.indexMember` — `apply-index-sectors.mjs`가 표시)은 한글 표기·로고가 없어도 목록에 올린다.

## 2-f. 브랜드 연대기 (2026-09-26)

`/brand-history/` — 인장에서 AI까지 473개 사건을 10개 분야×8개 시대 격자로 놓은 연대기. 홈 첫 화면(히어로 바로 아래) 티저·주 메뉴 '연대기'·푸터에서 연결한다.

```
content/brand-history/brand-history.html   원본(편집자 단일 HTML). 새 판은 이 파일만 바꿔 넣는다 — 빌더가 LANES·ERAS·RAW 배열을 읽는다
content/brand-history/links.json           "연도|제목" → 브랜드 slug 또는 "wd:QID"(미수록 브랜드 — 레코드가 생기면 자동 연결). 이름 유사 자동 연결 금지
scripts/lib/brand-history.mjs              로더·홈 티저·브랜드 페이지 역링크용 맵
scripts/build-brand-history.mjs            → brand-history/index.html (정적 시맨틱 목록 + JSON-LD) · reports/brand-history.json
assets/brand-history.{js,css}              격자는 정적 목록(#bh-list li)을 읽어 그린다 — 본문과 화면이 한 원천
scripts/make-history-logos.py              images/history/<slug>.webp 썸네일(최대 200x100, 평균 4KB) + manifest. 연결 추가 후 실행
```
- 연결 기준: 항목이 그 브랜드 자체의 창업·로고·색·광고를 다룰 때만. 이름이 같아도 다른 회사면 잇지 않는다(1887 야마하 ≠ 야마하 발동기, 삼성상회 ≠ 삼성전자).
- 연대기 연도는 원본의 값이다. 사전의 `foundedYear()`와 다른 창업 항목은 `reports/brand-history.json`의 `yearDiffs`에 남기고 고치지 않는다.
- 썸네일은 manifest의 원본 경로가 현재 `b.logo`와 같을 때만 쓴다(어드민 로고 교체 시 원본으로 폴백).
- 브랜드 페이지의 '브랜드 연대기에서 보기'는 매거진 역링크처럼 본문 해시 뒤에 붙는다(신선도 원장 영향 없음).

## 2-g. SNS 자동 운영 (2026-11-13)

어드민 'SNS' 탭. 매일 한 편을 브랜드 데이터에서 기획해 카드뉴스(1080x1350 JPEG)·릴스(1080x1920 MP4)로 만들고
인스타그램·스레드·페이스북 페이지에 올린 뒤 성과를 모아 다음 기획에 반영한다. 전부 배포 서버에서 돈다.

```
brandatlas-social.timer(15분) / .path(어드민 신호) → scripts/server/social-tick.sh → scripts/social/run.mjs
  ① 토큰 연장(IG·스레드 7일마다)  ② plan.mjs: 시리즈 선택(weights.json 가중치) → 데이터로 슬라이드 → AI 문구(verifyCopy, 실패 2회면 규칙 문구)
     → render.mjs(헤드리스 Chrome → JPEG, 릴스 요일은 ffmpeg zoompan+xfade+BGM)  ③ publish.mjs  ④ insights.mjs(6시간마다 지표, 시리즈 가중치, 주간 AI 분석)
데이터 ~/brandatlas-admin/data/social/{settings,weights,analysis,status}.json · posts/<id>/{post.json,01.jpg…,reel.mp4}
토큰 ~/brandatlas-admin/social-tokens.json(600, 어드민에서만 입력·응답에 싣지 않음) · 로그 ~/brandatlas-logs/social.log
미디어 공개 주소 https://brandatlas.co.kr/admin-api/sns/<id>/<01|reel> — 확장자 없음(nginx 확장자 정규식 location 회피), 반려·폐기분은 404
```
- 시리즈: 오늘의 브랜드·로고 변천·브랜드 연대기·아틀라스 매거진·숫자로 보는 브랜드(SEC 매출)·새로 수록한 브랜드(월요일). 사실은 데이터 밖으로 나가지 않는다(§2).
- 기본값은 자동 생성 OFF·자동 발행 OFF(승인한 것만 발행). 설치·재설치: `deploy/setup-social-jobs.sh`(멱등).
- 템플릿은 officetel-social, 발행 흐름은 officetel-social/bin/publish.mjs, 릴스 움직임·BGM은 short-gengen engine에서 가져왔다(`scripts/social/assets/NOTICE.md`).

## 2-h. 탄생일·탄생 달력 (2026-11-14)

`brand.founded {date:"YYYY-MM(-DD)", precision, sources, checkedAt}` — 브랜드가 태어난 연월(일). 근거는 셋뿐이다:
Wikidata P571(월·일 정밀도만), 한국어·영문 위키백과 문서 첫 구역 정보상자의 설립 필드, 브랜드 본문의 "YYYY년 M월 … 설립" 문장.
판정은 `scripts/lib/founding.mjs`의 `decideFounded()` — 사이트가 표시하는 설립 연도(`foundedYear`)와 같은 연도의 후보만 쓰고,
월이 갈리면 싣지 않으며, 일은 일치할 때만 싣는다. 원장 `reports/founding-dates.json`, 조회 캐시 `reports/founding-cache.json`.

- 일괄: `node scripts/enrich-founding-dates.mjs [--only-missing]` (데이터 보강 단계, 빌드 전).
- **신규 브랜드는 수록할 때 바로 판정한다** — `import-wikidata-brands.mjs`가 같은 함수로 `founded`를 레코드에 넣는다(서버 주간 수록·요청 수록 공통).
- 표시: 팩트 표 '탄생' 행(→ 그 달 허브), 브랜드 페이지 'N월에 태어난 브랜드'(본문 해시 뒤), 홈 'N월에 태어난 브랜드'(빌드 시점의 달),
  허브 `/month/`(열두 달)·`/month/MM.html`(큰 숫자 머리·올해 주년·날짜 달력·연대순 목록). 5곳 미만인 달은 허브를 만들지 않는다.
- 주년은 빌드 연도 기준 10년 단위와 25·75주년만 센다. 월간 기획(렌즈 로테이션)은 `.omc/plans/brand-atlas-monthly-births-2026-11.md`.

## 2-i. 브랜드 그룹 (2026-11-16)

모기업 아래 산하 브랜드 묶음. `brand.group`(대표 slug)·`brand.groupBasis`(근거 문장), 허브 `/group/<slug>.html`·`/pages/groups.html`.
**모든 편입에 근거가 있어야 한다.** 근거는 둘뿐이다 — ① Wikidata P749(현재·종료/deprecated 제외, 지분 보유자 P127은 쓰지 않음)
② `scripts/lib/groups.mjs`의 CURATED 후보를 `scripts/verify-group-evidence.mjs`가 검증한 것(위키데이터 소유 체인, 또는 그 브랜드 위키백과 도입부에
그룹 이름과 소속·소유 표현이 함께 있을 때). 근거가 없으면 편입하지 않는다 — 기억으로 넣지 말 것. 근거는 `reports/brand-group-evidence.json`.
- 새 후보를 넣으면 `verify-group-evidence.mjs --only <head>` → `assign-groups.mjs` 순. 낡은 소유 값은 `EXCLUDE`, 사업부 대표는 `DROP_HEADS`.
- 허브는 대표 포함 3곳 이상일 때만(`MIN_GROUP_BRANDS`). 대표가 다른 그룹 구성원이면 상위 그룹으로 접는다.
- 서버 주간 리프레시·`common.sh`·로컬 배포가 `assign-groups.mjs`를 컬렉션 편입 뒤에 돌린다(캐시 `reports/wikidata-group-claims.json`).

## 2-j. 지역 특산물·지자체 브랜드 (2026-12-03)

`/지역/` · `/en/region/` — 광역 16곳의 도시브랜드(슬로건·로고·캐릭터·공동브랜드)와 지리적표시 174품목(농산·수산·임산)을 국문·영문으로 싣는다.

```
content/region/source/       공식 원본(농관원 CSV 2종·수품원·산림청) → scripts/import-region-gi.py → gi.json
content/region/text.json     품목 설명(국·영) — scripts/write-region-text.mjs (없는 id만 생성, 효능 표현·원문에 없는 숫자 기각)
content/region/provinces.json 지자체 공식 누리집에서 확인한 값 + en 번역. 로고는 images/region/
content/region/meta.json     updated = sitemap lastmod. 데이터를 바꾸면 같이 올린다
scripts/build-region.mjs     (build-brand-history 다음, build-seo-extras 앞)
```
- 사실은 위 파일 밖으로 나가지 않는다. 근거 없는 칸은 비운다. 건강·효능 표현 금지. 산림청 목록에는 대상지역 열이 없어 품목명 지명으로 광역만 묶고 지역 칸은 싣지 않는다.
- 로고는 원본 그대로(SVG만 PNG 변환) 출처 링크와 함께 싣는다. 여러 곳이 공공누리 상업적 이용금지 표시지만 사이트에 광고를 붙이지 않을 가능성이 커 게재한다(2026-12-04 사용자). 광고를 붙이게 되면 다시 검토, 지자체 요청이 오면 내린다.
- 키워드 근거: david.seo(네이버) `{지역} 특산물`·품목명·`{시} 캐릭터`, 구글 자동완성 `{region} famous food/specialty`. '지자체 브랜드' 자체는 월 10회 수준.
- 주소(2026-12-04): 국문 `/지역/<광역>/<시군>/`(index.html, 이름은 `lib/region.mjs`의 `koSlug`·`koPath`), 영문 `/en/region/<slug>.html`·`/en/region/city/<slug>.html`. sitemap·canonical은 percent-encoding. 하루 동안 쓴 `/region/…`은 nginx map으로 301(`deploy/brandatlas-redirects.map` — 지우지 말 것).
- 시·군(2026-12-04): `content/region/cities.json` = `import-city-brands.py <조사폴더> content/region/source/city-list.json`(저장한 공식 페이지에 문구가 없으면 버림) → `translate-city-brands.mjs`. 품목도 확인 항목 2개도 없으면 페이지를 만들지 않고, 품목 없이 항목이 2개면 noindex. 자치구 69곳은 대상 아님. 로고는 컨택트 시트로 육안 검수(제외는 `LOGO_EXCLUDE`).
- 전남광주통합특별시는 공식 상징 페이지가 준비 중(2026-12-03) — 게시되면 로고·슬로건 교체.

**RSS는 공개하지 않는다(2026-11-17 사용자 지시).** 무단 수집·복제 우려로 `rss.xml`·`<link rel="alternate">`·푸터/홈 링크·llms.txt 항목·검증(AC-D1)을 모두 뺐다. 빌드가 남은 `rss.xml`을 지운다 — 다시 만들지 말 것.

## 3. 빌드·배포

```bash
# 데이터 보강(필요 시, 순서 고정)
node scripts/localize-external-assets.mjs   # 외부 이미지 로컬화
node scripts/enrich-wikidata-facts.mjs      # Wikidata 팩트 + Commons 로고
node scripts/fetch-official-logos.mjs       # 공식 사이트에서 로고(로고 없는 브랜드만)
node scripts/prune-logo-history.mjs         # 파일 없는 BI/CI 항목 제거
node scripts/enrich-founding-dates.mjs      # 탄생일(§2-h)

# 사이트 빌드(순서 고정)
node scripts/build-brand-pages.mjs     # 브랜드 페이지 + thin/directory 판정 + 신선도 원장
node scripts/build-magazine.mjs        # 아틀라스 매거진(공개일이 지난 원고만, 숫자 검증 실패 시 중단)
node scripts/build-brand-history.mjs   # 브랜드 연대기(/brand-history/)
node scripts/build-region.mjs          # 지역 특산물·지자체 브랜드(§2-j)
node scripts/build-seo-extras.mjs      # 허브·홈·가나다·국가·로고월·sitemap·robots·llms.txt·검색 인덱스
```

페이지 골격은 `scripts/lib/page-shell.mjs`(헤더·푸터·`<head>`), 브랜드 본문은 `scripts/lib/brand-render.mjs`,
타일·이름 목록은 `scripts/lib/markup.mjs`. 허브는 전부 app.js 없이 완결된다. 검색은 `data/search-index.json`
(슬림, 초성 포함)만 받는다 — 8MB 원본 JSON을 허브에서 fetch하지 않는다.

**순서 고정.** 앞이 `reports/thin-pages.json`(noindex = thin + directory 판정)을 쓰고 뒤가 그걸 읽어
sitemap에서 제외한다. 순서를 바꾸면 noindex 페이지가 sitemap에 남는다.

두 빌더는 내용이 같으면 파일을 **다시 쓰지 않는다**(`writeIfChanged`). sitemap의
lastmod가 파일 mtime에서 나오므로, 매번 전량을 덮어쓰면 바뀐 게 없는데도 "전부 갱신됨"
신호를 보내게 되고 크롤러는 그 lastmod를 신뢰하지 않게 된다. 이 동작을 없애지 말 것.

### 신선도 원장 (`reports/page-dates.json`)

`dateModified`는 이 원장에서 나온다. 빌더가 렌더 본문 **텍스트**(태그 제거)의 해시를 원장과 비교해
**실제로 바뀐 페이지만** 오늘 날짜로 갱신한다(마크업·디자인만 바뀐 재빌드는 갱신으로 치지 않는다). 매 빌드 오늘 날짜를 찍으면 sitemap `lastmod`와 마찬가지로
거짓 신선도 신호가 되고, 크롤러는 그 값을 신뢰하지 않게 된다.

원장이 없으면 배포본(`brand/<slug>.html`)에서 본문만 떼어내 해시해 스스로 복구하므로 유실돼도
전량이 "오늘 갱신"으로 튀지 않는다. **이 자기복구 경로를 없애지 말 것.** `published`는 파일
mtime으로 시딩된다.

### 엔티티 연결 (`sameAs`)

`scripts/enrich-wikidata-entity-links.mjs`가 Wikidata **P856(공식 웹사이트) URL 완전 일치**로만
개체를 확정해 `brand.entityLinks`에 기록한다. **이름 유사도 매칭을 도입하지 말 것** — 초기 구현이
`intel.com`에서 "Flea"를, `ralphlauren.com`에서 창업자(사람)를 골랐다. 채택 조건은 ① 한 QID가 한
브랜드에만 대응 ② `P31/P279*`로 조직·브랜드 개체 확인 ③ 레이블이 브랜드명과 일치. 셋을 통과해
하나로 좁혀지지 않으면 아무것도 쓰지 않는다. 채택·기각 근거는 `reports/wikidata-entity-links.json`.

잘못된 `sameAs`는 검색엔진에 "이 페이지는 다른 회사를 설명한다"고 선언하는 것과 같다.
커버리지보다 정확도가 우선이다(§2와 같은 원칙).

배포 전 **검증 4종을 모두 통과**해야 한다:

```bash
node scripts/verify-crawl-graph.mjs      # 정적 링크 도달성·깊이·끊긴 링크
node scripts/qa-seo.mjs                  # sitemap↔파일, JSON-LD, canonical, noindex
node scripts/audit-seo.mjs               # 수용기준 20항목 (A~D + GEO G2~G8)
node scripts/verify-redirects.mjs --all  # 301 전건
```

주간 자동화는 **배포 서버**의 `scripts/server/weekly-refresh.sh`(systemd 사용자 유닛 `brandatlas-weekly.timer`, 월 05:10,
로그 `~/brandatlas-logs/weekly.log`, 2026-09-14 로컬 cron에서 옮김)가 매거진 → 브랜드 주간 수록(§2-c) → 섹터·컬렉션 → 빌드 → 어드민 스냅샷 → 검증 → 공개 → 색인 측정을 돌리고,
수용기준 미달이면 배포하지 않는다.

---

## 4. URL·자산 이전

`scripts/migrate-slugs.mjs`(slug), `scripts/cleanup-duplicates-and-assets.mjs`(중복
레코드·로고 파일명). 이전 후에는 반드시:

1. `migrate-slugs.mjs --sync-only` — 데이터에 브랜드 사본이 여러 벌 있고
   (`brands` 492건 등) `relatedBrands()`가 그 사본을 참조한다. `allBrands`만 고치면
   "함께 읽을 브랜드"가 구 URL을 가리켜 링크가 끊긴다.
2. `deploy/apply-redirects.sh` — nginx 301 map 적용(멱등, `nginx -t` 실패 시 자체 원복).
3. `verify-redirects.mjs --all`

**301 map은 항상 기존 항목에 더한다.** 회차별 plan으로 덮어쓰면 지난 이전분의
리다이렉트가 통째로 사라진다(실제로 519건이 1건으로 줄어 git에서 복구했다).

**정규 호스트는 apex다.** `www`는 301로 apex에 보낸다(`deploy/apply-canonical-host.sh`, 멱등).
443 `server_name`에 apex와 www를 같이 두면 두 호스트가 같은 바이트를 200으로 돌려주고, canonical
순응도가 낮은 네이버에서 색인이 갈린다. 80번 블록에는 ACME 갱신을 위해 www를 남겨 둔다.

nginx 주의사항:
- 설정 백업은 `sites-enabled` **밖**에 둔다. 그 안에 두면 백업까지 설정으로 로드된다.
- `map_hash_bucket_size`는 `conf.d/00-map-hash-bucket.conf`에 있다. nginx는 첫 `map`
  블록에서 값을 확정하므로 사전순으로 앞서야 한다.

---

## 5. 운영 어드민

`https://brandatlas.co.kr/admin/` — 색인 추이, 크롤러 방문, 콘텐츠 품질, 엔티티 연결,
수용기준, 검색어트렌드를 본다. 비밀번호 단일 인증(`~/.config/brandatlas/env`).

```
admin/admin_server.py     백엔드 (표준 라이브러리만, 127.0.0.1:8810)
admin/public/             UI (빌드 스텝 없음)
deploy/setup-admin.sh     최초 설치 — systemd 시스템 유닛 + nginx + 비밀번호 (멱등)
deploy/deploy-admin.sh    UI·스냅샷 갱신
```

**어드민 UI는 사이트 웹루트에 두지 않는다.** 사이트 배포가 `rsync --delete`로 웹루트를
통째 덮어써서 매번 지워진다. `/var/www/brandatlas-admin/`에 따로 둔다. 홈 디렉토리에
두는 것도 안 된다 — nginx(www-data)가 `developer`의 700 디렉토리에 들어갈 수 없다.

**nginx location은 `^~ /admin/`이어야 한다.** 이 설정에는 `~* \.html$`·`~* \.(css|js|…)$`
정규식 location이 앞에 있고 nginx는 정규식을 prefix보다 먼저 고른다. `^~`가 없으면
`/admin/app.js`가 사이트 웹루트에서 찾아져 404가 된다.

**systemd는 사용자 유닛이 아니라 시스템 유닛이다.** 크롤러 분석이 nginx 로그
(640 www-data:adm)를 읽어야 하는데 `developer`의 user manager는 오래전 그룹으로 떠 있어
`adm`이 빠져 있다. 세션을 재시작하면 같은 매니저에 물린 LLM 게이트웨이도 죽는다.

**구글 서치 콘솔(2026-09-13)**: GA4와 같은 서비스 계정(`brandatlas-admin@brandatlas.iam.gserviceaccount.com`)이 HTML 파일
소유권 확인으로 URL 접두어 속성 `https://brandatlas.co.kr/`의 소유자다. **웹루트의 `googled16cb13cacb89c16.html`을 지우지 말 것** —
지우면 소유권이 풀려 어드민 '구글 서치콘솔' 탭과 주간 기록(`track-index.mjs`의 `google` 필드)이 멈춘다. 서치 콘솔 화면의 '사용자 추가'는
서비스 계정 이메일을 "사용자를 찾을 수 없음"으로 거부해서 이 경로를 썼다(Site Verification API 사용).

데이터는 `reports/admin-snapshot.json`(빌드 산출)과 실시간 조회(네이버 API·nginx 로그)를
합쳐 쓴다. 스냅샷은 `scripts/build-admin-snapshot.mjs`가 만들고 주간 리프레시에 물려 있다.

---

## 6. 현황·계획

- 계획서: `.omc/plans/brand-atlas-geo-visibility-2026-09.md`(GEO·잔여 결함),
  `.omc/plans/brand-atlas-search-visibility-2026-08.md`(크롤 그래프·키워드 정렬)
- 색인 추적: `.omc/state/seo-index-log.json` (`scripts/track-index.mjs`)
- 변경 이력: `CHANGELOG.md`
