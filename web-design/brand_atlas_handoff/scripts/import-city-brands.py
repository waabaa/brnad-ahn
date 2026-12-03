#!/usr/bin/env python3
"""Verify city/county research results and write content/region/cities.json.

Input: a research work directory holding */results/<slug>.json, */pages/ and */logos/.
Every text value must appear in the saved official page it cites; descriptions may not carry numbers
absent from that page or any health claim; sources must be the government's own site.
Usage: python3 scripts/import-city-brands.py <work-dir> <cities-list.json>
"""
import json
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
LOGOS = ROOT / "images/region/city"
HEALTH = re.compile(r"효능|항암|항산화|당뇨|혈압|면역|치료|예방|피로|해독|성인병|다이어트")
MAGIC = {".png": b"\x89PNG", ".jpg": b"\xff\xd8\xff", ".jpeg": b"\xff\xd8\xff", ".gif": b"GIF8"}
# Rejected on visual review (2026-12-04): a sheet of tiny application variants, and a board attachment that may not be the brand.
LOGO_EXCLUDE = {"yeongwol", "uiryeong"}
rejected = []


def norm(s):
    return re.sub(r"[\s\"'“”‘’·ㆍ・,.!?()\[\]\-~_]+", "", s or "").lower()


def numbers(s):
    return set(re.findall(r"\d+", re.sub(r"(\d),(?=\d{3})", r"\1", s or "")))


class City:
    def __init__(self, base, slug, host):
        self.base, self.slug, self.host = base, slug, host
        self.cache = {}

    def page(self, name):
        if name not in self.cache:
            text = ""
            if name:
                p = self.base / "pages" / Path(name).name
                for f in (p, p.with_suffix(".txt"), p.with_suffix(".html")):
                    if f.is_file():
                        text += f.read_text(encoding="utf-8", errors="ignore")
            self.cache[name] = (text, norm(text))
        return self.cache[name]

    def official(self, url):
        host = urlparse(url or "").hostname or ""
        return host.endswith((".go.kr", ".kr")) and bool(host) or (bool(self.host) and host.endswith(self.host))

    def drop(self, field, why):
        rejected.append(f"{self.slug} {field}: {why}")

    def has(self, obj, value):
        return len(norm(value)) >= 1 and norm(value) in self.page(obj.get("pageFile"))[1]

    def prose(self, obj, field, key):
        """Keep a paraphrase only when it adds no number or health claim; otherwise blank it."""
        value = (obj.get(key) or "").strip()
        if value and (HEALTH.search(value) or numbers(value) - numbers(self.page(obj.get("pageFile"))[0])):
            self.drop(f"{field}.{key}", "unsupported number or health claim")
            return None
        return value or None

    def named(self, obj, field, name_key, desc_key):
        if not obj or not obj.get(name_key):
            return None
        if not self.official(obj.get("sourceUrl")):
            return self.drop(field, "source is not official")
        if not self.has(obj, obj[name_key]):
            return self.drop(field, f"'{obj[name_key]}' not in saved page")
        return {name_key: obj[name_key].strip(), desc_key: self.prose(obj, field, desc_key), "sourceUrl": obj["sourceUrl"]}


def logo_of(c, logo):
    if not logo or not logo.get("file"):
        return None
    src = c.base / "logos" / Path(logo["file"]).name
    ext = src.suffix.lower()
    if not src.is_file() or src.stat().st_size > 1_500_000:
        return c.drop("logo", "missing or too large")
    head = src.read_bytes()[:600]
    # SVG can carry script and is served from the site origin, so only raster files are accepted.
    if ext not in MAGIC or not head.startswith(MAGIC[ext]):
        return c.drop("logo", f"not a raster image ({ext})")
    name = f"{c.slug}{ext}"
    shutil.copyfile(src, LOGOS / name)
    return {"file": name, "kind": "brand" if logo.get("kind") == "brand" else "symbol", "sourceUrl": logo.get("sourceUrl")}


def verify(base, meta, r):
    site = r.get("officialSite") or (meta["webs"] or [""])[0]
    host = (urlparse(site).hostname or "").removeprefix("www.")
    c = City(base, meta["slug"], host)
    out = {"slug": meta["slug"], "ko": meta["ko"], "province": meta["province"], "nameEn": meta["en"], "officialSite": site if c.official(site) else None}
    out["cityBrand"] = c.named(r.get("cityBrand"), "cityBrand", "text", "meaningKo")
    out["mascot"] = c.named(r.get("mascot"), "mascot", "nameKo", "descKo")
    out["agriBrand"] = [x for x in (c.named(a, "agriBrand", "nameKo", "descKo") for a in r.get("agriBrand") or []) if x]
    ci = r.get("ci") or {}
    meaning = c.prose(ci, "ci", "meaningKo") if ci and c.page(ci.get("pageFile"))[0] and c.official(ci.get("sourceUrl")) else None
    out["ci"] = {"meaningKo": meaning, "sourceUrl": ci["sourceUrl"]} if meaning else None
    sp = r.get("specialties") or {}
    items = [x.strip() for x in sp.get("items") or [] if c.has(sp, x) and len(x) <= 20 and not HEALTH.search(x)] if c.official(sp.get("sourceUrl")) else []
    out["specialties"] = {"items": list(dict.fromkeys(items))[:15], "sourceUrl": sp["sourceUrl"]} if items else None
    sy = r.get("symbols") or {}
    got = {k: sy[k].strip() for k in ("flower", "tree", "bird") if sy.get(k) and c.has(sy, sy[k]) and len(sy[k]) <= 20} if c.official(sy.get("sourceUrl")) else {}
    out["symbols"] = {**got, "sourceUrl": sy["sourceUrl"]} if got else None
    out["logo"] = None if c.slug in LOGO_EXCLUDE else logo_of(c, r.get("logo"))
    return out


def main():
    work, listing = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    meta = {m["slug"]: m for m in listing}
    LOGOS.mkdir(parents=True, exist_ok=True)
    out = {}
    for f in sorted(work.glob("*/results/*.json")):
        m = meta.get(f.stem)
        if not m:
            continue
        try:
            raw = json.loads(f.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            rejected.append(f"{f.stem}: bad json {e}")
            continue
        out[m["slug"]] = verify(f.parent.parent, m, raw)
    dest = ROOT / "content/region/cities.json"
    if dest.exists():  # keep English translations of unchanged entries
        for old in json.loads(dest.read_text(encoding="utf-8")):
            new = out.get(old["slug"])
            if new and old.get("en") and all(new.get(k) == old.get(k) for k in new if k != "en"):
                new["en"] = old["en"]
    dest.write_text(json.dumps(sorted(out.values(), key=lambda x: (x["province"], x["ko"])), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    count = {k: sum(bool(v[k]) for v in out.values()) for k in ("cityBrand", "ci", "mascot", "agriBrand", "specialties", "symbols", "logo")}
    print(f"cities {len(out)}/{len(meta)}", count, f"rejected {len(rejected)}")
    print("\n".join(rejected))
    print("missing:", [s for s in meta if s not in out])


if __name__ == "__main__":
    main()
