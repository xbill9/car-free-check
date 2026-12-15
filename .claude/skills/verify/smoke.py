#!/usr/bin/env python3
"""Drive the app's two API routes against a base URL and print what came back.

usage: smoke.py [BASE]   (default http://localhost:3000)

Searches a street address and a place name, then checks one trip between them
30 minutes from now in New York time. Exits 1 if any call fails.
"""
import datetime
import json
import sys
import urllib.request
import zoneinfo

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")


def post(path, body):
    req = urllib.request.Request(BASE + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


failed = False
found = {}
for q in ["220 E State St, Trenton", "Capital Health Hopewell"]:
    status, body = post("/api/geocode", {"q": q})
    places = body.get("places", [])
    print(f"geocode {q!r}: HTTP {status}, {len(places)} place(s); top: {places[0]['label'] if places else body.get('error')}")
    if status != 200 or not places:
        failed = True
    else:
        found[q] = places[0]["pos"]

if len(found) == 2:
    now = datetime.datetime.now(zoneinfo.ZoneInfo("America/New_York")) + datetime.timedelta(minutes=30)
    a, b = found.values()
    status, body = post("/api/check", {"from": a, "to": b, "date": now.strftime("%Y-%m-%d"), "time": now.strftime("%H:%M"), "walk": 10})
    print(f"check {now:%Y-%m-%d %H:%M}: HTTP {status}")
    if status != 200:
        print("  error:", body.get("error"))
        failed = True
    else:
        opts = body.get("transit") or []
        car = body.get("car") or {}
        near = body.get("nearby") or {}
        print(f"  nearby: {near.get('stopCount')} stops, {near.get('total')} departures that day")
        print(f"  transit options: {len(opts)}; first door to door: {opts[0]['doorToDoor'] if opts else None} min (wait {opts[0]['wait'] if opts else None})")
        print(f"  car: {car.get('minutes')} min")
        if not opts or not car:
            failed = True

sys.exit(1 if failed else 0)
