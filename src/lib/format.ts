// Display helpers shared by the browser components.
const TZ = "America/New_York";

export function clock(minute: number): string {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function clockIso(iso?: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
}

export function hourName(h: number): string {
  return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
}

export function duration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function distance(m: number): string {
  const mi = m / 1609.344;
  return mi < 0.2 ? `${Math.round(m * 3.28084 / 10) * 10} ft` : `${mi.toFixed(1)} mi`;
}

/** Runs of consecutive hours with no departures, e.g. [[1, 4]] for 1 AM through 4 AM. */
export function gaps(hours: number[]): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  for (let h = 0; h <= 24; h++) {
    const empty = h < 24 && hours[h] === 0;
    if (empty && start < 0) start = h;
    if (!empty && start >= 0) {
      out.push([start, h - 1]);
      start = -1;
    }
  }
  return out;
}

/** Amazon Location transit modes in plain words. */
export function modeName(mode: string): string {
  const names: Record<string, string> = {
    Bus: "bus", BusRapidTransit: "bus", RegionalTrain: "train", IntercityTrain: "train", CityTrain: "train",
    LightRail: "light rail", Subway: "subway", Tram: "trolley", Ferry: "ferry", Walk: "walk",
  };
  return names[mode] ?? mode.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
}
