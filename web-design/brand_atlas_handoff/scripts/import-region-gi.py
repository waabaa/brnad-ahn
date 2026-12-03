#!/usr/bin/env python3
"""Build content/region/gi.json from the official GI registries in content/region/source/.

Sources (public data, no use restriction):
  mafra-gi-status-*.csv  agricultural GI status list (authoritative: only these are listed)
  mafra-gi-features.csv  official English names and characteristics, joined by Korean name
  nfqs-gi.csv            fishery GI list (area = registered organisation address)
  forest-gi.csv          Korea Forest Service forestry GI list as of 2026-07 (cancelled rows skipped)
Usage: python3 scripts/import-region-gi.py
"""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "content/region/source"

# Province names as they appear in registry addresses, including pre-merger and pre-rename forms.
PROVINCES = {
    "seoul": ["서울"], "busan": ["부산"], "daegu": ["대구"], "incheon": ["인천"],
    "jeonnam-gwangju": ["전남광주", "전라남도", "전남", "광주광역시"],
    "daejeon": ["대전"], "ulsan": ["울산"], "sejong": ["세종"], "gyeonggi": ["경기"],
    "gangwon": ["강원"], "chungbuk": ["충청북도", "충북"], "chungnam": ["충청남도", "충남"],
    "jeonbuk": ["전북", "전라북도"], "gyeongbuk": ["경상북도", "경북"],
    "gyeongnam": ["경상남도", "경남"], "jeju": ["제주"],
}
# Rows that name only the city/county, or that moved to another province (Gunwi -> Daegu, 2023).
COUNTY_FALLBACK = {"양구군": "gangwon", "이천시": "gyeonggi", "안성시": "gyeonggi", "고령군": "gyeongbuk", "군위군": "daegu", "울주군": "ulsan", "서생면": "ulsan"}
# (name prefix, province, city/county). "덕유산" spans several counties, so it is listed with the nationwide items.
FOREST_PLACES = [
    ("덕유산", "nationwide", ""), ("정안", "chungnam", "공주시"), ("울릉", "gyeongbuk", "울릉군"), ("남해", "gyeongnam", "남해군"),
] + [(c[:-1], p, c) for p, cs in {
    "gangwon": "양양군 횡성군 홍천군 정선군 태백시 인제군 강릉시 원주시 영월군 평창군",
    "jeonnam-gwangju": "장흥군 구례군 광양시 영암군 진도군 담양군 화순군 해남군",
    "gyeongnam": "산청군 거제시 함양군 밀양시",
    "gyeongbuk": "경산시 봉화군 상주시 영덕군 문경시 울진군 청도군 김천시",
    "chungnam": "청양군 천안시 부여군",
    "chungbuk": "영동군 보은군 충주시",
    "gyeonggi": "가평군",
    "jeonbuk": "무주군 완주군",
}.items() for c in cs.split()] + [("제주", "jeju", "")]
NATIONWIDE = {"국내", "전국", "대한민국"}


def key(name):
    return re.sub(r"\s+|\(.*?\)", "", name or "")


def iso(d):
    d = re.sub(r"\D", "", d or "")
    return f"{d[:4]}-{d[4:6]}-{d[6:8]}" if len(d) >= 8 else ""


def county_of(area):
    text = re.sub(r"[가-힣]*(특별자치도|특별자치시|특별시|광역시|특례시)", " ", area)
    for token in re.findall(r"[가-힣]+", text):
        m = re.match(r"([가-힣]{1,4}?[시군구])(?:$|일원|일대|전역)", token)
        if m and not token.startswith(("행정", "전라", "경상", "충청")):
            return m.group(1)
    m = re.search(r"창원(?=특례시)", area)
    return "창원시" if m else ""


def province_of(area, county):
    if area.strip() in NATIONWIDE:
        return "nationwide"
    if county == "군위군":
        return "daegu"
    head = area.replace("행정구역상의", "").replace("행정구역상", "").strip()
    for slug, names in PROVINCES.items():
        if any(head.startswith(n) for n in names):
            return slug
    if head.startswith("경북북도"):  # typo in the source row
        return "gyeongbuk"
    for token, slug in COUNTY_FALLBACK.items():
        if token in area:
            return slug
    for slug, names in PROVINCES.items():
        if any(n in area for n in names):
            return slug
    return ""


def rows(path, encoding="utf-8-sig"):
    with open(path, encoding=encoding, newline="") as f:
        return [{k.strip(): (v or "").strip() for k, v in r.items() if k} for r in csv.DictReader(f)]


def item(cat, no, name, date, area, **extra):
    county = county_of(area)
    return {"id": f"{cat}-{re.sub(r'[^0-9]', '', no)}", "cat": cat, "no": no, "nameKo": name.strip(), "date": iso(date),
            "area": area, "county": county, "province": province_of(area, county), **extra}


def status_rows(path):
    """Some rows carry unquoted commas in the name or the area, so the 8-digit date cell anchors the split."""
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        next(reader)
        for cells in reader:
            d = next(i for i, c in enumerate(cells) if re.fullmatch(r"\d{8}", c.strip()))
            area = cells[d + 1:-2] if len(cells) - d > 3 else cells[d + 1:d + 2]
            yield {"등록번호": cells[0].strip(), "등록명칭": cells[1].strip(), "등록일자": cells[d].strip(),
                   "대상지역": ", ".join(c.strip() for c in area), "구성현황": cells[-1].strip()}


def main():
    features = {key(r["지리적표시한글명칭"]): r for r in rows(SRC / "mafra-gi-features.csv")}
    out = []
    status = sorted(SRC.glob("mafra-gi-status-*.csv"))[-1]
    for r in status_rows(status):
        f = features.get(key(r["등록명칭"]), {})
        text = f.get("지리적표시특징", "")
        en = f.get("지리적표시영문명칭", "")
        out.append(item("agri", r["등록번호"], r["등록명칭"], r["등록일자"], r["대상지역"],
                        org=r.get("구성현황", ""), nameEn="" if en == "null" else en.strip(),
                        features="" if text == "null" else text))
    for r in rows(SRC / "nfqs-gi.csv"):
        entry = item("fish", r["등록번호"], r["등록명칭"], r["등록일자"], r["업체주소"],
                     org="", nameEn=r["영문명칭"], features="", item=r["품종"])
        out.append(entry)
    forest = SRC / "forest-gi.csv"
    if forest.exists():
        for r in rows(forest):
            name = r["등록명칭"]
            if "(취소)" in name:
                continue
            # The forest registry has no area column; the place prefix of the protected name is the only locator.
            slug, county = next(((s, c) for prefix, s, c in FOREST_PLACES if name.startswith(prefix)), ("", ""))
            if not slug:
                raise SystemExit("unknown forest place: " + name)
            out.append({"id": f"forest-{re.sub(r'[^0-9]', '', r['등록번호'])}", "cat": "forest", "no": r["등록번호"], "nameKo": name,
                        "date": r["등록일자"], "area": "", "county": county, "province": slug, "org": "", "nameEn": "", "features": "",
                        "sourceUrl": r.get("sourceUrl", "")})
    missing = [x["nameKo"] + " | " + x["area"] for x in out if not x["province"]]
    if missing:
        raise SystemExit("province not resolved:\n" + "\n".join(missing))
    assert len({x["id"] for x in out}) == len(out), "duplicate id"
    (ROOT / "content/region/gi.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    count = {}
    for x in out:
        count[x["province"]] = count.get(x["province"], 0) + 1
    print(f"gi.json: {len(out)} items, agri without features {sum(x['cat'] == 'agri' and not x['features'] for x in out)}", count)


if __name__ == "__main__":
    main()
