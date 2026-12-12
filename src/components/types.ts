export type Pos = [number, number];
export type Place = { label: string; pos: Pos };
export type Ring = Pos[];

export type Leg = {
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
  line: Pos[];
};

export type Option = {
  depart: string;
  arrive: string;
  legs: Leg[];
  doorToDoor: number;
  wait: number;
  walkMinutes: number;
  rideMinutes: number;
  transfers: number;
};

export type Departure = {
  minute: number;
  route: string;
  mode: "bus" | "rail";
  headsign: string;
  stop: string;
  stopPos: Pos;
  metres: number;
};

export type Result = {
  asked: { depart: string; walk: number };
  area: Ring[][];
  nearby: {
    stops: { name: string; pos: Pos; mode: "bus" | "rail"; metres: number }[];
    stopCount: number;
    hours: number[];
    routes: string[];
    total: number;
    next: Departure[];
    last: Departure | null;
    first: Departure | null;
  };
  transit: Option[] | null;
  car: { minutes: number; metres: number } | null;
  feed: { first: string; last: string; fetched: string | null };
};
