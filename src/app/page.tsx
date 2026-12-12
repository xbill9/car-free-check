import { Suspense } from "react";
import { connection } from "next/server";
import Checker from "@/components/Checker";
import { nowLocal } from "@/lib/time";
import { feedRange } from "@/lib/transit";

const pretty = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Renders per request, so the form opens at the visitor's own date and time in New York. */
async function Now({ feed }: { feed: { first: string; last: string } }) {
  await connection();
  return <Checker feed={feed} initial={nowLocal()} />;
}

export default function Home() {
  const feed = feedRange();
  return (
    <>
      <header className="top">
        <h1>
          Car-Free Check <span>Mercer County, NJ</span>
        </h1>
        <p>
          Can you get there without a car, at the hour you actually need to go? Check a trip by bus or train, compare it with driving, and see
          when service within a walk of your door starts and stops.
        </p>
      </header>
      <main>
        <Suspense fallback={<p className="card">Loading the trip check…</p>}>
          <Now feed={{ first: feed.first, last: feed.last }} />
        </Suspense>
      </main>
      <footer className="foot">
        <p>
          Scheduled NJ TRANSIT bus and rail service from {pretty(feed.first)} to {pretty(feed.last)}. Schedules can change and buses run late;
          check NJ TRANSIT before you travel. Trips and walking areas come from Amazon Location Service. Nearby departures cover Mercer County
          and a 3 km band around it; local shuttles and on-demand services are not included. This site is independent of NJ TRANSIT.
        </p>
        <p>
          Built with AWS Amplify for the AWS Amplify your Ideas competition.{" "}
          <a href="https://github.com/xbill9/car-free-check">Source code</a> (Apache-2.0).
        </p>
      </footer>
    </>
  );
}
