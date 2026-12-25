#!/usr/bin/env python3
"""Rebuild src/data/market-tails.json from the Kenneth R. French Data Library.

    pnpm data:market

Source: "Fama/French 3 Factors [Daily]", US market, from the library page
https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html

The library allows summary statistics, charts and figures, and does not allow
redistribution of the data. So the download goes only to an ignored folder
(.cache/french, outside Git and outside the built site) and this script writes
nothing but bin counts and the expected counts beside them.

Standard library only. Pass --refresh to download again.
"""
import argparse
import csv
import io
import json
import math
import re
import urllib.request
import zipfile
from pathlib import Path

URL = (
    "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/"
    "F-F_Research_Data_Factors_daily_CSV.zip"
)
THRESHOLDS = [3, 5, 8]
WINDOW = 21
T_DF = 20  # a 21-day sample deviation has 20 degrees of freedom
ROOT = Path(__file__).resolve().parent.parent


def load_returns(cache: Path, refresh: bool):
    """Daily market return in percent: market minus risk-free, plus risk-free."""
    cache.mkdir(parents=True, exist_ok=True)
    zpath = cache / "F-F_Research_Data_Factors_daily_CSV.zip"
    if refresh or not zpath.exists():
        req = urllib.request.Request(URL, headers={"User-Agent": "signal-noise-counts"})
        # Keep the old archive until the new one has been read in full.
        fresh = zpath.with_suffix(".new")
        with urllib.request.urlopen(req, timeout=60) as resp:
            fresh.write_bytes(resp.read())
        try:
            read_archive(fresh)
        except Exception:
            fresh.unlink()
            raise
        fresh.replace(zpath)
    return read_archive(zpath)


def read_archive(path: Path):
    with zipfile.ZipFile(path) as z:
        name = z.namelist()[0]
        text = z.read(name).decode("latin-1")
    days = []
    for row in csv.reader(io.StringIO(text)):
        if row and re.fullmatch(r"\d{8}", row[0].strip()):
            mkt_rf, rf = float(row[1]), float(row[4])
            if not (math.isfinite(mkt_rf) and math.isfinite(rf)):
                raise ValueError(f"{path.name} has a value that is not a number on {row[0].strip()}")
            if min(mkt_rf, rf) <= -99:  # the library writes -99.99 or -999 for "missing"
                raise ValueError(f"{path.name} has no value for {row[0].strip()}")
            days.append((row[0].strip(), mkt_rf + rf))
    if len(days) <= WINDOW:
        raise ValueError(f"{path.name} holds only {len(days)} days")
    return days


def sample_std(xs):
    m = sum(xs) / len(xs)
    return math.sqrt(sum((x - m) ** 2 for x in xs) / (len(xs) - 1))


def normal_two_tail(k):
    return math.erfc(k / math.sqrt(2))


def t_two_tail(k, df=T_DF):
    """P(|T| > k) for Student t, by Simpson's rule on the density."""
    c = math.gamma((df + 1) / 2) / (math.sqrt(df * math.pi) * math.gamma(df / 2))
    pdf = lambda x: c * (1 + x * x / df) ** (-(df + 1) / 2)
    hi, n = 400.0, 400_000
    h = (hi - k) / n
    s = pdf(k) + pdf(hi)
    for i in range(1, n):
        s += pdf(k + i * h) * (4 if i % 2 else 2)
    return 2 * s * h / 3


def build(days):
    r = [x for _, x in days]
    n = len(r)
    sd = sample_std(r)
    # Both counts measure distance from zero, so the only thing that differs
    # between them is which days set the size of one deviation.
    whole = [sum(1 for x in r if abs(x) / sd > k) for k in THRESHOLDS]
    scaled = []
    for t in range(WINDOW, n):
        scaled.append(r[t] / sample_std(r[t - WINDOW : t]))
    real_scaled = [sum(1 for z in scaled if abs(z) > k) for k in THRESHOLDS]
    in_both = [
        sum(1 for x, z in zip(r[WINDOW:], scaled) if abs(x) / sd > k and abs(z) > k)
        for k in THRESHOLDS
    ]
    return {
        "source": {
            "name": "Kenneth R. French Data Library, Fama/French 3 Factors [Daily], US market return",
            "page": "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html",
            "note": "Counts only. The library does not allow redistribution of its data.",
        },
        "firstDay": days[0][0],
        "lastDay": days[-1][0],
        "days": n,
        "thresholds": THRESHOLDS,
        "whole": {
            "days": n,
            "real": whole,
            "expected": [n * normal_two_tail(k) for k in THRESHOLDS],
        },
        "rescaled": {
            "window": WINDOW,
            "days": len(scaled),
            "real": real_scaled,
            "alsoInWhole": in_both,
            "expected": [len(scaled) * t_two_tail(k) for k in THRESHOLDS],
            "expectedNormal": [len(scaled) * normal_two_tail(k) for k in THRESHOLDS],
        },
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=str(ROOT / ".cache" / "french"))
    ap.add_argument("--out", default=str(ROOT / "src" / "data" / "market-tails.json"))
    ap.add_argument("--refresh", action="store_true")
    a = ap.parse_args()
    data = build(load_returns(Path(a.cache), a.refresh))
    # Round the expected counts so the file is stable across platforms.
    for key in ("whole", "rescaled"):
        for field in ("expected", "expectedNormal"):
            if field in data[key]:
                data[key][field] = [float(f"{v:.6g}") for v in data[key][field]]
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, indent="\t")
    # Keep number lists on one line, the way the repository formatter writes them.
    text = re.sub(
        r"\[\s+([^\[\]{}\"]*?)\s+\]",
        lambda m: "[" + re.sub(r",\s+", ", ", m.group(1)) + "]",
        text,
    )
    Path(a.out).write_text(text + "\n")
    print(f"wrote {a.out}: {data['days']} days, {data['firstDay']} to {data['lastDay']}")


if __name__ == "__main__":
    main()
