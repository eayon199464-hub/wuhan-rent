#!/usr/bin/env python3
"""Collect public Wuhan two-room offers for review only. Does not edit the site.

python3 tools/check_fang.py ../fang-review.json
python3 tools/check_fang.py ../offline-review.json --fixtures ../ --as-of 2026-12-16

Only inspect first listing pages. A missing link is not evidence of a rental.
"""
import argparse
import html
import json
import re
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, build_opener

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://m.fang.com/zf/wuhan"
LISTS = {n: f"{BASE}_{n}/h1m0px16/" for n in ("16754", "934")}
CST = timezone(timedelta(hours=8))


class Stop(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise Stop("unexpected redirect")


def read_page(url, filename, fixtures):
    if fixtures:
        raw = (fixtures / filename).read_bytes()
    else:
        time.sleep(2)
        try:
            with build_opener(NoRedirect).open(url, timeout=15) as response:
                raw = response.read(2_000_001)
        except HTTPError as err:
            if err.code in (404, 410):
                raise FileNotFoundError(url) from err
            raise Stop(f"HTTP {err.code}") from err
        except (URLError, TimeoutError, OSError) as err:
            raise Stop("network unavailable") from err
    if len(raw) > 2_000_000:
        raise Stop("unexpected page size")
    encoding = "gb18030" if re.search(rb'charset\s*=\s*["\x27]?gb', raw[:2500], re.I) else "utf-8"
    page = raw.decode(encoding, "replace")
    if re.search(r"验证码|访问频繁|访问过于频繁|人机验证|安全验证|captcha|访问受限|请完成验证", page, re.I):
        raise Stop("verification or rate limit")
    return page


def parse_detail(s, url, today, days):
    if any(word in s for word in ("已下架", "已出租", "房源不存在", "房源已过期")):
        return None, "check_availability"
    fields = dict(re.findall(r"pageConfig\.(\w+)\s*=\s*'([^']*)'", s))
    identity = url.rsplit("_", 1)[1].split(".")[0]
    if identity not in (fields.get("houseid"), fields.get("groupid")):
        return None, "unmatched_id"
    if (fields.get("city") != "wuhan" or fields.get("district") not in ("汉阳", "沌口")
            or fields.get("leasestyle") != "整租" or fields.get("room") != "2"
            or fields.get("pricetype") != "元/月"):
        return None, "outside_scope_or_missing_fields"
    updated = re.search(r'class="time">\s*(\d{4}-\d\d-\d\d)更新', s)
    pay = re.search(r'class="price-int">\s*([^<]+)', s)
    try:
        if not updated:
            return None, "unknown_source_date"
        published = date.fromisoformat(updated[1])
        if not 0 <= (today - published).days <= days:
            return None, "outside_date_range"
        price, size = float(fields["price"]), float(fields["area"])
        hall, bath = int(fields["hall"]), int(fields["toilet"])
        if not (price > 0 and size > 0 and price < float("inf") and size < float("inf")):
            return None, "invalid_price_or_size"
        name, zone = html.unescape(fields["projname"]), html.unescape(fields["comarea"])
        if not name or re.search(r"[<>]|\d{10,}", name + zone):
            return None, "check_name"
    except (ValueError, KeyError):
        return None, "incomplete"
    floor = fields.get("floortype", "") or "楼层未填"
    if fields.get("totalfloor", "").isdigit():
        floor += "/" + fields["totalfloor"] + "层"
    return {
        "district": "经开" if fields["district"] == "沌口" else "汉阳",
        "zone": zone, "name": name, "price": int(price) if price.is_integer() else price,
        "size": size, "room": f"2室{hall}厅{bath}卫", "floor": floor,
        "face": fields.get("forward", ""), "pay": {"押一付三": 3, "押一付一": 1}.get(
            pay[1].strip() if pay else "", 0),
        "date": published.isoformat(), "url": url,
    }, ""


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("output", type=Path)
    p.add_argument("--fixtures", type=Path, help="read saved HTML only, never fetch")
    p.add_argument("--as-of", type=date.fromisoformat, help="reference date for offline tests")
    p.add_argument("--days", type=int, default=7, help="maximum age in days inclusive")
    args = p.parse_args()
    output = args.output.resolve()
    if ROOT in output.parents or output == ROOT or output.suffix != ".json":
        p.error("choose a JSON file outside the website repository")
    if args.days < 0 or (args.as_of and not args.fixtures):
        p.error("invalid days or live date override")
    now = datetime.now(CST)
    today = args.as_of or now.date()
    report = {"mode": "offline" if args.fixtures else "live", "reviewDate": today.isoformat(),
              "checkedAt": None if args.fixtures else now.isoformat(timespec="seconds"),
              "lists": [], "candidates": [], "skipped": [], "stopped": None}
    links = {}
    try:
        for code, url in LISTS.items():
            page = read_page(url, f"fresh-{code}-h1m0px16.htm", args.fixtures)
            ids = dict.fromkeys(re.findall(r'href="(?:https:)?//m\.fang\.com/zf/wuhan/(\d+_\d+)\.html"', page))
            if not ids or len(ids) > 100:
                raise Stop("unexpected listing layout")
            report["lists"].append({"url": url, "count": len(ids)})
            links.update(ids)
        for slug in links:
            url = f"{BASE}/{slug}.html"
            try:
                page = read_page(url, f"fresh-{slug}.html", args.fixtures)
                row, reason = parse_detail(page, url, today, args.days)
            except FileNotFoundError:
                row, reason = None, "fixture_missing" if args.fixtures else "not_found"
            if row:
                report["candidates"].append(row)
            else:
                report["skipped"].append({"url": url, "reason": reason})
    except (Stop, FileNotFoundError) as err:
        report["stopped"] = str(err) if isinstance(err, Stop) else "missing list"
    if not report["candidates"] and not report["stopped"]:
        report["stopped"] = "no usable candidates, review source layout"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("candidates:", len(report["candidates"]), "skipped:", len(report["skipped"]),
          "stopped:", report["stopped"])
    return 1 if report["stopped"] else 0


if __name__ == "__main__":
    sys.exit(main())
