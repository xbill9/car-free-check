// Input checks and a per-address request budget, so a public page can't run up the map bill.
import "server-only";

const WINDOW_MS = 10 * 60 * 1000;
const seen = new Map<string, number[]>();

/** True while this client has made fewer than `max` calls in the last ten minutes on this server instance. */
export function allow(req: Request, max: number): boolean {
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const now = Date.now();
  const recent = (seen.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= max) return false;
  recent.push(now);
  seen.set(ip, recent);
  if (seen.size > 5000) seen.delete(seen.keys().next().value!);
  return true;
}

/** New Jersey and its neighbours: anything outside is refused before any paid call. */
export function isPos(p: unknown): p is [number, number] {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    typeof p[0] === "number" &&
    typeof p[1] === "number" &&
    p[0] > -76.5 &&
    p[0] < -73.0 &&
    p[1] > 38.8 &&
    p[1] < 41.6
  );
}

export const tooMany = () => Response.json({ error: "Too many checks from this address. Try again in a few minutes." }, { status: 429 });
export const bad = (error: string) => Response.json({ error }, { status: 400 });
