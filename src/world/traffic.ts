/** Cars on the two crossroads beside the shop. They keep their distance, stop at the red light and turn left or right. */

export type Lamp = 'g' | 'y' | 'r';
export const CAR_MODELS = ['mercedes', 'sport', 'poyga', 'kupe', 'elektro', 'krossover', 'a_class', 'c_class', 'e_class', 's_class', 'g_class', 'glc', 'gle', 'gls', 'amg', 'eqs', 'bmw_e30', 'bmw_e34', 'bmw_e38', 'bmw_e39', 'bmw_e46', 'bmw_e60', 'bmw_f90', 'bmw_g82', 'bmw_x5', 'bmw_x6', 'furgon', 'samosval', 'avtobus'] as const;
export type CarModel = (typeof CAR_MODELS)[number];
/** m and c: main road and small road at the near crossing; a and b: main road and wide road at the far one */
export type Road = 'm' | 'c' | 'a' | 'b';

/** [seconds, main road, other road] */
const PHASES: Array<[number, Lamp, Lamp]> = [
  [11, 'g', 'r'],
  [2.2, 'y', 'r'],
  [1.4, 'r', 'r'],
  [8, 'r', 'g'],
  [2.2, 'r', 'y'],
  [1.4, 'r', 'r']
];
const CYCLE = PHASES.reduce((s, p) => s + p[0], 0);

/** Numbers match the roads in blender/street.py */
const MAIN = [20.2, 27.8];
interface Junction {
  main: Road;
  side: Road;
  /** x of the edges of the other road */
  x: [number, number];
  /** Its lights run this many seconds ahead */
  ahead: number;
}
const JUNCTIONS: Junction[] = [
  { main: 'm', side: 'c', x: [11.8, 19.4], ahead: 0 },
  { main: 'a', side: 'b', x: [55, 69.4], ahead: 10 }
];

/** Which roads a spot lies on: both inside a crossing */
export function roadsAt(x: number, z: number): Road[] {
  const j = JUNCTIONS.findIndex((q) => x > q.x[0] && x < q.x[1]);
  if (z > MAIN[0] && z < MAIN[1]) return j < 0 ? [x < 37 ? 'm' : 'a'] : [JUNCTIONS[j].main, JUNCTIONS[j].side];
  return j < 0 ? [] : [JUNCTIONS[j].side];
}

function phase(time: number): { i: number; t: number } {
  let t = time % CYCLE;
  let i = 0;
  while (t >= PHASES[i][0]) t -= PHASES[i++][0];
  return { i, t };
}

export function lampsAt(time: number): Record<Road, Lamp> {
  const out = {} as Record<Road, Lamp>;
  for (const j of JUNCTIONS) {
    const p = PHASES[phase(time + j.ahead).i];
    out[j.main] = p[1];
    out[j.side] = p[2];
  }
  return out;
}

/** Seconds the road still has red; 0 when it has not */
export function redLeft(road: Road, time: number): number {
  const j = JUNCTIONS.find((q) => q.main === road || q.side === road)!;
  const k = road === j.main ? 1 : 2;
  let { i, t } = phase(time + j.ahead);
  let left = -t;
  for (; PHASES[i % PHASES.length][k] === 'r'; i++) left += PHASES[i % PHASES.length][0];
  return Math.max(left, 0);
}

/** A crossing on the way of a lane, in metres from its start */
interface Gate {
  junction: number;
  road: Road;
  stop: number;
  /** Edges of the square where the roads meet */
  enter: number;
  leave: number;
}

interface Lane {
  axis: 'x' | 'z';
  dir: 1 | -1;
  /** The other coordinate */
  at: number;
  from: number;
  length: number;
  gates: Gate[];
  /** Where cars may turn to: on the wide road each lane has its own way */
  turns: Array<-1 | 1>;
  /** Where the bus lets people out */
  bus?: number;
}

const FAR = 158;
const STOP_BEFORE = 3.3;
function lane(axis: 'x' | 'z', dir: 1 | -1, at: number, junctions: number[], turns: Array<-1 | 1>): Lane {
  const from = -dir * FAR;
  const gates = junctions.map((junction): Gate => {
    const j = JUNCTIONS[junction];
    const [a, b] = axis === 'x' ? j.x : MAIN;
    const enter = ((dir > 0 ? a : b) - from) * dir;
    return { junction, road: axis === 'x' ? j.main : j.side, stop: enter - STOP_BEFORE, enter, leave: enter + b - a };
  });
  return { axis, dir, at, from, length: 2 * FAR, gates, turns };
}

/** People drive on the right. */
export const LANES: Lane[] = [
  lane('x', 1, 25.85, [0, 1], [-1, 1]),
  { ...lane('x', -1, 22.1, [1, 0], [-1, 1]), bus: FAR + 21.5 },
  lane('z', 1, 13.7, [0], [-1, 1]),
  lane('z', -1, 17.5, [0], [-1, 1]),
  // the wide road: the outer lanes turn right, the inner ones left
  lane('z', 1, 56.8, [1], [1]),
  lane('z', 1, 60.4, [1], [-1]),
  lane('z', -1, 67.6, [1], [1]),
  lane('z', -1, 64.0, [1], [-1])
];
const BUS_WAITS = 8;

/** A quarter circle from one lane to another */
interface Bend {
  to: number;
  /** Number of the crossing on the new lane */
  gate: number;
  radius: number;
  /** Where it begins, metres on the old lane */
  start: number;
  arc: number;
  /** Where it ends, metres on the new lane */
  end: number;
  speed: number;
}
const metres = (l: Lane, p: number): number => (p - l.from) * l.dir;
function bend(from: number, gate: number, side: -1 | 1): Bend {
  const l = LANES[from];
  const { junction } = l.gates[gate];
  // to the right of +x lies +z, to the right of +z lies -x
  const dir = l.axis === 'x' ? l.dir * side : -l.dir * side;
  const to = LANES.map((q, i) => ({ q, i }))
    .filter(({ q }) => q.axis !== l.axis && q.dir === dir && q.gates.some((g) => g.junction === junction))
    .sort((a, b) => metres(l, a.q.at) - metres(l, b.q.at))[0].i;
  // a wide road leaves more room, and the turn must end outside the crossing
  const radius = side > 0 ? 3.45 : junction === 1 && l.axis === 'z' ? 8.5 : 6;
  return {
    to,
    gate: LANES[to].gates.findIndex((g) => g.junction === junction),
    radius,
    start: metres(l, LANES[to].at) - radius,
    arc: (radius * Math.PI) / 2,
    end: metres(LANES[to], l.at) + radius,
    speed: side < 0 ? 5 : 3.8
  };
}
/** [lane][crossing on that lane][side] */
const BENDS = LANES.map((l, i) => l.gates.map((_, g) => ({ [-1]: bend(i, g, -1), [1]: bend(i, g, 1) })));
/** An oncoming car nearer than this to its stop line goes first */
const GIVE_WAY = 34;
/** Seconds of green after which a car that could not turn left drives straight on */
const PATIENCE = 14;

export interface TrafficCar {
  model: CarModel;
  color: string;
  lane: number;
  /** Middle of the car, metres from the start of its lane */
  s: number;
  v: number;
  length: number;
  width: number;
  /** Which crossing of the lane comes next, or is being crossed */
  gate: number;
  /** Seconds the bus has stood at its stop on this round */
  stood: number;
  /** What it does at that crossing: -1 left, 1 right */
  turn: -1 | 0 | 1;
  /** Seconds of green it has waited to turn left */
  waited: number;
  /** Has taken the crossing for its turn to the left */
  goes: boolean;
  /** Metres driven, for the wheels */
  driven: number;
}

const FLEET: Array<[number, number, CarModel, string]> = [
  [0, 20, 'samosval', 'sariq'],
  [0, 60, 'glc', 'oq'],
  [0, 92, 'poyga', 'limon'],
  [0, 150, 'e_class', 'poltat'],
  [0, 236, 'furgon', 'oq'],
  [0, 270, 'bmw_e30', 'henna'],
  [1, 20, 'gle', 'qora'],
  [1, 55, 'bmw_e38', 'orient'],
  [1, 112, 'avtobus', 'bus'],
  [1, 160, 'sport', 'sariq'],
  [1, 214, 'furgon', 'kok'],
  [1, 268, 'c_class', 'kok'],
  [2, 40, 'a_class', 'bordo'],
  [2, 110, 'bmw_e39', 'kumushrang'],
  [2, 196, 'furgon', 'oq'],
  [3, 20, 's_class', 'kumush'],
  [3, 68, 'krossover', 'bordo'],
  [3, 226, 'g_class', 'qora'],
  [4, 70, 'mercedes', 'kumush'],
  [4, 130, 'samosval', 'oq'],
  [4, 240, 'bmw_e46', 'laguna'],
  [5, 50, 'amg', 'sariq'],
  [5, 150, 'eqs', 'oq'],
  [6, 52, 'bmw_e60', 'grafit'],
  [6, 92, 'furgon', 'kumush'],
  [6, 230, 'gls', 'titan'],
  [7, 90, 'kupe', 'apelsin'],
  [7, 215, 'bmw_e34', 'gagat']
];
const TOP_SPEED = 8.5;
const BRAKE = 2.8;
const SPACE = 1.8;

export class Traffic {
  readonly cars: TrafficCar[];
  time = 0;
  private seed = 11;

  constructor(sizes: Record<CarModel, { length: number; width: number }>) {
    this.cars = FLEET.map(([l, s, model, color]) => {
      const car: TrafficCar = {
        lane: l,
        s,
        model,
        color,
        v: TOP_SPEED,
        gate: 0,
        stood: 0,
        turn: 0,
        waited: 0,
        goes: false,
        driven: 0,
        length: sizes[model].length,
        width: sizes[model].width
      };
      const { gates } = LANES[l];
      while (car.gate < gates.length && s - car.length / 2 > gates[car.gate].leave) car.gate++;
      if (gates[car.gate] && s < gates[car.gate].stop - 30) this.choose(car);
      return car;
    });
  }

  get lamps(): Record<Road, Lamp> {
    return lampsAt(this.time);
  }

  /** Left, right or straight on at the next crossing */
  private choose(car: TrafficCar): void {
    car.waited = 0;
    car.goes = false;
    this.seed = (this.seed * 16807) % 2147483647;
    const r = this.seed / 2147483647;
    const { gates, turns } = LANES[car.lane];
    car.turn = 0;
    if (!gates[car.gate] || car.model === 'avtobus') return;
    if (turns.includes(-1) && r < 0.28) car.turn = -1;
    // a lorry would cut the kerb to the right
    else if (turns.includes(1) && r > 0.7 && car.model !== 'furgon' && car.model !== 'samosval') car.turn = 1;
  }

  /** people: those who may stand on the road; cars stop for them */
  step(dt: number, people: ReadonlyArray<{ x: number; z: number }> = []): void {
    this.time += dt;
    const lamps = this.lamps;
    const busy = new Set<Road>();
    for (const c of this.cars) {
      const g = LANES[c.lane].gates[c.gate];
      if (g && c.s + c.length / 2 > g.enter) busy.add(g.road);
    }
    LANES.forEach((l, i) => {
      const row = this.cars.filter((c) => c.lane === i).sort((a, b) => b.s - a.s);
      row.forEach((car, k) => {
        const front = car.s + car.length / 2;
        const gate: Gate | undefined = l.gates[car.gate];
        const b = car.turn ? BENDS[i][car.gate][car.turn] : null;
        let room = k > 0 ? row[k - 1].s - row[k - 1].length / 2 - front - SPACE : Infinity;
        const toLine = gate ? gate.stop - front : -Infinity;
        if (gate && toLine > -0.2) {
          const left = car.turn === -1;
          const { main, side } = JUNCTIONS[gate.junction];
          const free =
            lamps[gate.road] === 'g' &&
            !busy.has(gate.road === main ? side : main) &&
            (car.goes || !this.oncoming(l, gate.junction, left)) &&
            (toLine > 25 || this.roomBehind(car, b));
          if (left) {
            car.goes = free && toLine < 8;
            if (toLine < 3 && car.v < 0.5 && lamps[gate.road] === 'g') car.waited += dt;
            if (car.waited > PATIENCE) {
              car.turn = 0;
              car.goes = false;
            }
          }
          const needed = (car.v * car.v) / (2 * Math.max(toLine, 0.05));
          // too close to stop gently when the yellow comes: drive on
          if (!free && (car.v < 0.5 || needed < 2 * BRAKE)) room = Math.min(room, toLine);
        }
        if (car.model === 'avtobus' && l.bus && car.stood < BUS_WAITS) {
          const toStop = l.bus - car.s;
          if (toStop > -1) room = Math.min(room, Math.max(toStop, 0));
          if (toStop < 0.3 && car.v < 0.1) car.stood += dt;
        }
        for (const p of people) {
          const along = b && toLine < 14 ? this.alongBend(car, p) : metres(l, l.axis === 'x' ? p.x : p.z) - front;
          const aside = b && toLine < 14 ? 0 : Math.abs((l.axis === 'x' ? p.z : p.x) - l.at);
          if (aside < car.width / 2 + 0.7 && along > -0.6 && along < 30) room = Math.min(room, along - 1.6);
        }
        let top = TOP_SPEED;
        if (b) {
          top = Math.sqrt(b.speed * b.speed + 2 * BRAKE * Math.max(0, b.start - front));
          // whoever already drives on the new road
          const there = b.end + front - b.start - b.arc;
          for (const o of this.cars) {
            if (o.lane === b.to && o.s > b.end - 1) room = Math.min(room, o.s - o.length / 2 - there - SPACE);
          }
        }
        const wish = Math.min(top, TOP_SPEED, Math.sqrt(2 * BRAKE * Math.max(room, 0)));
        car.v = wish < car.v ? Math.max(wish, car.v - 8 * dt) : Math.min(wish, car.v + 2.2 * dt);
        car.s += car.v * dt;
        car.driven += car.v * dt;

        const tail = car.s - car.length / 2;
        if (b) {
          const g = LANES[b.to].gates[b.gate];
          if (tail > b.start + b.arc + Math.max(0, g.leave - b.end)) {
            car.s += b.end - b.start - b.arc;
            car.lane = b.to;
            car.gate = b.gate + 1;
            this.choose(car);
          }
        } else if (gate && tail > gate.leave) {
          car.gate++;
          this.choose(car);
        }
      });
      const first = row[0];
      if (first && first.lane === i && first.s > l.length) {
        // comes back at a far end behind the last one, on the road that has lost most cars to the others
        const lack = (n: number) => FLEET.filter(([at]) => at === n).length - this.cars.filter((c) => c.lane === n).length;
        const to = first.model === 'avtobus' ? i : LANES.reduce((best, _, n) => (lack(n) > lack(best) ? n : best), i);
        const last = Math.min(Infinity, ...this.cars.filter((c) => c !== first && c.lane === to).map((c) => c.s));
        first.lane = to;
        first.s = Math.min(0, last - 18);
        first.stood = 0;
        first.gate = 0;
        this.choose(first);
      }
    });
  }

  /** Those who go straight on and those who turn left let each other pass */
  private oncoming(l: Lane, junction: number, left: boolean): boolean {
    return this.cars.some((c) => {
      const q = LANES[c.lane];
      const g = q.gates[c.gate];
      if (!g || q.axis !== l.axis || q.dir === l.dir || g.junction !== junction) return false;
      const toLine = g.stop - (c.s + c.length / 2);
      const onIt = c.goes || toLine < -0.2;
      if (!left) return c.turn === -1 && onIt;
      return onIt || (c.turn !== -1 && toLine < GIVE_WAY);
    });
  }

  /** Between the two crossings only so many cars find room: nobody enters a crossing who would have to stop on it. */
  private roomBehind(car: TrafficCar, b: Bend | null): boolean {
    const to = b ? b.to : car.lane;
    const at = b ? b.gate : car.gate;
    const next = LANES[to].gates[at + 1];
    if (!next) return true;
    let used = car.length + SPACE;
    for (const c of this.cars) {
      if (c === car) continue;
      const q = LANES[c.lane];
      if (c.lane === to && c.gate === at + 1 && c.s + c.length / 2 < next.stop + 0.3) used += c.length + SPACE;
      // on the crossing already, and on its way there
      const g = q.gates[c.gate];
      if (!g || g.junction !== next.junction - Math.sign(next.junction - LANES[to].gates[at].junction) || c.s + c.length / 2 < g.stop + 0.2) continue;
      const goal = c.turn ? BENDS[c.lane][c.gate][c.turn].to : c.lane;
      if (goal === to) used += c.length + SPACE;
    }
    return used < next.stop - LANES[to].gates[at].leave;
  }

  /** Metres from the front of a turning car to a person on its way; Infinity when they are not on it */
  private alongBend(car: TrafficCar, p: { x: number; z: number }): number {
    const front = car.s + car.length / 2;
    for (let u = -0.6; u < 14; u += 0.4) {
      const q = this.point(car, front + u);
      if (Math.hypot(q.x - p.x, q.z - p.z) < car.width / 2 + 0.75) return u;
    }
    return Infinity;
  }

  /** Point of the way of a car, u metres from the start of its lane */
  private point(car: TrafficCar, u: number): { x: number; z: number } {
    const l = LANES[car.lane];
    const b = car.turn ? BENDS[car.lane][car.gate][car.turn] : null;
    const on = (q: Lane, at: number) => (q.axis === 'x' ? { x: q.from + q.dir * at, z: q.at } : { x: q.at, z: q.from + q.dir * at });
    if (!b || u <= b.start) return on(l, u);
    const to = LANES[b.to];
    if (u >= b.start + b.arc) return on(to, b.end + u - b.start - b.arc);
    const a = (u - b.start) / b.radius;
    const p = on(l, b.start + b.radius * Math.sin(a));
    const side = b.radius * (1 - Math.cos(a)) * to.dir;
    return l.axis === 'x' ? { x: p.x, z: p.z + side } : { x: p.x + side, z: p.z };
  }

  /** x, z and turn of a car (0 looks to +x); both axles follow the way. steer: turn of the front wheels */
  place(car: TrafficCar): { x: number; z: number; yaw: number; steer: number } {
    const half = car.length * 0.29;
    const a = this.point(car, car.s + half);
    const b = this.point(car, car.s - half);
    const yaw = Math.atan2(b.z - a.z, a.x - b.x);
    let steer = 0;
    if (car.turn) {
      const c = this.point(car, car.s + half + 0.3);
      const way = Math.atan2(a.z - c.z, c.x - a.x) - yaw;
      steer = Math.atan2(Math.sin(way), Math.cos(way));
    }
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw, steer };
  }

  /** Which indicator blinks now */
  blinks(car: TrafficCar): -1 | 0 | 1 {
    return car.turn && car.s > LANES[car.lane].gates[car.gate].stop - 30 && this.time % 0.8 < 0.42 ? car.turn : 0;
  }
}
