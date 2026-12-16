import data from './district.json';
import type { CarModel } from './traffic';

/**
 * The winding roads of the new part of the town. They are the same curves as in blender/district.py:
 * uniform cubic B-splines through the points of district.json.
 */
interface Spot {
  x: number;
  z: number;
}
type Pair = [number, number];

const HALF = data.half;
/** Middle of the footpath, metres from the middle of the road */
const WALK_AT = HALF + 1.6;

/** Points about a metre apart on the curve */
function soft(points: Pair[], closed: boolean): Spot[] {
  const p = closed ? points : [points[0], points[0], ...points, points[points.length - 1], points[points.length - 1]];
  const n = p.length;
  const out: Spot[] = [];
  for (let i = 0; i < (closed ? n : n - 3); i++) {
    const [a, b, c, d] = (closed ? [-1, 0, 1, 2] : [0, 1, 2, 3]).map((k) => p[(i + k + n) % n]);
    const m = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1])));
    for (let k = 0; k < m; k++) {
      const t = k / m;
      const w = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3];
      const at = (j: 0 | 1) => (w[0] * a[j] + w[1] * b[j] + w[2] * c[j] + w[3] * d[j]) / 6;
      out.push({ x: at(0), z: at(1) });
    }
  }
  if (!closed) out.push({ x: p[n - 1][0], z: p[n - 1][1] });
  return out;
}

const RING_POINTS = data.ring as Pair[];
/** The point of the ring beside its n-th control point: here another road begins */
function joint(name: string): Pair {
  const n = RING_POINTS.length;
  const i = Number(name.split(':')[1]);
  const [a, b, c] = [RING_POINTS[(i + n - 1) % n], RING_POINTS[i], RING_POINTS[(i + 1) % n]];
  return [(a[0] + 4 * b[0] + c[0]) / 6, (a[1] + 4 * b[1] + c[1]) / 6];
}

export const RING = soft(RING_POINTS, true);
export const SIDE_ROADS = Object.entries(data.roads as Record<string, Array<Pair | string>>).map(([name, points]) => ({
  name,
  line: soft(points.map((p) => (typeof p === 'string' ? joint(p) : p)), false)
}));
export const LAKE = soft(data.lake as Pair[], true);
const ROADS = [RING, ...SIDE_ROADS.map((r) => r.line)];
export const YARDS = data.yards;
export const PITCH = data.pitch;

const off = (x: number, z: number, line: Spot[]): number => {
  let d = Infinity;
  for (const p of line) d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2);
  return Math.sqrt(d);
};

/** True on the asphalt of the winding roads and of the petrol station */
export function onTownRoad(x: number, z: number): boolean {
  if (x > 12 || z < 27.7 || (z < 80 && x > -90)) return false;
  return YARDS.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1) || ROADS.some((r) => off(x, z, r) < HALF);
}

/** Unit vector to the right of somebody who goes along the line */
function rightOf(line: Spot[], i: number, closed: boolean): Spot {
  const n = line.length;
  const [a, b] = closed ? [line[(i + n - 1) % n], line[(i + 1) % n]] : [line[Math.max(0, i - 1)], line[Math.min(n - 1, i + 1)]];
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: -(b.z - a.z) / l, z: (b.x - a.x) / l };
}
const nearest = (line: Spot[], x: number, z: number): number => line.reduce((best, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(line[best].x - x, line[best].z - z) ? i : best), 0);

// ------------------------------------------------------------------ footpaths

export const TOWN_NODES: Record<string, Pair> = {};
export const TOWN_PATHS: Array<[string, string]> = [];
/** Zebra crossings of the ring: number of the point on it */
const ZEBRAS = data.ways.map(([x, z]) => nearest(RING, x, z));

const link = (a: string, b: string) => TOWN_PATHS.push([a, b]);
const closest = (to: Pair, names: string[]): string =>
  names.reduce((a, b) => (Math.hypot(TOWN_NODES[b][0] - to[0], TOWN_NODES[b][1] - to[1]) < Math.hypot(TOWN_NODES[a][0] - to[0], TOWN_NODES[a][1] - to[1]) ? b : a));

/** One side of a road. at: numbers of the points where a corner must be */
function sidewalk(name: string, line: Spot[], side: 1 | -1, closed: boolean, distance: number, step: number, at: number[] = []): string[] {
  const names: string[] = [];
  const others = ROADS.filter((r) => r !== line);
  for (let i = 0; i < line.length; i++) {
    const must = at.includes(i);
    if (!must && (i % step || at.some((k) => Math.abs(k - i) < 3) || (!closed && i > line.length - 3))) continue;
    const r = rightOf(line, i, closed);
    const [x, z] = [line[i].x + r.x * side * distance, line[i].z + r.z * side * distance];
    if (others.some((o) => off(x, z, o) < HALF + 0.9) || YARDS.some(([x0, x1, z0, z1]) => x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1)) continue;
    const id = `${name}${i}`;
    TOWN_NODES[id] = [x, z];
    if (names.length) link(names[names.length - 1], id);
    names.push(id);
  }
  if (closed) link(names[names.length - 1], names[0]);
  return names;
}

const lakeRight = rightOf(LAKE, 0, true);
const LAKE_MID = LAKE.reduce((s, p) => ({ x: s.x + p.x / LAKE.length, z: s.z + p.z / LAKE.length }), { x: 0, z: 0 });
const outward = (line: Spot[], right: Spot): 1 | -1 => (Math.hypot(line[0].x + right.x - LAKE_MID.x, line[0].z + right.z - LAKE_MID.z) > Math.hypot(line[0].x - LAKE_MID.x, line[0].z - LAKE_MID.z) ? 1 : -1);
const RING_OUT = outward(RING, rightOf(RING, 0, true));
const LAKE_OUT = outward(LAKE, lakeRight);

const PIER_AT = nearest(LAKE, data.pier[0], data.pier[1]);
const WAYS_LAKE = data.ways.map(([x, z]) => nearest(LAKE, x, z));
const outer = sidewalk('ro', RING, RING_OUT, true, WALK_AT, 6, ZEBRAS);
sidewalk('ri', RING, RING_OUT === 1 ? -1 : 1, true, WALK_AT, 6, ZEBRAS);
const shore = sidewalk('lk', LAKE, LAKE_OUT, true, 1.75, 6, [...new Set([...WAYS_LAKE, PIER_AT])]);
ZEBRAS.forEach((k, i) => {
  link(`ro${k}`, `ri${k}`);
  link(`ri${k}`, `lk${WAYS_LAKE[i]}`);
});
/** Corners where the footpaths of the new part begin */
export const TOWN_ENTRIES: Record<string, [string, string]> = {};
for (const { name, line } of SIDE_ROADS) {
  const ends = ([1, -1] as const).map((side) => {
    const walk = sidewalk(`${name}${side > 0 ? 'r' : 'l'}`, line, side, false, WALK_AT, 5);
    link(walk[walk.length - 1], closest(TOWN_NODES[walk[walk.length - 1]], outer));
    return walk[0];
  });
  TOWN_ENTRIES[name] = [ends[0], ends[1]];
}

const node = (id: string, x: number, z: number, to: string) => {
  TOWN_NODES[id] = [x, z];
  link(id, to);
};
const pier = LAKE[PIER_AT];
node('pier', pier.x - 6.4, pier.z, `lk${PIER_AT}`);
const [px0, px1, pz0] = PITCH;
node('pitch', (px0 + px1) / 2, pz0 - 2.6, closest([(px0 + px1) / 2, pz0], shore));
node('towers', data.plaza[0], data.plaza[1] - 4.2, closest([data.plaza[0], data.plaza[1] - 8], outer));
const [yx0, , , yz1] = YARDS[0];
node('fuel', yx0 + 4, yz1 + 1.5, closest([yx0 + 2, yz1 + 2], [...outer, ...Object.keys(TOWN_NODES).filter((n) => n.startsWith('shoxobcha'))]));

// ------------------------------------------------------------------ cars on the ring

const LANE_AT = 1.95;
const STEP = RING.map((p, i) => {
  const q = RING[(i + 1) % RING.length];
  return Math.hypot(q.x - p.x, q.z - p.z);
});
const START: number[] = [];
STEP.reduce((s, l, i) => ((START[i] = s), s + l), 0);
export const RING_LENGTH = STEP.reduce((a, b) => a + b, 0);
const wrap = (s: number) => ((s % RING_LENGTH) + RING_LENGTH) % RING_LENGTH;

/** A point of a lane: dir 1 goes along the numbers, -1 against them; s is metres along the middle of the road */
function lanePoint(s: number, dir: 1 | -1): Spot {
  const t = wrap(s);
  let [lo, hi] = [0, RING.length - 1];
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (START[m] <= t) lo = m;
    else hi = m - 1;
  }
  const u = (t - START[lo]) / STEP[lo];
  const j = (lo + 1) % RING.length;
  const [a, b, ra, rb] = [RING[lo], RING[j], rightOf(RING, lo, true), rightOf(RING, j, true)];
  const at = (k: 'x' | 'z') => a[k] + (b[k] - a[k]) * u + (ra[k] + (rb[k] - ra[k]) * u) * LANE_AT * dir;
  return { x: at('x'), z: at('z') };
}
/** The tighter the bend, the slower */
const LIMIT = RING.map((_, i) => {
  const n = RING.length;
  const [a, b] = [rightOf(RING, (i + n - 2) % n, true), rightOf(RING, (i + 2) % n, true)];
  const turn = Math.abs(Math.asin(Math.max(-1, Math.min(1, a.x * b.z - a.z * b.x)))) / 4;
  return Math.max(3.6, Math.min(9, Math.sqrt(2.3 / Math.max(turn, 0.01))));
});

export interface RingCar {
  model: CarModel;
  color: string;
  dir: 1 | -1;
  /** Middle of the car, metres along the road */
  s: number;
  v: number;
  length: number;
  width: number;
  driven: number;
}

const FLEET: Array<[CarModel, string, 1 | -1, number]> = [
  ['elektro', 'havorang', 1, 20],
  ['bmw_x5', 'oqish', 1, 130],
  ['sport', 'qizil', 1, 245],
  ['s_class', 'kumush', -1, 70],
  ['amg', 'sariq', -1, 185],
  ['krossover', 'oq', -1, 300]
];

/** Cars that drive round the lake for ever. They keep their distance and let people cross. */
export class RingTraffic {
  readonly cars: RingCar[];

  constructor(sizes: Record<CarModel, { length: number; width: number }>) {
    this.cars = FLEET.map(([model, color, dir, s]) => ({ model, color, dir, s, v: 5, length: sizes[model].length, width: sizes[model].width, driven: 0 }));
  }

  /** people: whoever is on the road or close to a crossing, the shopper's car as well */
  step(dt: number, people: ReadonlyArray<Spot>): void {
    const near = people.filter((p) => p.x < -15 && p.z > 80);
    const crossed = ZEBRAS.filter((k) => near.some((p) => Math.hypot(p.x - RING[k].x, p.z - RING[k].z) < 5.6));
    for (const c of this.cars) {
      const front = c.length / 2;
      let room = Infinity;
      for (const o of this.cars) {
        if (o === c || o.dir !== c.dir) continue;
        room = Math.min(room, wrap((o.s - c.s) * c.dir) - (o.length + c.length) / 2 - 2.5);
      }
      for (const k of crossed) {
        const left = wrap((START[k] - c.s) * c.dir) - front;
        if (left > 2.2 && left < 40) room = Math.min(room, left - 3);
      }
      if (near.length) {
        for (let u = 0; u < 18; u += 0.8) {
          const p = lanePoint(c.s + (front + u) * c.dir, c.dir);
          if (near.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < c.width / 2 + 0.95)) {
            room = Math.min(room, u - 1.2);
            break;
          }
        }
      }
      let wish = Math.sqrt(2 * 2.8 * Math.max(0, room));
      for (let u = 0; u < 16; u += 2) {
        const t = wrap(c.s + (u + 1) * c.dir);
        const i = Math.min(RING.length - 1, Math.floor((t / RING_LENGTH) * RING.length));
        wish = Math.min(wish, Math.sqrt(LIMIT[i] ** 2 + 2 * 2 * u));
      }
      c.v = wish < c.v ? Math.max(wish, c.v - 8 * dt) : Math.min(wish, c.v + 2 * dt);
      c.s = wrap(c.s + c.v * dt * c.dir);
      c.driven += c.v * dt;
    }
  }

  place(c: RingCar): { x: number; z: number; yaw: number; steer: number } {
    const half = c.length * 0.29;
    const a = lanePoint(c.s + half * c.dir, c.dir);
    const b = lanePoint(c.s - half * c.dir, c.dir);
    const n = lanePoint(c.s + (half + 0.5) * c.dir, c.dir);
    const yaw = Math.atan2(b.z - a.z, a.x - b.x);
    const way = Math.atan2(a.z - n.z, n.x - a.x) - yaw;
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw, steer: Math.atan2(Math.sin(way), Math.cos(way)) };
  }
}
