#!/usr/bin/env python3
"""Record the narrated demo from the live site: Polly voice, Playwright on system Chrome, ffmpeg.

usage: scripts/record_demo.py [--date YYYY-MM-DD]
Writes media/car-free-check-demo.mp4. The narration's numbers come from the live API
at recording time, so they match what the screen shows.
"""
import argparse
import datetime as dt
import json
import pathlib
import subprocess
import time
import urllib.request

from playwright.sync_api import sync_playwright

URL = "https://preview-dcan--car-free-check.amplify.app"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "media"
VOICE = "Matthew"
FROM, TO = "220 E State St, Trenton", "Capital Health Hopewell"


def post(path, body):
    r = urllib.request.Request(URL + path, json.dumps(body).encode(), {"content-type": "application/json"})
    return json.load(urllib.request.urlopen(r, timeout=60))


def trip(a, b, date, time_):
    j = post("/api/check", {"from": a["pos"], "to": b["pos"], "date": date, "time": time_, "walk": 10})
    o = j["transit"][0]
    return {"door": o["doorToDoor"], "wait": o["wait"], "ride": o["rideMinutes"], "car": j["car"]["minutes"]}


def say(i, text):
    mp3 = OUT / "voice" / f"{i:02d}.mp3"
    subprocess.run(["aws", "polly", "synthesize-speech", "--engine", "neural", "--voice-id", VOICE,
                    "--output-format", "mp3", "--text", text, str(mp3)], check=True, capture_output=True)
    d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(mp3)],
                             check=True, capture_output=True, text=True).stdout)
    return mp3, d


ap = argparse.ArgumentParser()
ap.add_argument("--date", default=(dt.date.today() + dt.timedelta(days=1)).isoformat())
date = ap.parse_args().date
(OUT / "voice").mkdir(parents=True, exist_ok=True)
(OUT / "raw").mkdir(exist_ok=True)

a = post("/api/geocode", {"q": FROM})["places"][0]
b = post("/api/geocode", {"q": TO})["places"][0]
am, pm = trip(a, b, date, "07:30"), trip(a, b, date, "22:00")
ratio = round(am["door"] / am["car"], 1)
print("numbers", date, am, pm, ratio, flush=True)

lines = [
    ("This is Car-Free Check, my entry for the AWS Amplify your Ideas Competition, in the Social Good category. "
    "It's for people in Mercer County, New Jersey, who don't have a car."),
    ("A trip planner tells you how to get somewhere. Without a car, you need to know whether the trip works "
    "at the hour of your shift or your appointment, and how much longer it takes than driving."),
    "I start in downtown Trenton and go to the hospital in Hopewell. I can type a street address, or just the name of a place.",
    (f"Leaving at seven thirty in the morning, the first bus is {am['wait']} minutes away. Door to door, the trip takes "
    f"{am['door']} minutes. By car it's {am['car']} minutes, so without a car this trip takes {ratio} times as long."),
    "Each option is split into waiting, walking and riding, step by step, with the bus route and the stop to get off.",
    f"At ten at night, the same trip takes {pm['door']} minutes, and {pm['wait']} of them are spent waiting for the bus.",
    "With no destination, it shows every stop within a ten minute walk, the departures by hour, and when service starts and stops.",
    ("Car-Free Check runs on AWS Amplify with Amazon Location Service. It was built with the AWS Amplify skill "
    "in the AWS Agent Toolkit, and the code is on GitHub. Thanks for watching."),
]
captions = [
    "Car-Free Check: can you get there without a car?",
    "Does the trip work at the hour you need it?",
    "Search by address or by place name",
    f"7:30 AM: {am['door']} min door to door, {am['car']} min by car ({ratio}x)",
    "Wait, walk and ride, step by step",
    f"10 PM: {pm['door']} min, {pm['wait']} of them waiting",
    "Everything within a 10-minute walk, by hour",
    "AWS Amplify + Amazon Location Service",
]
voice = [say(i, t) for i, t in enumerate(lines)]
print("voice seconds", [round(d, 1) for _, d in voice], "total", round(sum(d for _, d in voice), 1), flush=True)

CAP = """(()=>{const d=document.createElement('div');d.id='cap';d.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:22px;max-width:900px;background:#000c;color:#fff;font:600 22px/1.35 system-ui;padding:10px 20px;border-radius:10px;z-index:9999;text-align:center;pointer-events:none';document.body.append(d)})()"""
starts = []


with sync_playwright() as w:
    br = w.chromium.launch(channel="chrome", headless=True,
                           args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    ctx = br.new_context(viewport={"width": 1280, "height": 720}, record_video_dir=str(OUT / "raw"),
                         record_video_size={"width": 1280, "height": 720}, timezone_id="America/New_York")
    t0 = time.monotonic()
    p = ctx.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(URL)
    p.get_by_role("button", name="Check", exact=True).wait_for()
    p.wait_for_timeout(4000)
    p.evaluate(CAP)

    def scene(i, act=None):
        """Start segment i: caption, actions, then hold until its narration ends."""
        starts.append(time.monotonic() - t0)
        p.evaluate("t=>{document.getElementById('cap').textContent=t}", captions[i])
        s = time.monotonic()
        if act:
            act()
        left = voice[i][1] + 0.6 - (time.monotonic() - s)
        if left > 0:
            p.wait_for_timeout(int(left * 1000))

    def find(label, text, pick):
        box = p.get_by_label(label, exact=True)
        box.click(); box.fill(""); box.type(text, delay=45)
        box.locator("xpath=../..").get_by_role("button", name="Find").click()
        p.wait_for_timeout(1500)
        m = p.get_by_role("listbox", name=f"Matches for {label}")
        if m.count():
            m.get_by_role("button").filter(has_text=pick).first.click()
            p.wait_for_timeout(800)

    def search():
        find("From", FROM, "220 E State")
        find("To (optional)", TO, "Med Ctr Hopewell")

    def check(t, shown):
        p.get_by_label("Date").fill(date)
        p.get_by_label("Leave at").fill(t)
        p.get_by_role("button", name="Check", exact=True).click()
        p.wait_for_selector(f"text=/after {shown}/", timeout=30000)
        p.wait_for_timeout(1500)

    def morning():
        check("07:30", "7:30 AM")
        p.locator("text=/arrive/").first.scroll_into_view_if_needed()

    def options():
        tabs = p.get_by_role("tab")
        for k in range(min(3, tabs.count())):
            tabs.nth(k).click(); p.wait_for_timeout(1500)
        tabs.first.click()
        p.mouse.wheel(0, 350); p.wait_for_timeout(2000); p.mouse.wheel(0, -350)

    def night():
        p.evaluate("scrollTo(0,0)"); check("22:00", "10:00 PM")

    def nearby():
        p.evaluate("scrollTo(0,0)")
        to = p.get_by_label("To (optional)", exact=True)
        to.click(); to.fill("")
        p.get_by_role("button", name="Check", exact=True).click()
        p.wait_for_selector("text=/Within a .*walk/", timeout=30000)
        p.wait_for_timeout(1500)
        p.mouse.wheel(0, 300)

    scene(0)
    scene(1)
    scene(2, search)
    scene(3, morning)
    scene(4, options)
    scene(5, night)
    scene(6, nearby)
    scene(7, lambda: p.evaluate("scrollTo(0,0)"))
    p.wait_for_timeout(800)
    raw = pathlib.Path(p.video.path())
    p.close(); ctx.close(); br.close()

print("page errors", errors, flush=True)
print("segment starts", [round(s, 1) for s in starts], flush=True)

# Voice segments placed at their scene start; the video is cut to begin at the first one.
cut = max(0.0, starts[0] - 0.3)
inputs, filt = [], []
for i, ((mp3, _), s) in enumerate(zip(voice, starts)):
    inputs += ["-i", str(mp3)]
    ms = int((s - cut) * 1000)
    filt.append(f"[{i + 1}:a]adelay={ms}|{ms}[a{i}]")
filt.append("".join(f"[a{i}]" for i in range(len(voice))) + f"amix=inputs={len(voice)}:normalize=0,apad=pad_dur=2[aout]")
filt.append("[0:v]tpad=stop_mode=clone:stop_duration=2.5[vout]")  # the last words need room after them
mp4 = OUT / "car-free-check-demo.mp4"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{cut:.2f}", "-i", str(raw), *inputs,
                "-filter_complex", ";".join(filt), "-map", "[vout]", "-map", "[aout]",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "160k",
                "-shortest", str(mp4)], check=True)
dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(mp4)],
                     check=True, capture_output=True, text=True).stdout.strip()
(OUT / "narration.txt").write_text("\n\n".join(lines) + "\n")
print("wrote", mp4, "seconds", dur, flush=True)
