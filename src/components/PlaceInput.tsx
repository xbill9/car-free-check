"use client";
import { useId, useState } from "react";
import type { Place } from "./types";

type Props = {
  label: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  placeholder: string;
  allowHere?: boolean;
};

export default function PlaceInput({ label, value, onChange, placeholder, allowHere }: Props) {
  const id = useId();
  const [text, setText] = useState(value?.label ?? "");
  const [matches, setMatches] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function search() {
    const q = text.trim();
    if (q.length < 3) return setError("Type at least three characters.");
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/geocode", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      if (!j.places.length) setError("No match in or near New Jersey. Try a street address or a place name with the town.");
      else if (j.places.length === 1) choose(j.places[0]);
      else setMatches(j.places);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Search failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function choose(p: Place) {
    onChange(p);
    setText(p.label);
    setMatches(null);
  }

  function here() {
    if (!navigator.geolocation) return setError("This browser can't share its location.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (g) => {
        setBusy(false);
        choose({ label: "My location", pos: [+g.coords.longitude.toFixed(6), +g.coords.latitude.toFixed(6)] });
      },
      () => {
        setBusy(false);
        setError("Location was not shared. Type an address instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div className="place">
      <label htmlFor={id}>{label}</label>
      <div className="row">
        <input
          id={id}
          value={text}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value);
            if (value) onChange(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              search();
            }
          }}
        />
        <button type="button" className="ghost" onClick={search} disabled={busy}>
          {busy ? "…" : "Find"}
        </button>
        {allowHere && (
          <button type="button" className="ghost" onClick={here} disabled={busy} title="Use my location">
            Here
          </button>
        )}
      </div>
      {value && <p className="picked">✓ {value.label}</p>}
      {error && <p className="err">{error}</p>}
      {matches && (
        <ul className="matches" role="listbox" aria-label={`Matches for ${label}`}>
          {matches.map((m) => (
            <li key={m.label + m.pos.join()}>
              <button type="button" onClick={() => choose(m)}>
                {m.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
