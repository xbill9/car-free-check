"use client";
import { useEffect, useRef } from "react";
import type { Map as MLMap, GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Place, Result } from "./types";

const KEY = process.env.NEXT_PUBLIC_MAP_KEY;
const REGION = process.env.NEXT_PUBLIC_MAP_REGION || "us-east-1";
const EMPTY = { type: "FeatureCollection", features: [] } as GeoJSON.FeatureCollection;

function layers(from: Place | null, to: Place | null, r: Result | null, option: number) {
  const area: GeoJSON.Feature[] = (r?.area ?? []).map((rings) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: rings } }));
  const stops: GeoJSON.Feature[] = (r?.nearby.stops ?? []).map((s) => ({
    type: "Feature",
    properties: { name: s.name, mode: s.mode },
    geometry: { type: "Point", coordinates: s.pos },
  }));
  const legs: GeoJSON.Feature[] = (r?.transit?.[option]?.legs ?? [])
    .filter((l) => l.line.length > 1)
    .map((l) => ({ type: "Feature", properties: { kind: l.kind }, geometry: { type: "LineString", coordinates: l.line } }));
  const ends: GeoJSON.Feature[] = [from && { p: from, k: "from" }, to && { p: to, k: "to" }]
    .filter(Boolean)
    .map((x) => ({ type: "Feature", properties: { k: x!.k }, geometry: { type: "Point", coordinates: x!.p.pos } }));
  return { area, stops, legs, ends };
}

export default function MapView({ from, to, result, option }: { from: Place | null; to: Place | null; result: Result | null; option: number }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const ready = useRef(false);
  const latest = useRef({ from, to, result, option });

  function draw() {
    const m = map.current;
    if (!m || !ready.current) return;
    const { from, to, result, option } = latest.current;
    const L = layers(from, to, result, option);
    for (const [name, feats] of Object.entries(L)) (m.getSource(name) as GeoJSONSource).setData({ type: "FeatureCollection", features: feats });
    const pts = [...L.ends, ...L.stops].map((f) => (f.geometry as GeoJSON.Point).coordinates as [number, number]);
    for (const l of L.legs) pts.push(...((l.geometry as GeoJSON.LineString).coordinates as [number, number][]));
    if (pts.length) {
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      m.fitBounds([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], { padding: 48, maxZoom: 15, duration: 600 });
    }
  }

  useEffect(() => {
    if (!KEY || !box.current) return;
    let gone = false;
    import("maplibre-gl").then((ml) => {
      if (gone || !box.current) return;
      ml.setWorkerUrl("/maplibre-gl-worker.mjs"); // copied into public/ by scripts/copy-maplibre-worker.mjs
      const m = new ml.Map({
        container: box.current,
        style: `https://maps.geo.${REGION}.amazonaws.com/v2/styles/Standard/descriptor?key=${KEY}`,
        center: [-74.7, 40.27],
        zoom: 10,
        attributionControl: { compact: true },
      });
      m.addControl(new ml.NavigationControl({ showCompass: false }));
      map.current = m;
      m.on("load", () => {
        for (const s of ["area", "stops", "legs", "ends"]) m.addSource(s, { type: "geojson", data: EMPTY });
        m.addLayer({ id: "area", type: "fill", source: "area", paint: { "fill-color": "#0b6e4f", "fill-opacity": 0.15 } });
        m.addLayer({ id: "area-edge", type: "line", source: "area", paint: { "line-color": "#0b6e4f", "line-width": 1.5 } });
        m.addLayer({
          id: "legs-walk",
          type: "line",
          source: "legs",
          filter: ["==", ["get", "kind"], "walk"],
          paint: { "line-color": "#444", "line-width": 3, "line-dasharray": [1, 1.5] },
        });
        m.addLayer({ id: "legs-ride", type: "line", source: "legs", filter: ["==", ["get", "kind"], "ride"], paint: { "line-color": "#c2410c", "line-width": 5 } });
        m.addLayer({
          id: "stops",
          type: "circle",
          source: "stops",
          paint: {
            "circle-radius": ["match", ["get", "mode"], "rail", 7, 4],
            "circle-color": ["match", ["get", "mode"], "rail", "#7c3aed", "#0b6e4f"],
            "circle-stroke-color": "#fff",
            "circle-stroke-width": 1.5,
          },
        });
        m.addLayer({
          id: "ends",
          type: "circle",
          source: "ends",
          paint: { "circle-radius": 9, "circle-color": ["match", ["get", "k"], "from", "#111", "#c2410c"], "circle-stroke-color": "#fff", "circle-stroke-width": 3 },
        });
        const pop = new ml.Popup({ closeButton: false, closeOnClick: false });
        m.on("mouseenter", "stops", (e: import("maplibre-gl").MapLayerMouseEvent) => {
          const f = e.features?.[0];
          if (!f) return;
          m.getCanvas().style.cursor = "pointer";
          pop.setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number]).setText(String(f.properties.name)).addTo(m);
        });
        m.on("mouseleave", "stops", () => {
          m.getCanvas().style.cursor = "";
          pop.remove();
        });
        ready.current = true;
        draw();
      });
    });
    return () => {
      gone = true;
      map.current?.remove();
      map.current = null;
      ready.current = false;
    };
  }, []);

  useEffect(() => {
    latest.current = { from, to, result, option };
    draw();
  }, [from, to, result, option]);

  if (!KEY) return <div className="map nomap">Map unavailable: no map key is set.</div>;
  return <div ref={box} className="map" role="img" aria-label="Map of the walk area, nearby stops and the trip" />;
}
