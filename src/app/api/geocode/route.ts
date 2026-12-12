import { geocode, LocationError } from "@/lib/location";
import { allow, bad, isPos, tooMany } from "@/lib/guard";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const q = typeof body?.q === "string" ? body.q.trim() : "";
  if (q.length < 3 || q.length > 200) return bad("Type at least three characters.");
  if (!allow(req, 60)) return tooMany();
  try {
    const places = (await geocode(q)).filter((p) => isPos(p.pos));
    return Response.json({ places });
  } catch (e) {
    const status = e instanceof LocationError ? 502 : 500;
    console.error("geocode", e);
    return Response.json({ error: "The address search is not answering. Try again." }, { status });
  }
}
