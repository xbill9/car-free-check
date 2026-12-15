# Car-Free Check

Can you get there without a car, at the hour you actually need to go?

Car-Free Check is for people in Mercer County, New Jersey who don't drive. Type where you start and, optionally, where you need to be. It answers three things:

- **The trip:** the next scheduled bus or train trips leaving at or after your time, with the wait, the walking, the ride and the transfers, and the same trip by car for comparison.
- **What runs near you:** every NJ TRANSIT stop within a 5, 10 or 15 minute walk, the departures from them by hour, and the hours with none.
- **When it stops:** the first and last departure of the day within that walk.

Built for the AWS Amplify your Ideas competition, category **Daily Life Enhancement**.

## How it works

| Part | What it does |
|---|---|
| `src/app/page.tsx` | The page; the form opens at the current date and time in New York |
| `src/app/api/geocode/route.ts` | Address and place-name search (Amazon Location Places `Geocode` and `SearchText`) |
| `src/app/api/check/route.ts` | One check: walk area, departures in reach, transit and car trips |
| `src/lib/location.ts` | Amazon Location Places and Routes over REST: `Geocode`, `SearchText`, `CalculateIsolines`, `CalculateRoutes` |
| `src/lib/transit.ts` | Departures in reach on a date, from the timetable below |
| `src/lib/guard.ts` | Input checks and a per-address request budget |
| `src/components/` | Form, results and the MapLibre map on Amazon Location Maps |
| `scripts/fetch_data.sh` | Downloads NJ TRANSIT's bus and rail GTFS and the Census tract file |
| `scripts/build_transit.py` | Builds `src/data/transit.json`: every scheduled departure in and around Mercer County, for every date in the feed |
| `amplify.jsonc` | AWS Amplify Gen 3 app: Next.js build and deploy |

Trips come live from Amazon Location's transit routing. Nearby departures come from NJ TRANSIT's published timetable, compiled at build time and shipped with the server code, so they cost nothing per request.

## Run it

Requirements: Node.js 22 or later, Python 3 with `pyshp`, `shapely` and `numpy`, and AWS CLI v2 (2.43 or later for `aws amplifygen3`).

```bash
scripts/fetch_data.sh                  # NJ TRANSIT GTFS and Census tracts into data/raw
python3 scripts/build_transit.py       # src/data/transit.json
npm ci
npm run dev
```

`.env.local` (not committed) holds two Amazon Location API keys:

```
LOCATION_API_KEY=...        # server only: geo-places:Geocode, geo-places:Autocomplete, geo-places:SearchText, geo-routes:CalculateRoutes, geo-routes:CalculateIsolines
LOCATION_REGION=us-east-1
NEXT_PUBLIC_MAP_KEY=...     # browser: geo-maps only, limited to the site's own domains
NEXT_PUBLIC_MAP_REGION=us-east-1
```

## Deploy

```bash
printf %s "$LOCATION_API_KEY" | aws amplifygen3 var set LOCATION_API_KEY --secret -e preview
aws amplifygen3 var set NEXT_PUBLIC_MAP_KEY "$NEXT_PUBLIC_MAP_KEY" -e preview
aws amplifygen3 deploy
```

## Built with the AWS Agent Toolkit

The app was built with Claude Code and the `aws-amplify` skill (v3) from the [Agent Toolkit for AWS](https://github.com/aws/agent-toolkit-for-aws), installed with:

```bash
aws agent-toolkit add-skill --skill-name aws-amplify --agent claude-code
```

## Scope

Scheduled NJ TRANSIT bus and rail service only, as published in NJ TRANSIT's GTFS feed; schedules change and buses run late. Local shuttles and on-demand services are not included. Nearby departures cover Mercer County and a 3 km band around it. This project is independent of NJ TRANSIT.

## License

Apache-2.0
