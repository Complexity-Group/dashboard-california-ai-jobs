"""Builds the four tables in data/ that the dashboard reads.

    python3 scripts/build_data.py                    download the latest claims file and use the employment files in source/
    python3 scripts/build_data.py --claims FILE      use a claims file that is already on disk
    python3 scripts/build_data.py --employment       also download the latest Census employment files (large, slow)

Needs pandas, numpy, and openpyxl.
"""
import argparse, csv, gzip, os, tempfile, urllib.request
import numpy as np
import pandas as pd
from regions import COUNTY_TO_REGION

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CLAIMS_URL = "https://capolicylab.org/data/cait-monthly-claims.xlsx"
QWI_URL = "https://lehd.ces.census.gov/data/qwi/latest_release/ca/"
MEASURES = {"Eloundou": "Potential exposure", "Anthropic": "Observed AI use"}
PANDEMIC = pd.period_range("2020-03", "2022-01", freq="M")  # left out of every comparison
EXPOSED = ["51", "52", "54"]  # information; finance and insurance; professional and technical services
YOUNG, OLDER = "A03", "A06"  # ages 22 to 24 and 45 to 54
MIN_JOBS = 500  # regions with fewer young workers in high-exposure industries are not reported


def out(name):
    return os.path.join(ROOT, name)


def get(url, path):
    request = urllib.request.Request(url, headers={"User-Agent": "dashboard-data-build/1.0"})
    with urllib.request.urlopen(request, timeout=600) as r, open(path, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)


def short(region):
    return region.replace(" Region", "").replace(" (Sacramento)", "").replace(" Basin", "")


def claims(path):
    group = lambda x: x.q_grp.map({"Bottom 25%": "low", "Top 25%": "high"}).fillna("mid")
    month = lambda x: pd.to_datetime(x.month).dt.to_period("M")
    state = pd.read_excel(path, sheet_name="monthly_claims")
    area = pd.read_excel(path, sheet_name="monthly_claims_region")
    area = area[area.region != "Missing"]
    state["area"], area["area"] = "California", area.region.map(short)
    both = pd.concat([state, area])
    both["m"], both["g"] = month(both), group(both)
    latest = both.m.max()
    first = latest - 2
    period = first.strftime("%B") + ("" if first.year == latest.year else f" {first.year}") + latest.strftime(" to %B %Y")
    now, series = [], []
    for key, measure in MEASURES.items():
        part = both[both.measure == key]
        for region in ["California"] + sorted(area.area.unique()):
            p = part[part.area == region].pivot_table(index="m", columns="g", values="claims", aggfunc="sum")
            assert p.index[-1] == latest and p["2022-02":].notna().all().all(), "unexpected layout in the claims file"
            p.loc[p.index.isin(PANDEMIC)] = np.nan
            total = p.rolling(3).sum()
            ratio = np.log(total.high / total.low)
            change = ratio - ratio.shift(12)
            spread = 1.645 * np.sqrt((change.iloc[:-1].dropna() ** 2).mean())  # 90% range of past changes
            v = change.iloc[-1]
            year = lambda c: round(100 * (c.iloc[-1] / c[latest - 12] - 1), 1)
            pct = lambda x: round(100 * (np.exp(x) - 1), 1)
            now.append(dict(
                measure=measure, region=region, period=period,
                high_claims=int(total.high.iloc[-1]), low_claims=int(total.low.iloc[-1]),
                high_change=year(total.high), low_change=year(total.low),
                gap_change=pct(v), usual_low=pct(-spread), usual_high=pct(spread),
                status="Rising unusually fast" if v > spread else "Falling unusually fast" if v < -spread else "Within usual range"))
            for m in total.index[total.index >= "2019-01"]:
                base = pd.Period(year=2019, month=m.month, freq="M")
                index = lambda c: None if pd.isna(c[m]) else round(100 * c[m] / c[base], 1)
                series.append(dict(measure=measure, region=region, month=str(m), high_index=index(total.high), low_index=index(total.low)))
    return now, series


def download_employment():
    keep = {"county": ["geography", "industry", "agegrp", "year", "quarter", "Emp"],
            "state": ["industry", "sex", "agegrp", "year", "quarter", "Emp"]}
    new = {}
    with tempfile.TemporaryDirectory() as tmp:
        get(QWI_URL + "version_qwi.txt", tmp + "/version")
        for level, code in (("county", "gc"), ("state", "gs")):
            get(QWI_URL + f"qwi_ca_sa_f_{code}_ns_op_u.csv.gz", tmp + "/q.gz")
            with gzip.open(tmp + "/q.gz", "rt") as f:
                new[level] = [[r[c] for c in keep[level]] for r in csv.DictReader(f)
                              if r["sex"] == "0" and r["agegrp"] in (YOUNG, OLDER) and r["year"] >= "2018" and r["industry"] in ["00"] + EXPOSED]
            assert len(new[level]) > 100, "unexpected layout in the employment files"
        with open(tmp + "/version") as f:
            version = f.readline().strip()
    heads = {"county": ["geo", "ind", "age", "year", "q", "Emp"], "state": keep["state"]}
    for level, name in (("county", "qwi_counties.csv"), ("state", "qwi_state.csv")):
        with open(out("source/" + name), "w", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerows([heads[level]] + new[level])
    with open(out("source/qwi_version.txt"), "w") as f:
        f.write(version + "\n")


def employment():
    c = pd.read_csv(out("source/qwi_counties.csv"), dtype={"geo": str, "ind": str})
    c["region"] = c.geo.map(COUNTY_TO_REGION)
    s = pd.read_csv(out("source/qwi_state.csv"), dtype={"industry": str}).rename(columns={"industry": "ind", "agegrp": "age", "quarter": "q"})
    s["region"], s["geo"] = "California", "06"
    d = pd.concat([c.dropna(subset=["region"]), s[s.sex == 0]])
    d["t"] = pd.PeriodIndex(d.year.astype(str) + "Q" + d.q.astype(str), freq="Q")
    d = d[(d.t >= "2018Q2") & d.age.isin([YOUNG, OLDER]) & d.ind.isin(["00"] + EXPOSED)]
    d["kind"] = np.where(d.ind == "00", "all", "exposed")
    # Only county and industry cells with a figure in every quarter, so that gaps do not look like changes
    d = d.dropna(subset=["Emp"])
    d = d[d.groupby(["geo", "ind", "age"]).t.transform("nunique") == d.t.nunique()]
    table = d.groupby(["region", "age", "kind", "t"]).Emp.sum().unstack([1, 2]).sort_index()
    y19, y22 = pd.Period("2019Q4"), pd.Period("2022Q4")
    now, series = [], []
    for region in ["California"] + sorted(set(d.region) - {"California"}):
        e = table.loc[region].rolling(4).mean().dropna(how="all")
        jobs = e.iloc[-1][(YOUNG, "exposed")]
        small = jobs < MIN_JOBS
        since = lambda age, kind, base: round(100 * (e[(age, kind)].iloc[-1] / e[(age, kind)][base] - 1), 1)
        now.append(dict(
            region=region, period=str(e.index[-1]), workers=int(round(jobs, -1)), too_small="yes" if small else "no",
            young_exposed_since_2019=None if small else since(YOUNG, "exposed", y19), young_all_since_2019=since(YOUNG, "all", y19),
            older_exposed_since_2019=None if small else since(OLDER, "exposed", y19),
            young_exposed_since_2022=None if small else since(YOUNG, "exposed", y22), young_all_since_2022=since(YOUNG, "all", y22)))
        for t in e.index[e.index >= y19]:
            index = lambda age, kind: round(100 * e[(age, kind)][t] / e[(age, kind)][y19], 1)
            series.append(dict(region=region, quarter=str(t), young_exposed=None if small else index(YOUNG, "exposed"),
                               young_all=index(YOUNG, "all"), older_exposed=None if small else index(OLDER, "exposed")))
    return now, series


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--claims")
    a.add_argument("--employment", action="store_true")
    a = a.parse_args()
    if a.employment:
        download_employment()
    with tempfile.TemporaryDirectory() as tmp:
        path = a.claims or tmp + "/claims.xlsx"
        if not a.claims:
            get(CLAIMS_URL, path)
        tables = dict(zip(("claims_now", "claims_series"), claims(path)))
    tables.update(zip(("young_now", "young_series"), employment()))
    for name, rows in tables.items():
        pd.DataFrame(rows).to_csv(out(f"data/{name}.csv"), index=False, lineterminator="\n")
    print("Claims through", tables["claims_series"][-1]["month"], "| employment through", tables["young_series"][-1]["quarter"])
