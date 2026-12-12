#!/usr/bin/env bash
# Download the inputs for build_transit.py into data/raw (not committed).
set -euo pipefail
cd "$(dirname "$0")/../data/raw"
for n in bus rail; do
  curl -sSfL --max-time 300 -A "Mozilla/5.0" "https://www.njtransit.com/${n}_data.zip" -o "$n.zip"
  rm -rf "$n" && mkdir "$n" && unzip -q -o "$n.zip" -d "$n" && rm "$n.zip"
done
curl -sSfL --max-time 300 "https://www2.census.gov/geo/tiger/TIGER2023/TRACT/tl_2023_34_tract.zip" -o tract.zip
rm -rf geo && mkdir geo && unzip -q -o tract.zip -d geo && rm tract.zip
date -u +%Y-%m-%dT%H:%M:%SZ > fetched_at.txt
ls -la bus rail geo
