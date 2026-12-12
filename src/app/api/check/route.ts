// One trip check: what runs within a walk of the start, and the trip by transit and by car.
import { carTrip, LocationError, transitTrips, walkArea } from "@/lib/location";
import { allow, bad, isPos, tooMany } from "@/lib/guard";
import { feedRange, hasDate, nearby } from "@/lib/transit";
import { isDate, isTime, localIso, minutesBetween } from "@/lib/time";

const WALK_CHOICES = [5, 10, 15];

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (!b || !isPos(b.from)) return bad("Choose a starting address in or near New Jersey.");
  if (b.to != null && !isPos(b.to)) return bad("Choose a destination in or near New Jersey.");
  if (!isDate(b.date) || !isTime(b.time)) return bad("Give a date and a time.");
  const walk = WALK_CHOICES.includes(b.walk) ? (b.walk as number) : 10;
  const range = feedRange();
  if (!hasDate(b.date)) return bad(`The timetable covers ${range.first} to ${range.last}. Pick a date in that range.`);
  if (!allow(req, 30)) return tooMany();

  let depart = localIso(b.date, b.time);
  const late = Date.now() - Date.parse(depart);
  if (b.to && late > 15 * 60000) return bad("That time has passed. Trips can be checked from now on; pick a later time.");
  if (b.to && late > 0) depart = new Date(Date.now() + 60000).toISOString().replace(/\.\d+Z$/, "Z"); // a form left open a few minutes means now
  try {
    const [area, transit, car] = await Promise.all([
      walkArea(b.from, walk * 60),
      b.to ? transitTrips(b.from, b.to, depart) : Promise.resolve(null),
      b.to ? carTrip(b.from, b.to, depart) : Promise.resolve(null),
    ]);
    const near = nearby(b.from, area, b.date);
    const [h, m] = b.time.split(":").map(Number);
    const after = h * 60 + m;
    const options = transit?.map((o) => ({
      ...o,
      doorToDoor: minutesBetween(depart, o.arrive), // from the time asked, so waiting counts
      wait: minutesBetween(depart, o.depart),
      walkMinutes: o.legs.filter((l) => l.kind === "walk").reduce((s, l) => s + l.minutes, 0),
      rideMinutes: o.legs.filter((l) => l.kind === "ride").reduce((s, l) => s + l.minutes, 0),
      transfers: Math.max(0, o.legs.filter((l) => l.kind === "ride").length - 1),
    }));
    return Response.json({
      asked: { depart, walk },
      area,
      nearby: {
        stops: near.stops.slice(0, 40),
        stopCount: near.stops.length,
        hours: near.hours,
        routes: near.routes,
        total: near.departures.length,
        next: near.departures.filter((d) => d.minute >= after).slice(0, 8),
        last: near.departures.at(-1) ?? null,
        first: near.departures[0] ?? null,
      },
      transit: options ?? null,
      car,
      feed: range,
    });
  } catch (e) {
    console.error("check", e);
    const status = e instanceof LocationError ? 502 : 500;
    return Response.json({ error: "The trip planner is not answering. Try again." }, { status });
  }
}
