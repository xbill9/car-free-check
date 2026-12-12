// Scheduled departures near a place, from the NJ TRANSIT timetable built by scripts/build_transit.py.
import data from "@/data/transit.json";
import { previousDay } from "./time";

type Table = {
  feed: Record<string, [string, string]>;
  fetched: string | null;
  stops: [string, number, number, number][];
  routes: [string, string, number][];
  heads: string[];
  dates: Record<string, number[]>;
  deps: number[][];
};
const T = data as unknown as Table;
const REC = 5; // minute, route, head, service, trip

export type Ring = [number, number][];

/** Ray casting; polygons are lists of rings, the first the outer edge, the rest holes. */
function inPolygon(lon: number, lat: number, rings: Ring[]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** Metres between two points (equirectangular; fine over a few km). */
export function metres(a: [number, number], b: [number, number]): number {
  const k = Math.PI / 180;
  const x = (b[0] - a[0]) * k * Math.cos(((a[1] + b[1]) / 2) * k);
  const y = (b[1] - a[1]) * k;
  return Math.round(Math.hypot(x, y) * 6371000);
}

const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
/** Dates both the bus and the rail timetables cover. */
export const feedRange = () => {
  const feeds = Object.values(T.feed);
  const first = iso(feeds.map((f) => f[0]).sort().at(-1)!);
  const last = iso(feeds.map((f) => f[1]).sort()[0]);
  return { first, last, fetched: T.fetched };
};
export const hasDate = (date: string) => {
  const r = feedRange();
  return date >= r.first && date <= r.last && date in T.dates;
};

export type Departure = {
  minute: number; // minutes after midnight of the chosen date
  route: string;
  mode: "bus" | "rail";
  headsign: string;
  stop: string;
  stopPos: [number, number];
  metres: number; // straight line from the place to the stop
};

export type Nearby = {
  stops: { name: string; pos: [number, number]; mode: "bus" | "rail"; metres: number }[];
  hours: number[]; // distinct trips leaving a stop in reach, per clock hour of the chosen date
  departures: Departure[]; // each trip once, at the stop in reach closest to the place
  routes: string[];
};

/**
 * Departures on `date` from stops inside `polygons` (the walk area). A trip that passes several stops in
 * reach counts once, at the stop nearest `origin`. Trips the previous service day runs after midnight are
 * included at their clock time.
 */
export function nearby(origin: [number, number], polygons: Ring[][], date: string): Nearby {
  const today = new Set(T.dates[date] ?? []);
  const yesterday = new Set(T.dates[previousDay(date)] ?? []);
  const stops: Nearby["stops"] = [];
  const best = new Map<number, Departure>();
  T.stops.forEach(([name, lon, lat, mode], i) => {
    if (!polygons.some((rings) => inPolygon(lon, lat, rings))) return;
    const m = metres(origin, [lon, lat]);
    stops.push({ name, pos: [lon, lat], mode: mode ? "rail" : "bus", metres: m });
    const d = T.deps[i];
    for (let k = 0; k < d.length; k += REC) {
      let minute = d[k];
      const svc = d[k + 3];
      if (today.has(svc) && minute < 1440) {
        // runs today
      } else if (yesterday.has(svc) && minute >= 1440) {
        minute -= 1440;
      } else continue;
      const trip = d[k + 4] * 2 + (today.has(svc) && d[k] < 1440 ? 0 : 1);
      const prev = best.get(trip);
      if (prev && prev.metres <= m) continue;
      const [short, long] = T.routes[d[k + 1]];
      best.set(trip, {
        minute,
        route: short || long,
        mode: mode ? "rail" : "bus",
        headsign: T.heads[d[k + 2]],
        stop: name,
        stopPos: [lon, lat],
        metres: m,
      });
    }
  });
  const departures = [...best.values()].sort((a, b) => a.minute - b.minute);
  const hours = Array(24).fill(0);
  for (const x of departures) hours[Math.floor(x.minute / 60)]++;
  stops.sort((a, b) => a.metres - b.metres);
  return { stops, hours, departures, routes: [...new Set(departures.map((x) => x.route))].sort() };
}
