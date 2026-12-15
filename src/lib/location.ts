// Amazon Location Service over REST, with an API key that allows only the actions it calls.
import "server-only";
import type { Ring } from "./transit";

const REGION = process.env.LOCATION_REGION || "us-east-1";
const PLACES = `https://places.geo.${REGION}.amazonaws.com/v2`;
const ROUTES = `https://routes.geo.${REGION}.amazonaws.com/v2`;
export const MERCER: [number, number] = [-74.7, 40.27];

export class LocationError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T>(url: string, body: unknown): Promise<T> {
  const key = process.env.LOCATION_API_KEY;
  if (!key) throw new LocationError("LOCATION_API_KEY is not set", 500);
  const r = await fetch(`${url}?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new LocationError(j.message || `Amazon Location returned ${r.status}`, r.status);
  return j as T;
}

export type Place = { label: string; pos: [number, number] };

type Item = { PlaceType?: string; Title: string; Address?: { Label?: string }; Position?: [number, number] };
const ADDRESS = new Set(["PointAddress", "InterpolatedAddress"]);

async function search(path: "geocode" | "search-text", q: string): Promise<Item[]> {
  const j = await call<{ ResultItems?: Item[] }>(`${PLACES}/${path}`, {
    QueryText: q,
    MaxResults: 5,
    BiasPosition: MERCER,
    Filter: { IncludeCountries: ["USA"] },
    Language: "en",
  });
  return (j.ResultItems ?? []).filter((x) => x.Position);
}

/**
 * Addresses and named places for `q`. Geocode matches street addresses; SearchText matches
 * place names ("Capital Health Hopewell"). An exact street address leads; otherwise named places do.
 */
export async function geocode(q: string): Promise<Place[]> {
  const [addr, named] = await Promise.all([
    search("geocode", q),
    search("search-text", q).catch((e) => {
      console.error("search-text", e);
      return [] as Item[];
    }),
  ]);
  const exact = addr.length > 0 && ADDRESS.has(addr[0].PlaceType ?? "");
  const pois = named.filter((x) => x.PlaceType === "PointOfInterest");
  const order = exact ? [...addr, ...pois] : [...pois, ...addr];
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const x of order) {
    const label = x.Address?.Label || x.Title;
    // Same spot (~10 m) or same label: keep the first.
    const k = `${x.Position![0].toFixed(4)},${x.Position![1].toFixed(4)}`;
    if (seen.has(k) || seen.has(label)) continue;
    seen.add(k).add(label);
    out.push({ label, pos: x.Position! });
    if (out.length === 5) break;
  }
  return out;
}

const cache = new Map<string, Ring[][]>();

/** The area reachable on foot in `seconds`, as polygons of rings. Cached per ~10 m cell. */
export async function walkArea(pos: [number, number], seconds: number): Promise<Ring[][]> {
  const k = `${pos[0].toFixed(4)},${pos[1].toFixed(4)},${seconds}`;
  const hit = cache.get(k);
  if (hit) return hit;
  type R = { Isolines: { Geometries: { Polygon: Ring[] }[] }[] };
  const j = await call<R>(`${ROUTES}/isolines`, {
    Origin: pos,
    TravelMode: "Pedestrian",
    Thresholds: { Time: [seconds] },
    IsolineGeometryFormat: "Simple",
  });
  const polys = j.Isolines.flatMap((i) => i.Geometries.map((g) => g.Polygon));
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  cache.set(k, polys);
  return polys;
}

type Place2 = { Name?: string; Position: [number, number] };
type Leg = {
  Type: "Pedestrian" | "Transit" | "Vehicle";
  TravelMode: string;
  Geometry?: { LineString?: [number, number][] };
  PedestrianLegDetails?: { Departure: { Place: Place2; Time?: string }; Arrival: { Place: Place2; Time?: string }; Summary?: { Overview?: { Duration: number; Distance: number } } };
  TransitLegDetails?: {
    Departure: { Place: Place2; Time: string };
    Arrival: { Place: Place2; Time: string };
    Transport?: { Mode?: string; RouteName?: string; ShortRouteName?: string; Headsign?: string };
    Agency?: { Name?: string };
    Summary?: { Overview?: { Duration: number; Distance: number } };
  };
};
type RoutesResponse = { Routes?: { Legs: Leg[]; Summary: { Distance: number; Duration: number } }[] };

export type TripLeg = {
  kind: "walk" | "ride";
  mode: string;
  route?: string;
  headsign?: string;
  agency?: string;
  from: string;
  to: string;
  depart?: string;
  arrive?: string;
  minutes: number;
  metres: number;
  line: [number, number][];
};
export type TransitOption = { depart: string; arrive: string; legs: TripLeg[] };

/** Same cleaning as scripts/build_transit.py: drop the route number and fare note, keep abbreviations. */
function cleanHead(raw: string | undefined, route: string | undefined) {
  if (!raw) return raw;
  const words = raw.trim().replace(/-Exact\b.*$/i, "").split(/\s+/).filter(Boolean);
  if (route && words[0]?.toUpperCase() === route.toUpperCase()) words.shift();
  return words.map((w) => (/[aeiou]/i.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toUpperCase())).join(" ");
}

/** Up to three scheduled transit trips leaving at or after `departIso`, or [] when there is none. */
export async function transitTrips(from: [number, number], to: [number, number], departIso: string): Promise<TransitOption[]> {
  let j: RoutesResponse;
  try {
    j = await call<RoutesResponse>(`${ROUTES}/routes`, {
      Origin: from,
      Destination: to,
      TravelMode: "Transit",
      DepartureTime: departIso,
      LegGeometryFormat: "Simple",
      MaxAlternatives: 2,
    });
  } catch (e) {
    if (e instanceof LocationError && /No route found/i.test(e.message)) return [];
    throw e;
  }
  return (j.Routes ?? []).map((r) => {
    const legs: TripLeg[] = r.Legs.map((l) => {
      const d = l.TransitLegDetails ?? l.PedestrianLegDetails!;
      const ride = l.Type === "Transit";
      const t = l.TransitLegDetails?.Transport;
      return {
        kind: ride ? "ride" : "walk",
        mode: ride ? t?.Mode || l.TravelMode : "Walk",
        route: ride ? t?.ShortRouteName || t?.RouteName : undefined,
        headsign: ride ? cleanHead(t?.Headsign, t?.ShortRouteName) : undefined,
        agency: ride ? l.TransitLegDetails?.Agency?.Name : undefined,
        from: d.Departure.Place.Name || "",
        to: d.Arrival.Place.Name || "",
        depart: d.Departure.Time,
        arrive: d.Arrival.Time,
        minutes: Math.round((d.Summary?.Overview?.Duration ?? 0) / 60),
        metres: d.Summary?.Overview?.Distance ?? 0,
        line: l.Geometry?.LineString ?? [],
      };
    });
    const times = legs.flatMap((l) => [l.depart, l.arrive]).filter(Boolean) as string[];
    times.sort((a, b) => Date.parse(a) - Date.parse(b));
    return { depart: times[0], arrive: times[times.length - 1], legs };
  });
}

/** The same trip by car, for comparison. */
export async function carTrip(from: [number, number], to: [number, number], departIso: string) {
  const j = await call<RoutesResponse>(`${ROUTES}/routes`, {
    Origin: from,
    Destination: to,
    TravelMode: "Car",
    DepartureTime: departIso,
  });
  const r = j.Routes?.[0];
  return r ? { minutes: Math.round(r.Summary.Duration / 60), metres: r.Summary.Distance } : null;
}
