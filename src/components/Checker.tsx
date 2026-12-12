"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import PlaceInput from "./PlaceInput";
import type { Option, Place, Result } from "./types";
import { clock, clockIso, distance, duration, gaps, hourName, modeName } from "@/lib/format";

const MapView = dynamic(() => import("./MapView"), { ssr: false, loading: () => <div className="map nomap">Loading map…</div> });

type Props = { feed: { first: string; last: string }; initial: { date: string; time: string } };

export default function Checker({ feed, initial }: Props) {
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  const [date, setDate] = useState(initial.date < feed.first || initial.date > feed.last ? feed.first : initial.date);
  const [time, setTime] = useState(initial.time);
  const [walk, setWalk] = useState(10);
  const [result, setResult] = useState<Result | null>(null);
  const [option, setOption] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function check(e?: React.FormEvent) {
    e?.preventDefault();
    if (!from) return setError("Find a starting address first.");
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ from: from.pos, to: to?.pos ?? null, date, time, walk }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setResult(j);
      setOption(0);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "The check failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="layout">
      <section className="panel">
        <form onSubmit={check} className="card form" aria-label="Trip check">
          <PlaceInput label="From" value={from} onChange={setFrom} placeholder="Street address or place, e.g. 220 E State St, Trenton" allowHere />
          <PlaceInput label="To (optional)" value={to} onChange={setTo} placeholder="Where you need to be, e.g. Capital Health Hopewell" />
          <div className="row when">
            <label>
              Date
              <input type="date" value={date} min={feed.first} max={feed.last} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label>
              Leave at
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
            </label>
            <label>
              Walk up to
              <select value={walk} onChange={(e) => setWalk(+e.target.value)}>
                {[5, 10, 15].map((w) => (
                  <option key={w} value={w}>
                    {w} min
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="primary" disabled={busy || !from}>
            {busy ? "Checking…" : "Check"}
          </button>
          {error && <p className="err" role="alert">{error}</p>}
        </form>
        <div aria-live="polite">{result && <Results r={result} to={to} option={option} setOption={setOption} />}</div>
      </section>
      <section className="mapwrap">
        <MapView from={from} to={to} result={result} option={option} />
      </section>
    </div>
  );
}

function Verdict({ r, o }: { r: Result; o: Option | undefined }) {
  const asked = clockIso(r.asked.depart);
  if (!r.transit) return null;
  if (!o)
    return (
      <div className="card verdict no">
        <h2>No scheduled bus or train trip found</h2>
        <p>
          Amazon Location found no transit trip leaving at or after {asked} on this date.
          {r.car && ` By car it is ${duration(r.car.minutes)}.`}
        </p>
      </div>
    );
  const slow = r.car ? o.doorToDoor / Math.max(r.car.minutes, 1) : null;
  return (
    <div className={`card verdict ${o.wait > 30 || (slow && slow > 3) ? "meh" : "yes"}`}>
      <h2>
        Yes: arrive {clockIso(o.arrive)}, {duration(o.doorToDoor)} after {asked}
      </h2>
      <p className="facts">
        <span>Wait {duration(Math.max(o.wait, 0))}</span>
        <span>Walk {duration(o.walkMinutes)}</span>
        <span>Ride {duration(o.rideMinutes)}</span>
        <span>{o.transfers ? `${o.transfers} transfer${o.transfers > 1 ? "s" : ""}` : "No transfers"}</span>
      </p>
      {r.car && (
        <p>
          By car: {duration(r.car.minutes)}, {distance(r.car.metres)}.{" "}
          {slow && slow >= 1.5 ? (
            <strong>Without a car this trip takes {slow.toFixed(1)}× as long.</strong>
          ) : (
            "Transit is close to the drive."
          )}
        </p>
      )}
    </div>
  );
}

function Results({ r, to, option, setOption }: { r: Result; to: Place | null; option: number; setOption: (n: number) => void }) {
  const o = r.transit?.[option];
  const n = r.nearby;
  const max = Math.max(1, ...n.hours);
  const empty = gaps(n.hours);
  return (
    <>
      {to && <Verdict r={r} o={o} />}
      {o && (
        <div className="card">
          {r.transit!.length > 1 && (
            <div className="tabs" role="tablist" aria-label="Trip options">
              {r.transit!.map((x, i) => (
                <button key={i} role="tab" aria-selected={i === option} className={i === option ? "on" : ""} onClick={() => setOption(i)}>
                  Leave {clockIso(x.depart)}
                </button>
              ))}
            </div>
          )}
          <ol className="legs">
            {o.legs.map((l, i) => (
              <li key={i} className={l.kind}>
                <span className="when">{clockIso(l.depart)}</span>
                {l.kind === "walk" ? (
                  <span>
                    Walk {duration(l.minutes)} ({distance(l.metres)}){l.to ? ` to ${l.to}` : " to your destination"}
                  </span>
                ) : (
                  <span>
                    <b className="badge">{l.route}</b> {modeName(l.mode)} toward {l.headsign} from {l.from}, get off at {l.to} ({clockIso(l.arrive)})
                  </span>
                )}
              </li>
            ))}
            <li className="end">
              <span className="when">{clockIso(o.arrive)}</span>
              <span>Arrive</span>
            </li>
          </ol>
        </div>
      )}
      <div className="card">
        <h3>Within a {r.asked.walk}-minute walk of the start</h3>
        {n.stopCount === 0 ? (
          <p>No NJ TRANSIT bus stop or station in reach. The timetable here covers Mercer County and a 3 km band around it.</p>
        ) : (
          <>
            <p>
              {n.stopCount} stop{n.stopCount > 1 ? "s" : ""}, {n.total} scheduled departure{n.total === 1 ? "" : "s"} on this date
              {n.routes.length ? `, route${n.routes.length > 1 ? "s" : ""} ${n.routes.join(", ")}` : ""}.
              {n.first && n.last && ` First ${clock(n.first.minute)}, last ${clock(n.last.minute)}.`}
            </p>
            <div className="hours" aria-label="Departures by hour">
              {n.hours.map((c, h) => (
                <i key={h} style={{ height: `${Math.max(c ? 8 : 2, (c / max) * 100)}%` }} className={c ? "" : "zero"} title={`${hourName(h)}: ${c} departure${c === 1 ? "" : "s"}`} />
              ))}
            </div>
            <div className="hourlabels" aria-hidden>
              <span>12 AM</span>
              <span>6 AM</span>
              <span>12 PM</span>
              <span>6 PM</span>
              <span>11 PM</span>
            </div>
            {empty.length > 0 && (
              <p className="gaps">
                No departures:{" "}
                {empty.map(([a, b]) => `${clock(a * 60)} to ${clock(b * 60 + 59)}`).join("; ")}.
              </p>
            )}
            <h4>Next departures</h4>
            {n.next.length ? (
              <ul className="deps">
                {n.next.map((d, i) => (
                  <li key={i}>
                    <span className="when">{clock(d.minute)}</span>
                    <b className={`badge ${d.mode}`}>{d.route}</b>
                    <span>
                      {d.headsign}
                      <small>
                        {" "}
                        from {d.stop}, {distance(d.metres)} away
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nothing more leaves from these stops on this date after {clockIso(r.asked.depart)}.</p>
            )}
          </>
        )}
      </div>
    </>
  );
}
