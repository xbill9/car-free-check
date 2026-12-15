#!/usr/bin/env python3
"""Build src/data/transit.json: every scheduled NJ TRANSIT bus and rail departure from stops in and
around Mercer County, NJ, for every date in the published feed.

Inputs come from scripts/fetch_data.sh (data/raw). Every departure the app shows comes from here.

Output (compact, indexes into the lists):
  stops:  [[name, lon, lat, mode], ...]            mode 0 = bus, 1 = rail
  routes: [[short_name, long_name, mode], ...]
  heads:  [headsign, ...]
  dates:  {"YYYY-MM-DD": [service_index, ...]}      services running on that date
  deps:   per stop, a flat list [minute, route, head, service, trip, ...]
          minute counts from midnight of the service date and can pass 1440 (after-midnight trips)
"""
import collections
import csv
import json
import pathlib
import re

import numpy as np
import shapefile
import shapely
from shapely.geometry import Point, shape
from shapely.ops import unary_union

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data/raw"
OUT = ROOT / "src/data/transit.json"
BUFFER_M = 3000  # stops just over the county line still serve county residents
LAT0, LON0 = 40.27, -74.70
KX, KY = 111320 * 0.7627, 110540  # metres per degree near Mercer County


def to_m(x, y, z=None):
    return ((x - LON0) * KX, (y - LAT0) * KY)


tracts = [shape(s.shape.__geo_interface__) for s in shapefile.Reader(str(RAW / "geo/tl_2023_34_tract.shp")).iterShapeRecords()
          if s.record["COUNTYFP"] == "021"]
area = shapely.transform(unary_union(tracts), lambda c: (c - np.array([LON0, LAT0])) * np.array([KX, KY])).buffer(BUFFER_M)

stops, stop_ix = [], {}
routes, route_ix = [], {}
heads, head_ix = [], {}
services, service_ix = [], {}
dates = collections.defaultdict(list)
deps = []
feed = {}
trip_ix = {}


def headsign(raw, route):
    """'619 CC MERCER CCC-Exact Fare' -> 'CC Mercer CCC': drop the route number and fare note, and keep
    vowel-less abbreviations in capitals."""
    words = re.sub(r"-Exact\b.*$", "", raw.strip(), flags=re.IGNORECASE).split()
    if words and words[0].upper() == route.upper():
        words = words[1:]
    return " ".join(w.upper() if not any(c in "AEIOUaeiou" for c in w) else w.capitalize() for w in words)


def read_csv(path):
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def ix(table, index, key, value):
    if key not in index:
        index[key] = len(table)
        table.append(value)
    return index[key]


for mode, name in ((0, "bus"), (1, "rail")):
    d = RAW / name
    for x in read_csv(d / "calendar_dates.txt"):
        if x["exception_type"] == "1":
            day = f"{x['date'][:4]}-{x['date'][4:6]}-{x['date'][6:]}"
            dates[day].append(ix(services, service_ix, (mode, x["service_id"]), f"{name}:{x['service_id']}"))
    days = sorted(f"{x['date']}" for x in read_csv(d / "calendar_dates.txt"))
    feed[name] = [days[0], days[-1]]
    local = {}
    for x in read_csv(d / "stops.txt"):
        lon, lat = float(x["stop_lon"]), float(x["stop_lat"])
        if area.contains(Point(to_m(lon, lat))):
            local[x["stop_id"]] = ix(stops, stop_ix, (mode, x["stop_id"]), [x["stop_name"].title(), round(lon, 6), round(lat, 6), mode])
            deps.extend([] for _ in range(len(stops) - len(deps)))
    rmeta = {x["route_id"]: x for x in read_csv(d / "routes.txt")}
    trips = {x["trip_id"]: x for x in read_csv(d / "trips.txt")}
    last = {}
    rows = []
    for x in read_csv(d / "stop_times.txt"):
        seq = int(x["stop_sequence"])
        if seq > last.get(x["trip_id"], -1):
            last[x["trip_id"]] = seq
        if x["stop_id"] in local and x.get("pickup_type", "0") != "1":
            rows.append((x["trip_id"], seq, x["stop_id"], x["departure_time"]))
    for trip_id, seq, stop_id, t in rows:
        if seq == last[trip_id]:
            continue  # a trip's last stop has no departure
        tr = trips[trip_id]
        r = rmeta[tr["route_id"]]
        h, m, _ = (int(v) for v in t.split(":"))
        head = headsign(tr["trip_headsign"], r["route_short_name"])
        deps[local[stop_id]].extend([
            h * 60 + m,
            ix(routes, route_ix, (mode, tr["route_id"]), [r["route_short_name"], r["route_long_name"], mode]),
            ix(heads, head_ix, head, head),
            service_ix[(mode, tr["service_id"])],
            trip_ix.setdefault((mode, trip_id), len(trip_ix)),
        ])

# Drop stops with no departures at all, keeping indexes compact.
keep = [i for i, d in enumerate(deps) if d]
stops = [stops[i] for i in keep]
deps = [deps[i] for i in keep]
fetched = (RAW / "fetched_at.txt").read_text().strip() if (RAW / "fetched_at.txt").exists() else None
out = {"feed": feed, "fetched": fetched, "buffer_m": BUFFER_M, "stops": stops, "routes": routes, "heads": heads,
           "dates": dict(sorted(dates.items())), "deps": deps}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(out, separators=(",", ":")))
n = sum(len(d) // 5 for d in deps)
print(json.dumps({"feed": feed, "stops": len(stops), "rail_stops": sum(s[3] for s in stops), "routes": len(routes),
                      "heads": len(heads), "services": len(services), "dates": len(dates), "departures": n, "trips": len(trip_ix),
                      "bytes": OUT.stat().st_size}))
