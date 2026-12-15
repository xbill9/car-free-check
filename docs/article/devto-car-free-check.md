---
title: "Car-Free Check: Can You Get There Without a Car, at the Hour You Need To?"
published: false
description: "A trip check for people in Mercer County, NJ who don't drive, built with the AWS Amplify skill in the AWS Agent Toolkit and deployed on AWS Amplify with Amazon Location Service."
tags: aws, amplify, nextjs, transit
cover_image: https://raw.githubusercontent.com/xbill9/car-free-check/main/docs/article/cover-devto.25555839.jpg
---

This article provides a step by step guide to Car-Free Check, a web app for people in Mercer County, New Jersey who don't drive. It answers one question at the hour it matters: can you get there by bus or train, how long does it take, and how does that compare with a car. It was built with Claude Code and the AWS Amplify skill from the AWS Agent Toolkit, and it runs on AWS Amplify with Amazon Location Service.

https://github.com/xbill9/car-free-check

Car-Free Check is an entry in the AWS Builder Center [Amplify Your Ideas](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas) competition, in the Social Good category.

Live app: https://preview-dcan--car-free-check.amplify.app

Demo video: [https://youtu.be/yqyKQ_Wpac8](https://youtu.be/yqyKQ_Wpac8)

---

#### Why Does This Matter?

Trip planners answer "how do I get there". People without a car need a different answer: whether the trip works at the hour of the shift, the appointment or the class, and what it costs them in time compared with someone who drives. A bus that runs every 20 minutes at noon may not run at all at 10 PM.

Car-Free Check puts three things on one page. The trip: the next scheduled bus or train options from the time you give, split into waiting, walking and riding, with the same trip by car beside it. What runs near you: every NJ TRANSIT stop within a 5, 10 or 15 minute walk, with its departures by hour. And when it stops: the first and last departure of the day within that walk.

The people it serves are households without a car, and the trips that matter most to them are the ones to health care, education and work. The test trips below go to a hospital, a university, a community college and a shopping center. What the app measures is the gap itself: how many times longer a trip takes without a car, at a given hour, and the hours when there is no trip at all.

---

#### What Does It Run On?

| Part | Service |
|---|---|
| Web app (Next.js 16) | AWS Amplify Gen 3 |
| Map | MapLibre on Amazon Location Maps |
| Address and place search | Amazon Location Places: Geocode and SearchText |
| Walk area | Amazon Location Routes: CalculateIsolines |
| Bus, train and car trips | Amazon Location Routes: CalculateRoutes |
| Nearby departures | NJ TRANSIT's published timetable, compiled at build time |

The timetable comes from NJ TRANSIT's public GTFS feeds for bus and rail. A Python script keeps every stop within 3 km of Mercer County and every scheduled departure on every date in the feed: 1,017 stops, 19 routes and 185 service dates, in one 1.3 MB JSON file that ships with the server code. Looking up nearby departures therefore needs no database and no paid API call.

---

#### Step 1 — Build With the Amplify Skill

The app was built in Claude Code with the `aws-amplify` skill (v3) from the AWS Agent Toolkit, installed with:

```bash
aws agent-toolkit add-skill --skill-name aws-amplify --agent claude-code
```

The Amplify Gen 3 app is described by one file, `amplify.jsonc`:

```json
{
  "name": "car-free-check",
  "env": { "production": {}, "preview": {} },
  "deploy": {
    "install": "npm ci",
    "build": "npx @aws-amplifygen3/adapter-nextjs",
    "output_directory": ".amplify"
  }
}
```

---

#### Step 2 — Keep the Keys on the Right Side

There are two Amazon Location API keys. The server key allows only the five actions the app calls (Geocode, Autocomplete, SearchText, CalculateRoutes, CalculateIsolines) and never reaches the browser. The browser key allows map tiles only, and only from the app's own domains. Both go into the Amplify environment:

```bash
printf %s "$LOCATION_API_KEY" | aws amplifygen3 var set LOCATION_API_KEY --secret -e preview
aws amplifygen3 var set NEXT_PUBLIC_MAP_KEY "$NEXT_PUBLIC_MAP_KEY" -e preview
```

---

#### Step 3 — Deploy

```bash
aws amplifygen3 deploy
```

```
DeploymentID 2i3irrwn6w created in Environment preview!
  Visit:    https://preview-dcan--car-free-check.amplify.app
  ✓ Built in 10s
  ✓ Deployed in 8.6s
  ✓ Deployment succeeded! (21s)
✓ https://preview-dcan--car-free-check.amplify.app answers 200 after 2s
```

---

#### Step 4 — Check Real Trips

Twelve trips from 220 E State St in downtown Trenton, on Wednesday December 16, 2026, at 7:30 AM, 1 PM and 10 PM, run against the live app with a 10-minute walk limit. Times are door to door, counted from the time asked, so waiting for the bus counts.

| Destination | 7:30 AM | 1 PM | 10 PM | By car |
|---|---|---|---|---|
| Capital Health Hopewell | 64 min | 56 min | 81 min | 15 to 16 min |
| Quaker Bridge Mall | 52 min | 59 min | 59 min | 10 to 11 min |
| Princeton University | 74 min | 77 min | 95 min | 18 to 21 min |
| Mercer County Community College | 74 min | 79 min | 486 min | 15 to 16 min |

Without a car, eleven of the twelve trips take 3.5 to 5.9 times as long as driving. The twelfth leaves at 10 PM for Mercer County Community College: the next trip departs at 5:16 AM the next day, 486 minutes door to door against 15 by car.

---

#### The Aha Moment: the Wait Is the Trip

The time on the bus is the smaller problem. Across the twelve trips, riding takes 1.5 to 3.1 times as long as driving the same route. The rest of the gap is waiting and walking. In four of the twelve trips the wait for the first departure is longer than the ride itself, and at 10 PM the wait is 57% of the Hopewell trip and 63% of the Princeton trip.

That changed what the page puts first. The headline result splits every trip into wait, walk and ride, and the hourly chart of nearby departures shows the hours with no service at all, because those hours decide whether a late shift is possible.

---

#### Tip: Search Places by Name as Well as by Address

Amazon Location's Geocode is built for street addresses. Given "Capital Health Hopewell" it returns nothing, and given "Princeton University" it returns streets called University Place. SearchText finds the named place in both cases. Car-Free Check calls both at once: an exact street address from Geocode goes first, otherwise named places from SearchText go first, and duplicates within about 10 m are dropped.

| Search | Top result |
|---|---|
| Capital Health Hopewell | Capital Health Med Ctr Hopewell, 1 Capital Way, Pennington |
| Princeton University | Princeton University, 185 Nassau St, Princeton |
| Hamilton train station | Hamilton Station, 850 Sloan Ave, Trenton |
| Walmart Hamilton | Walmart Hamilton Supercenter, 1750 Nottingham Way, Trenton |
| 220 E State St, Trenton | 220 E State St, Trenton, NJ 08608-1814 |

An API key that allows only named actions needs `geo-places:SearchText` added before this works.

---

#### What Does It Cost to Run?

Cost Explorer for December 1 to 15, 2026, covering development, testing and the live app:

| Usage | Quantity | Cost |
|---|---|---|
| Amazon Location map tiles | 495 | $0.00 |
| Amazon Location place searches | 97 | $0.00 |
| Amazon Location routes (core) | 33 | $0.00 |
| Amazon Location routes (advanced) | 12 | $0.00 |
| AWS Amplify | no usage line | $0.00 |

At this volume the app costs nothing to run. The timetable lookups add no cost because they read a file that ships with the app. Each trip check makes up to three Amazon Location calls (walk area, transit trip, car trip), and each search makes two; those are the numbers to watch as use grows.

---

#### What I Learned and Would Do Differently

Public transit data is ready to use. NJ TRANSIT's GTFS feeds and Amazon Location's transit routing cover scheduled bus, rail and light rail, and a build-time script turns the feed into something a server can answer from in memory.

Test search with the names people type. A destination is usually a hospital, a college or a store, so place-name search belongs in the app from the start.

Next steps: live arrival times from NJ TRANSIT's real-time feed, since buses run late and the app shows the schedule; a production environment beside the preview one; and other counties, which need only a different boundary in the build script.

---

#### Summary

The goal of this project was to show people without a car whether a trip works at the hour they need it. The key to the solution was pairing Amazon Location's transit routing with NJ TRANSIT's own timetable compiled into the app. The results were:

- 🟢 Eleven of twelve test trips from downtown Trenton took 3.5 to 5.9 times as long as driving
- 🟢 Riding took 1.5 to 3.1 times as long as driving; waiting and walking made up the rest of the gap
- 🟢 Searching by name and by address together found every test place
- 🟢 Running cost for December 1 to 15, 2026 was $0.00
- ⚠️ A 10 PM trip to the community college meant waiting until 5:16 AM
- ⚠️ The app shows the schedule; buses run late, and live arrival times are not used yet

Scope: one starting point in Trenton, four destinations, three times on one weekday, from scheduled service in NJ TRANSIT's feed fetched December 12, 2026. Local shuttles and on-demand services are not included, and real-world delays are not modelled.

The strategy for showing people without a car whether a trip works at the hour they need it, with AWS Amplify and Amazon Location Service, was validated with an incremental step by step approach.

This app and article were created with the help of AI: the code and the write-up were built with Claude Code, and every figure was checked against the run logs in the repo's `docs/article/evidence/`.

---

#### References

- The code: https://github.com/xbill9/car-free-check
- The live app: https://preview-dcan--car-free-check.amplify.app
- The article on AWS Builder Center: https://builder.aws.com/content/3NVzAPSEHnvPmWtc8qGJGbU82ya/car-free-check-can-you-get-there-without-a-car-at-the-hour-you-need-to
- AWS Amplify: https://aws.amazon.com/amplify/
- Amazon Location Service: https://aws.amazon.com/location/
- How the NJ TRANSIT bus and rail GTFS feeds are downloaded: https://github.com/xbill9/car-free-check/blob/main/scripts/fetch_data.sh
