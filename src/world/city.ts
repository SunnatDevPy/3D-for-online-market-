import { onTownRoad, TOWN_ENTRIES, TOWN_NODES, TOWN_PATHS } from './district';
import { redLeft, type Road, roadsAt } from './traffic';

/** Streets round the shop: where people walk, the places to visit and the people themselves. Numbers match blender/street.py. */

export interface Spot {
  x: number;
  z: number;
}

const CAR_PARK = { x0: -12.4, x1: 8.4, z0: 15.38, z1: 20.2 };

/** True on the asphalt: the roads and the car park */
export function onRoad(x: number, z: number): boolean {
  return roadsAt(x, z).length > 0 || onTownRoad(x, z) || (x > CAR_PARK.x0 && x < CAR_PARK.x1 && z > CAR_PARK.z0 && z <= CAR_PARK.z1);
}

const FOUNTAIN = { x: -39, z: 47 };
const ring = (k: number): [number, number] => [
  FOUNTAIN.x + 4 * Math.cos((k * Math.PI) / 4),
  FOUNTAIN.z + 4 * Math.sin((k * Math.PI) / 4)
];

/** Corners of the footpaths. The first letter: s shop side, f far side, n and o the two sides of the other road, p park. */
export const NODES: Record<string, [number, number]> = {
  ...TOWN_NODES,
  w0: [-99.4, 30.6],
  w1: [-110.6, 30.6],
  n3: [10.1, 126.4],
  n4: [10.1, 137.6],
  s0: [-78, 13.6],
  s1: [-42, 14],
  s2: [-26, 14],
  s3: [-16, 14],
  s4: [-11, 11.5],
  s5: [0.85, 11.5],
  s6: [10.1, 11.5],
  s7: [11.1, 14.2],
  s8: [10.3, 18.6],
  s9: [11.1, 17],
  stop0: [-16, 19.15],
  stop1: [-21, 19.2],
  n1: [10.1, -44],
  o1: [21.9, -44],
  o2: [21.9, 17.3],
  o3: [21.1, 18.6],
  t1: [33.5, 17.5],
  t2: [50.5, 17.5],
  q1: [53.3, 18.6],
  q2: [71.1, 18.6],
  t3: [73.8, 17.5],
  t4: [108, 17.5],
  q3: [53.2, -44],
  q4: [71.3, -44],
  f0: [-78, 30.6],
  f1: [-39, 30.6],
  f2: [-4, 30.6],
  f3: [10.1, 29.4],
  f7: [8, 30.6],
  f8: [22.8, 30.6],
  f4: [20.95, 29.4],
  f5: [50.5, 30.6],
  g1: [53.3, 29.4],
  g2: [71.1, 29.4],
  g5: [73.8, 30.6],
  f6: [108, 30.6],
  g3: [53.2, 84],
  g4: [71.3, 84],
  n2: [10.1, 84],
  o4: [20.95, 84],
  p0: [-39, 36],
  r0: ring(0),
  r1: ring(1),
  r2: ring(2),
  r3: ring(3),
  r4: ring(4),
  r5: ring(5),
  r6: ring(6),
  r7: ring(7),
  p1: [-39, 60],
  p2: [-51, 47],
  p3: [-26.5, 47],
  p4: [-50.2, 54.4],
  p5: [-46.5, 43.4]
};

export type NodeId = string;

/** Footpaths; the last word says which road is crossed */
/** Where the old footpaths meet those of the winding roads: the corner that lies nearer to each side of the road */
const joined = (name: string, corners: [NodeId, NodeId]): Array<[NodeId, NodeId]> => {
  const far = (a: NodeId, b: NodeId) => Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]);
  const [p, q] = TOWN_ENTRIES[name];
  return far(p, corners[0]) < far(p, corners[1]) ? [[corners[0], p], [corners[1], q]] : [[corners[0], q], [corners[1], p]];
};

export const PATHS: Array<[NodeId, NodeId, Road?]> = [
  ...TOWN_PATHS,
  ['f0', 'w0'],
  ['w0', 'w1'],
  ...joined('janub', ['w0', 'w1']),
  ['n2', 'n3'],
  ['n3', 'n4'],
  ...joined('sharq', ['n3', 'n4']),
  ['s0', 's1'],
  ['s1', 's2'],
  ['s2', 's3'],
  ['s3', 's4'],
  ['s4', 's5'],
  ['s5', 's6'],
  ['s6', 's7'],
  ['s7', 's9'],
  ['s9', 's8'],
  ['s3', 'stop0'],
  ['stop0', 'stop1'],
  ['s6', 'n1'],
  ['o1', 'o2'],
  ['o2', 'o3'],
  ['o2', 't1'],
  ['t1', 't2'],
  ['t2', 'q1'],
  ['q1', 'q3'],
  ['q2', 't3'],
  ['t3', 't4'],
  ['q2', 'q4'],
  ['f0', 'f1'],
  ['f1', 'f2'],
  ['f2', 'f7'],
  ['f7', 'f3'],
  ['f4', 'f8'],
  ['f8', 'f5'],
  ['f5', 'g1'],
  ['g1', 'g3'],
  ['g2', 'g5'],
  ['g5', 'f6'],
  ['g2', 'g4'],
  ['f3', 'n2'],
  ['f4', 'o4'],
  ['s8', 'f3', 'm'],
  ['o3', 'f4', 'm'],
  ['s8', 'o3', 'c'],
  ['f3', 'f4', 'c'],
  ['q1', 'g1', 'a'],
  ['q2', 'g2', 'a'],
  ['q1', 'q2', 'b'],
  ['g1', 'g2', 'b'],
  ['f1', 'p0'],
  ['p0', 'r6'],
  ['r0', 'r1'],
  ['r1', 'r2'],
  ['r2', 'r3'],
  ['r3', 'r4'],
  ['r4', 'r5'],
  ['r5', 'r6'],
  ['r6', 'r7'],
  ['r7', 'r0'],
  ['r2', 'p1'],
  ['r4', 'p2'],
  ['r0', 'p3'],
  ['p2', 'p4'],
  ['r4', 'p5']
];

const spot = (id: NodeId): Spot => ({ x: NODES[id][0], z: NODES[id][1] });
const NEXT = new Map<NodeId, Array<{ to: NodeId; road?: Road }>>();
for (const id of Object.keys(NODES) as NodeId[]) NEXT.set(id, []);
for (const [a, b, road] of PATHS) {
  NEXT.get(a)!.push({ to: b, road });
  NEXT.get(b)!.push({ to: a, road });
}

export interface Place extends Spot {
  id: string;
  name: string;
  note: string;
  node: NodeId;
}

/** Drive-through service bays inside the paved Zapravka yard (district.json YARDS[0]) */
export const FUEL_BAY = { x: -34.3, z: 94.0, halfX: 4.5, halfZ: 2.5 } as const;
export const WASH_BAY = { x: -34.3, z: 100.2, halfX: 3.8, halfZ: 2.0 } as const;

/** Shown in the list of places and on the map */
export const CITY_PLACES: Place[] = [
  { id: 'dokon', name: "OKA GO'SHT", note: "Do'kon eshigi", x: 0.85, z: 11.5, node: 's5' },
  { id: 'chorraha', name: 'Chorraha', note: "Svetofor va piyodalar yo'li", x: 10.3, z: 18.6, node: 's8' },
  { id: 'bekat', name: 'Avtobus bekati', note: "Avtobus shu yerda to'xtaydi", x: -21, z: 19.2, node: 'stop1' },
  { id: 'savdo', name: 'Savdo qatori', note: "Yo'lning narigi tomoni", x: -4, z: 30.6, node: 'f2' },
  { id: 'choyxona', name: 'Choyxona', note: 'Soyabonli stollar', x: 33.5, z: 17.5, node: 't1' },
  { id: 'keng', name: 'Katta chorraha', note: "4 qatorli yo'l", x: 53.3, z: 18.6, node: 'q1' },
  { id: 'bog', name: "Bog' va favvora", note: 'Skameyka va gullar', x: -39, z: 43, node: 'r6' },
  { id: 'muzqaymoq', name: 'Muzqaymoq', note: "Bog' ichidagi do'koncha", x: -46.5, z: 43.4, node: 'p5' },
  { id: 'maydoncha', name: 'Bolalar maydonchasi', note: "Arg'imchoq va sirpanchiq", x: -50.2, z: 54.4, node: 'p4' },
  { id: 'kol', name: "Ko'l va pirs", note: 'Suv ustidagi yog\'och ko\'prik', x: NODES.pier[0], z: NODES.pier[1], node: 'pier' },
  { id: 'minoralar', name: 'Osmono\'par binolar', note: '36 qavatli minora maydoni', x: NODES.towers[0], z: NODES.towers[1], node: 'towers' },
  { id: 'stadion', name: 'Futbol maydoni', note: 'Darvozalar va yashil maydon', x: NODES.pitch[0], z: NODES.pitch[1], node: 'pitch' },
  { id: 'zapravka', name: "Zapravka (Yoqilg'i)", note: "Bak to'ldirish shoxobchasi", x: FUEL_BAY.x, z: FUEL_BAY.z, node: 'fuel' },
  { id: 'avtomoyka', name: 'OKA Avtomoyka', note: "Avtomatik ko'pikli yuvish", x: WASH_BAY.x, z: WASH_BAY.z, node: 'fuel' },
  { id: 'reklama', name: 'Reklama taxtasi', note: "Boshqa do'konlar uchun joy", x: -34, z: 14, node: 's1' }
];

export function nearestPlace(x: number, z: number): Place {
  return CITY_PLACES.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
}

/** True between the walls of the shop, not in the streets beside it */
export const insideShop = ({ x, z }: Spot): boolean => x > -5.95 && x < 4.25 && z > -8.6 && z < 8.5;
/** In front of the steps */
export const DOOR_SPOT: Spot = { x: 0.85, z: 11.5 };

/** Nearest point of the footpaths and the path it lies on */
export function nearestPath(p: Spot): { at: Spot; ends: [NodeId, NodeId]; dist: number } {
  let best: { at: Spot; ends: [NodeId, NodeId]; dist: number } | null = null;
  for (const [a, b] of PATHS) {
    const [A, B] = [spot(a), spot(b)];
    const [dx, dz] = [B.x - A.x, B.z - A.z];
    const t = Math.max(0, Math.min(1, ((p.x - A.x) * dx + (p.z - A.z) * dz) / (dx * dx + dz * dz)));
    const at = { x: A.x + dx * t, z: A.z + dz * t };
    const dist = Math.hypot(p.x - at.x, p.z - at.z);
    if (!best || dist < best.dist) best = { at, ends: [a, b], dist };
  }
  return best!;
}

/** Corners to walk along from a place in the street to another; starts on the nearest footpath. */
export function streetRoute(from: Spot, to: Spot): Spot[] {
  const a = nearestPath(from);
  const b = nearestPath(to);
  const same = a.ends[0] === b.ends[0] && a.ends[1] === b.ends[1];
  if (same) return [a.at, b.at, to];
  const cost = new Map<NodeId, number>();
  const prev = new Map<NodeId, NodeId>();
  for (const e of a.ends) cost.set(e, Math.hypot(spot(e).x - a.at.x, spot(e).z - a.at.z));
  const open = new Set(cost.keys());
  while (open.size) {
    const n = [...open].reduce((p, q) => (cost.get(q)! < cost.get(p)! ? q : p));
    open.delete(n);
    for (const { to: m } of NEXT.get(n)!) {
      const c = cost.get(n)! + Math.hypot(spot(m).x - spot(n).x, spot(m).z - spot(n).z);
      if (c < (cost.get(m) ?? Infinity) - 1e-9) {
        cost.set(m, c);
        prev.set(m, n);
        open.add(m);
      }
    }
  }
  const total = (e: NodeId) => cost.get(e)! + Math.hypot(spot(e).x - b.at.x, spot(e).z - b.at.z);
  let end: NodeId | undefined = total(b.ends[0]) < total(b.ends[1]) ? b.ends[0] : b.ends[1];
  const way: Spot[] = [];
  for (; end; end = prev.get(end)) way.unshift(spot(end));
  return [a.at, ...way, b.at, to].filter((p, i, all) => i === 0 || Math.hypot(p.x - all[i - 1].x, p.z - all[i - 1].z) > 0.05);
}

// ------------------------------------------------------------------ people

/** Doors painted on the shops beside the footpaths: x, z, and the way they look. blender/build/doors.cjs worked them out. */
const DOORS: Array<[x: number, z: number, nx: number, nz: number, from: NodeId, to: NodeId]> = [
  [-23.43, 8.5, 0, 1, 's2', 's3'],
  [-39.52, 10, 0, 1, 's1', 's2'],
  [-29.85, 10, 0, 1, 's1', 's2'],
  [-49.18, 10, 0, 1, 's0', 's1'],
  [-64.39, 9, 0, 1, 's0', 's1'],
  [23, 9.69, -1, 0, 'o1', 'o2'],
  [23, 2.36, -1, 0, 'o1', 'o2'],
  [23, -18.12, -1, 0, 'o1', 'o2'],
  [51.5, 9.69, 1, 0, 'q1', 'q3'],
  [73, 9.69, -1, 0, 'q2', 'q4'],
  [38.08, 14, 0, 1, 't1', 't2'],
  [45.91, 14, 0, 1, 't1', 't2'],
  [77.31, 14, 0, 1, 't3', 't4'],
  [91.98, 14, 0, 1, 't3', 't4'],
  [9.2, -15.03, 1, 0, 's6', 'n1'],
  [9.2, -25.67, 1, 0, 's6', 'n1'],
  [0.18, 32, 0, -1, 'f2', 'f7'],
  [-9.48, 32, 0, -1, 'f1', 'f2'],
  [-19.15, 32, 0, -1, 'f1', 'f2'],
  [-58.7, 32, 0, -1, 'f0', 'f1'],
  [9, 37.49, 1, 0, 'f3', 'n2'],
  [32.7, 32, 0, -1, 'f8', 'f5'],
  [42.53, 32, 0, -1, 'f8', 'f5'],
  [22, 41.73, -1, 0, 'f4', 'o4'],
  [79.08, 32, 0, -1, 'g5', 'f6']
];
export interface ShopDoor extends Spot {
  nx: number;
  nz: number;
  /** Metres from the first corner of its footpath */
  s: number;
  ends: [NodeId, NodeId];
}
export const SHOP_DOORS: ShopDoor[] = DOORS.map(([x, z, nx, nz, from, to]) => {
  const [A, B] = [spot(from), spot(to)];
  const length = Math.hypot(B.x - A.x, B.z - A.z);
  return { x, z, nx, nz, s: ((x - A.x) * (B.x - A.x) + (z - A.z) * (B.z - A.z)) / length, ends: [from, to] };
});

/** A place to go to, and what to do there */
export interface Stop extends Spot {
  /** Seconds to stay */
  wait?: number;
  /** Where to look meanwhile */
  yaw?: number;
  /** Behind the wall of a shop: not to be seen */
  hidden?: boolean;
  /** Goes on only while the automatic door is open */
  door?: boolean;
}

/** What the walkers know about OKA GO'SHT */
export interface OurShop {
  x: number;
  /** Where the glass door runs */
  z: number;
  working(): boolean;
  doorOpen(): boolean;
  /** From the door past some shelves and the till back to the door */
  tour(random: () => number): Stop[];
}
const MOST_VISITORS = 2;

const START_AT: Array<[NodeId, NodeId]> = [
  ['s4', 's5'],
  ['s6', 's5'],
  ['f2', 'f7'],
  ['f7', 'f2'],
  ['s2', 's3'],
  ['o2', 't1'],
  ['f1', 'p0'],
  ['r0', 'r1'],
  ['r4', 'r5'],
  ['f5', 'f8'],
  ['s7', 's9'],
  ['p2', 'p4'],
  ['n1', 's6'],
  ['f4', 'o4'],
  ['stop0', 'stop1'],
  ['t2', 't1'],
  ['s0', 's1'],
  ['f0', 'f1'],
  ['n2', 'f3'],
  ['o1', 'o2'],
  ['t2', 'q1'],
  ['g2', 'g5'],
  ['t4', 't3'],
  ['g1', 'g3'],
  ['q4', 'q2'],
  ['f6', 'g5'],
  // by the lake and on the winding road
  ...TOWN_PATHS.filter((_, i) => i % Math.ceil(TOWN_PATHS.length / 8) === 2)
];
export const MOST_WALKERS = START_AT.length;
/** They keep this far to the right of the middle of the path, at least and at most */
export const SIDE = [0.14, 0.45];
const CROSSING_SPEED = 1.75;

export interface Walker {
  from: NodeId;
  to: NodeId;
  road?: Road;
  /** Metres from `from` */
  s: number;
  side: number;
  dodge: number;
  pace: number;
  /** Where the figure is */
  x: number;
  z: number;
  yaw: number;
  v: number;
  /** Stands at the kerb till the cars have red */
  waits: boolean;
  /** On the way into a shop and back */
  errand: { way: Stop[]; at: number; stay: number; ours: boolean; door?: ShopDoor; held: number } | null;
}

/** Small repeatable random numbers, so that tests see the same street every time */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Passers-by: they stroll along the footpaths and cross only while the cars have red. */
export class Crowd {
  readonly walkers: Walker[];
  private random = dice(5);

  /** shop: without it nobody goes into any shop */
  constructor(
    count: number,
    private readonly shop?: OurShop
  ) {
    this.walkers = START_AT.slice(0, count).map(([from, to], i) => {
      const [A, B] = [spot(from), spot(to)];
      const t = 0.25 + 0.5 * this.random();
      const w: Walker = {
        from,
        to,
        road: undefined,
        s: t * Math.hypot(B.x - A.x, B.z - A.z),
        side: SIDE[0] + (SIDE[1] - SIDE[0]) * this.random(),
        dodge: 0,
        pace: 1.1 + 0.45 * ((i * 7) % 10) * 0.1,
        x: A.x + (B.x - A.x) * t,
        z: A.z + (B.z - A.z) * t,
        yaw: Math.atan2(B.x - A.x, B.z - A.z),
        v: 0,
        waits: false,
        errand: null
      };
      return w;
    });
  }

  /** Those who are on the asphalt now: cars must not drive into them */
  onRoad(): Spot[] {
    return this.walkers.filter((w) => onRoad(w.x, w.z));
  }

  step(dt: number, time: number, you?: Spot): void {
    for (const w of this.walkers) {
      if (w.errand) {
        this.visit(w, w.errand, dt, time, you);
        continue;
      }
      const [A, B] = [spot(w.from), spot(w.to)];
      const length = Math.hypot(B.x - A.x, B.z - A.z);
      const dir = { x: (B.x - A.x) / length, z: (B.z - A.z) / length };
      // right of somebody who walks along dir
      const right = { x: -dir.z, z: dir.x };

      // go round the shopper, or stop when they are right in front
      let room = Infinity;
      let dodge = 0;
      if (you) {
        const ahead = (you.x - w.x) * dir.x + (you.z - w.z) * dir.z;
        const aside = (you.x - w.x) * right.x + (you.z - w.z) * right.z;
        if (ahead > -0.2 && ahead < 2.4 && Math.abs(aside) < 0.75) {
          dodge = aside > 0 ? -0.55 : 0.4;
          if (ahead < 1.0 && Math.abs(aside) < 0.5) room = 0;
        }
      }
      w.dodge += (dodge - w.dodge) * (1 - Math.exp(-2.5 * dt));

      let speed = w.road ? Math.max(w.pace, CROSSING_SPEED) : w.pace;
      if (w.waits) {
        const next = NEXT.get(w.to)!.find((e) => e.road && e.to === this.goal.get(w));
        if (next && this.mayCross(w.to, next.to, next.road!, time)) {
          w.waits = false;
          this.turnTo(w, next.to, next.road);
        }
        speed = 0;
      }
      if (room === 0 && !w.road) speed = 0;
      w.v += (speed - w.v) * (1 - Math.exp(-6 * dt));
      const before = w.s;
      w.s += w.v * dt;
      if (!w.waits && w.s >= length) this.arrive(w, length, time);
      else if (this.shop && !w.road && w.v > 0.5) this.passDoor(w, before, length);
      if (w.errand) continue;

      // the figure follows its point on the path, which rounds the corners
      const [P, Q] = [spot(w.from), spot(w.to)];
      const len = Math.hypot(Q.x - P.x, Q.z - P.z);
      const d = { x: (Q.x - P.x) / len, z: (Q.z - P.z) / len };
      const off = w.side + w.dodge;
      const goal = { x: P.x + d.x * w.s - d.z * off, z: P.z + d.z * w.s + d.x * off };
      const gap = Math.hypot(goal.x - w.x, goal.z - w.z);
      const k = Math.min(1 - Math.exp(-5 * dt), (2.4 * dt) / Math.max(gap, 1e-6));
      const [mx, mz] = [(goal.x - w.x) * k, (goal.z - w.z) * k];
      w.x += mx;
      w.z += mz;
      const face = w.waits && this.goal.has(w) ? spot(this.goal.get(w)!) : null;
      const heading = face ? Math.atan2(face.x - w.x, face.z - w.z) : Math.hypot(mx, mz) > 0.15 * dt ? Math.atan2(mx, mz) : w.yaw;
      const turn = Math.atan2(Math.sin(heading - w.yaw), Math.cos(heading - w.yaw));
      w.yaw += turn * (1 - Math.exp(-6 * dt));
    }
  }

  /** Customers of OKA GO'SHT who stand near its door: it opens for them */
  atOurDoor(reach: number): Walker[] {
    const { shop } = this;
    return shop ? this.walkers.filter((w) => w.errand?.ours && Math.hypot(w.x - shop.x, w.z - shop.z) < reach) : [];
  }

  /** Doors of the other shops that somebody goes through at this moment */
  openDoors(): ShopDoor[] {
    return this.walkers.flatMap((w) => {
      const d = w.errand?.door;
      return d && Math.abs((w.x - d.x) * d.nx + (w.z - d.z) * d.nz) < 1 && !this.hidden(w) ? [d] : [];
    });
  }

  hidden(w: Walker): boolean {
    const e = w.errand;
    return !!e && !!e.way[e.at]?.hidden && e.stay > 0;
  }

  private passDoor(w: Walker, before: number, length: number): void {
    for (const d of SHOP_DOORS) {
      const along = d.ends[0] === w.from && d.ends[1] === w.to ? d.s : d.ends[1] === w.from && d.ends[0] === w.to ? length - d.s : -1;
      if (along <= before || along > w.s) continue;
      if (this.random() > 0.4 || !this.shop!.working() || this.walkers.some((o) => o.errand?.door === d)) return;
      const out = { x: d.x + d.nx * 0.6, z: d.z + d.nz * 0.6 };
      const back = { x: w.x, z: w.z };
      const way: Stop[] = [out, { x: d.x - d.nx * 0.6, z: d.z - d.nz * 0.6, wait: 7 + 14 * this.random(), hidden: true }, out, back];
      w.errand = { way, at: 0, stay: 0, ours: false, door: d, held: 0 };
      return;
    }
  }

  private visit(w: Walker, e: NonNullable<Walker['errand']>, dt: number, time: number, you?: Spot): void {
    const to = e.way[e.at];
    if (!to) {
      w.errand = null;
      if (e.ours) this.arrive(w, w.s, time, true);
      return;
    }
    const [dx, dz] = [to.x - w.x, to.z - w.z];
    const dist = Math.hypot(dx, dz);
    let speed = Math.min(1.3, w.pace);
    let heading = dist > 0.05 ? Math.atan2(dx, dz) : w.yaw;
    if (e.stay > 0) {
      e.stay -= dt;
      speed = 0;
      heading = to.yaw ?? w.yaw;
      if (e.stay <= 0) e.at++;
    } else if (dist < 0.14) {
      if (to.door && !this.shop?.doorOpen()) speed = 0;
      else if (to.wait) e.stay = to.wait;
      else e.at++;
    }
    // somebody stands in the way: wait a little, then squeeze past
    if (you && dist > 0.01 && e.stay <= 0) {
      const [ux, uz] = [dx / dist, dz / dist];
      const ahead = (you.x - w.x) * ux + (you.z - w.z) * uz;
      const aside = Math.abs((you.x - w.x) * uz - (you.z - w.z) * ux);
      const blocked = ahead > 0 && ahead < 1 && aside < 0.5;
      e.held = blocked ? e.held + dt : Math.max(0, e.held - 0.5 * dt);
      if (blocked && e.held < 3) speed = 0;
    }
    w.v += (speed - w.v) * (1 - Math.exp(-6 * dt));
    if (dist > 1e-3 && e.stay <= 0) {
      const step = Math.min(w.v * dt, dist);
      w.x += (dx / dist) * step;
      w.z += (dz / dist) * step;
    }
    const turn = Math.atan2(Math.sin(heading - w.yaw), Math.cos(heading - w.yaw));
    w.yaw += turn * (1 - Math.exp(-7 * dt));
  }

  private goal = new Map<Walker, NodeId>();

  private mayCross(a: NodeId, b: NodeId, road: Road, time: number): boolean {
    const [A, B] = [spot(a), spot(b)];
    return redLeft(road, time) > Math.hypot(B.x - A.x, B.z - A.z) / CROSSING_SPEED + 0.6;
  }

  private arrive(w: Walker, length: number, time: number, visited = false): void {
    const { shop } = this;
    if (shop && w.to === 's5' && !visited && shop.working() && this.walkers.filter((o) => o.errand?.ours).length < MOST_VISITORS && this.random() < 0.6) {
      const tour = shop.tour(this.random);
      if (tour.length) {
        const door: Stop = { x: shop.x, z: shop.z + 1, door: true };
        w.s = length;
        w.errand = { way: [door, ...tour, { x: shop.x, z: shop.z - 0.9, door: true }, door, { ...spot('s5') }], at: 0, stay: 0, ours: true, held: 0 };
        return;
      }
    }
    const ways = NEXT.get(w.to)!;
    const onward = ways.filter((e) => e.to !== w.from);
    const next = onward.length ? onward[Math.floor(this.random() * onward.length)] : ways[0];
    if (next.road && !this.mayCross(w.to, next.to, next.road, time)) {
      w.s = length;
      w.waits = true;
      this.goal.set(w, next.to);
      return;
    }
    this.turnTo(w, next.to, next.road);
  }

  private turnTo(w: Walker, to: NodeId, road?: Road): void {
    w.from = w.to;
    w.to = to;
    w.road = road;
    w.s = 0;
    this.goal.delete(w);
  }
}
