import { MockPosProvider } from '../../src/integrations/mockPosProvider';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildStoreLayoutData } from '../../src/r3f/StoreLayoutData';
import type { ShopData } from '../../src/scene/assets';
import { shopMinutes, shopStatus, statusAt } from '../../src/core/workHours';
import { CITY_PLACES, Crowd, MOST_WALKERS, NODES, onRoad, PATHS, SIDE, streetRoute } from '../../src/world/city';
import { onTownRoad, RingTraffic } from '../../src/world/district';
import { customerTour } from '../../src/world/tour';
import { LANES, lampsAt, redLeft, roadsAt, Traffic } from '../../src/world/traffic';

const catalog = await new MockPosProvider().getCatalog();
const shop = JSON.parse(fs.readFileSync('public/assets/shop.json', 'utf8')) as ShopData;
const SIZES = shop.street.cars;

interface Box {
  x: number;
  z: number;
  yaw: number;
  l: number;
  w: number;
}
/** Gap between two cars along the best of their own directions; negative when they overlap */
function apart(a: Box, b: Box): number {
  let gap = -Infinity;
  for (const q of [a, b]) {
    for (const t of [q.yaw, q.yaw + Math.PI / 2]) {
      const [nx, nz] = [Math.cos(t), -Math.sin(t)];
      const reach = (o: Box) => o.l * Math.abs(Math.cos(o.yaw) * nx - Math.sin(o.yaw) * nz) + o.w * Math.abs(Math.sin(o.yaw) * nx + Math.cos(o.yaw) * nz);
      gap = Math.max(gap, Math.abs((a.x - b.x) * nx + (a.z - b.z) * nz) - reach(a) - reach(b));
    }
  }
  return gap;
}

describe('working hours', () => {
  it('is open from 08:00 to 22:00 and says when it opens', () => {
    expect([7 * 60 + 59, 8 * 60, 21 * 60 + 59, 22 * 60].map((m) => statusAt(m).open)).toEqual([false, true, true, false]);
    expect(statusAt(5 * 60).note).toBe('Bugun 08:00 da ochiladi');
    expect(statusAt(23 * 60).note).toBe('Ertaga 08:00 da ochiladi');
  });
  it('uses Tashkent time wherever the shopper is', () => {
    expect(shopMinutes(new Date('2026-12-16T19:30:00Z'))).toBe(30);
  });
  it('can be fixed in the address for a demonstration', () => {
    const night = new Date('2026-12-16T19:30:00Z');
    expect(shopStatus('', night).open).toBe(false);
    expect(shopStatus('?ochiq', night).open).toBe(true);
    expect(shopStatus('?test&soat=23:30', night).open).toBe(false);
  });
});

describe('traffic', () => {
  it('never shows green to both roads', () => {
    for (let t = 0; t < 60; t += 0.1) {
      const { m, c, a, b } = lampsAt(t);
      expect(m === 'r' || c === 'r').toBe(true);
      expect(a === 'r' || b === 'r').toBe(true);
    }
  });

  it('cars stop at red, never touch each other and keep moving', { timeout: 30_000 }, () => {
    const traffic = new Traffic(SIZES);
    let crossed = 0;
    let turns = 0;
    let stood = 0;
    for (let i = 0; i < 30 * 600; i++) {
      const before = traffic.cars.map((c) => ({ lane: c.lane, gate: c.gate, at: c.s + c.length / 2 }));
      traffic.step(1 / 30);
      const lamps = traffic.lamps;
      traffic.cars.forEach((c, k) => {
        const l = LANES[c.lane].gates[c.gate];
        if (!l) return;
        const front = c.s + c.length / 2;
        const line = l.stop + 0.1; // a car may stand a few centimetres over it
        if (before[k].lane === c.lane && before[k].gate === c.gate && before[k].at < line && front >= line && front - before[k].at < 2) {
          crossed++;
          expect(lamps[l.road]).not.toBe('r');
        }
        if (c.v < 0.05) stood++;
      });
      LANES.forEach((_, n) => {
        const row = traffic.cars.filter((c) => c.lane === n).sort((a, b) => b.s - a.s);
        for (let k = 1; k < row.length; k++) {
          expect(row[k - 1].s - row[k].s - (row[k - 1].length + row[k].length) / 2).toBeGreaterThan(0.5);
        }
      });
      // no car ever touches another one, whichever way they turn
      const at = traffic.cars.map((c) => ({ ...traffic.place(c), l: c.length / 2, w: c.width / 2 }));
      at.forEach((a, n) => {
        for (const b of at.slice(n + 1)) if (Math.hypot(a.x - b.x, a.z - b.z) < 11) expect(apart(a, b)).toBeGreaterThan(0);
      });
      traffic.cars.forEach((c, k) => {
        if (before[k].lane !== c.lane && c.s > 0) turns++;
        // nobody drives over the pavement on the corner
        if (c.turn !== 1) return;
        const p = traffic.place(c);
        for (const [cx, cz] of [11.8, 19.4, 55, 69.4].flatMap((x) => [[x, 20.2], [x, 27.8]])) {
          const [dx, dz] = [cx - p.x, cz - p.z];
          const along = Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw));
          const aside = Math.abs(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw));
          expect(Math.max(along - c.length / 2, aside - c.width / 2)).toBeGreaterThan(-0.14);
        }
      });
    }
    expect(turns).toBeGreaterThan(60);
    expect(crossed).toBeGreaterThan(100);
    expect(stood).toBeGreaterThan(1000);
  });

  it('says how long the red light still burns', () => {
    for (const road of ['m', 'c', 'a', 'b'] as const) {
      for (let t = 0; t < 60; t += 0.37) {
        const left = redLeft(road, t);
        expect(left > 0).toBe(lampsAt(t)[road] === 'r');
        if (left > 0.02) expect(lampsAt(t + left - 0.01)[road]).toBe('r');
        if (left > 0) expect(lampsAt(t + left + 0.01)[road]).not.toBe('r');
      }
    }
  });

  it('the bus stops at its stop, and everybody brakes for a person on the road', () => {
    const traffic = new Traffic(SIZES);
    const bus = traffic.cars.find((c) => c.model === 'avtobus')!;
    let stood = 0;
    for (let i = 0; i < 30 * 120; i++) {
      traffic.step(1 / 30);
      if (bus.v < 0.05 && Math.abs(traffic.place(bus).x + 21.5) < 1) stood += 1 / 30;
    }
    expect(stood).toBeGreaterThan(6);
    const you = { x: -10, z: 22.1 };
    // whoever is already too near to brake passes first
    for (let i = 0; i < 30 * 90; i++) {
      traffic.step(1 / 30, i > 90 ? [you] : []);
      if (i < 300) continue;
      for (const c of traffic.cars.filter((q) => q.lane === 1)) {
        const p = traffic.place(c);
        if (p.x > you.x) expect(p.x - c.length / 2 - you.x).toBeGreaterThan(0.5);
      }
    }
  });
});

describe('people in the street', () => {
  it('walk all the time, and are on a road only while its cars have red', { timeout: 30_000 }, () => {
    const traffic = new Traffic(SIZES);
    const crowd = new Crowd(MOST_WALKERS);
    const far = crowd.walkers.map(() => 0);
    let crossings = 0;
    for (let i = 0; i < 30 * 400; i++) {
      const before = crowd.walkers.map((w) => [w.x, w.z]);
      traffic.step(1 / 30, crowd.onRoad());
      crowd.step(1 / 30, traffic.time);
      crowd.walkers.forEach((w, k) => {
        const step = Math.hypot(w.x - before[k][0], w.z - before[k][1]);
        expect(step).toBeLessThan(0.12);
        far[k] += step;
        if (onRoad(w.x, w.z)) {
          crossings++;
          // the winding roads have no lights: there the cars wait for people
          if (!onTownRoad(w.x, w.z)) expect(roadsAt(w.x, w.z).map((r) => traffic.lamps[r])).toEqual(['r']);
        }
      });
    }
    expect(crossings).toBeGreaterThan(500);
    expect(Math.min(...far)).toBeGreaterThan(150);
  });

  it('cross the winding road safely: its cars wait, and drive on afterwards', { timeout: 30_000 }, () => {
    const ring = new RingTraffic(SIZES);
    const crowd = new Crowd(MOST_WALKERS);
    let least = Infinity;
    let crossed = 0;
    for (let i = 0; i < 30 * 600; i++) {
      ring.step(1 / 30, crowd.walkers);
      crowd.step(1 / 30, i / 30);
      const people = crowd.walkers.filter((w) => onTownRoad(w.x, w.z));
      crossed += people.length;
      const boxes = ring.cars.map((c) => ({ ...ring.place(c), l: c.length / 2, w: c.width / 2, v: c.v }));
      boxes.forEach((a, k) => {
        for (const b of boxes.slice(k + 1)) expect(apart(a, b)).toBeGreaterThan(0.2);
        if (a.v > 0.3) for (const w of people) least = Math.min(least, apart(a, { ...w, l: 0.2, w: 0.2 }));
      });
    }
    expect(crossed).toBeGreaterThan(300);
    expect(least).toBeGreaterThan(0.15);
    expect(Math.min(...ring.cars.map((c) => c.driven))).toBeGreaterThan(1500);
  });

  it('every place can be reached on foot from every other', () => {
    for (const a of CITY_PLACES) {
      expect(NODES[a.node]).toBeDefined();
      for (const b of CITY_PLACES) {
        const way = streetRoute(a, b);
        expect(way.at(-1)).toMatchObject({ x: b.x, z: b.z });
        let length = 0;
        way.forEach((p, i) => i && (length += Math.hypot(p.x - way[i - 1].x, p.z - way[i - 1].z)));
        expect(length).toBeLessThan(430);
      }
    }
  });

  it('no footpath leads through a tree, a wall or a bench', () => {
    const { collision } = buildStoreLayoutData([], shop);
    const [x0, x1, z0, z1] = shop.street.limit;
    const bad: string[] = [];
    for (const [a, b] of PATHS) {
      const [A, B] = [NODES[a], NODES[b]];
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const [dx, dz] = [(B[0] - A[0]) / len, (B[1] - A[1]) / len];
      for (let s = 0; s <= len; s += 0.25) {
        for (const off of [-SIDE[1], 0, SIDE[1]]) {
          const [x, z] = [A[0] + dx * s - dz * off, A[1] + dz * s + dx * off];
          if (x < x0 + 1 || x > x1 - 1 || z < z0 + 1 || z > z1 - 1) continue;
          // the streets go on behind the end of the map
          if (shop.street.closed.some(([a0, a1, b0, b1]) => x > a0 - 1 && x < a1 + 1 && z > b0 - 1 && z < b1 + 1)) continue;
          if (!collision.free(x, z, 0.3)) bad.push(`${a}-${b} ${x.toFixed(1)},${z.toFixed(1)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('customers', () => {
  const layout = buildStoreLayoutData(catalog, shop);

  it('go into shops and come out again, and ours never lets them through a shelf', { timeout: 60_000 }, () => {
    let open = false;
    const crowd = new Crowd(MOST_WALKERS, {
      x: shop.entrance.x,
      z: shop.entrance.z,
      working: () => true,
      doorOpen: () => open,
      tour: (random) => customerTour(layout.collision, layout.items, shop.entrance, random)
    });
    let [ours, others, done, stuck] = [0, 0, 0, 0];
    const busy = new Set<object>();
    for (let i = 0; i < 20 * 900; i++) {
      open = crowd.atOurDoor(1.9).length > 0;
      crowd.step(0.05, i * 0.05);
      for (const w of crowd.walkers) {
        if (w.errand && !busy.has(w)) {
          busy.add(w);
          if (w.errand.ours) ours++;
          else others++;
        } else if (!w.errand && busy.delete(w)) done++;
        if (w.errand?.ours && w.z < shop.entrance.z - 0.8 && !layout.collision.free(w.x, w.z, 0.2)) stuck++;
      }
      expect(crowd.walkers.filter((w) => w.errand?.ours).length).toBeLessThanOrEqual(2);
    }
    expect(stuck).toBe(0);
    expect(ours).toBeGreaterThan(2);
    expect(others).toBeGreaterThan(10);
    expect(done).toBeGreaterThan(ours + others - 12);
  });
});

describe('vehicle physics: handbrake drift & 4-wheel curb suspension', () => {
  it('slides sideways and locks rear wheels when handbrake is pulled during a turn', () => {
    const layout = buildStoreLayoutData([], shop);
    const car = layout.garage.cars.find((c) => c.model === 'bmw_f90') ?? layout.garage.cars[0];
    // Place on open straight asphalt (main road z = 24, facing +x)
    car.x = -40;
    car.z = 24;
    car.yaw = 0;
    layout.garage.enter(car);

    // Accelerate straight for 2.2s
    for (let i = 0; i < 132; i++) {
      layout.garage.drive(1 / 60, { gas: 1, wheel: 0, handbrake: false }, []);
    }
    expect(car.v).toBeGreaterThan(10);

    // Pull handbrake while turning left (no gas -> rear wheels lock & car kicks into a drift!)
    const rearBefore = car.rearDriven;
    const frontBefore = car.driven;
    let maxLat = 0;
    let maxDrift = 0;
    for (let i = 0; i < 45; i++) {
      layout.garage.drive(1 / 60, { gas: 0, wheel: -1, handbrake: true }, []);
      maxLat = Math.max(maxLat, Math.abs(car.vLat));
      maxDrift = Math.max(maxDrift, car.drift);
    }

    expect(maxLat).toBeGreaterThan(2.0);
    expect(maxDrift).toBeGreaterThan(0.35);
    // Rear wheels stay locked while front wheels continue rolling!
    expect(Math.abs(car.rearDriven - rearBefore)).toBeLessThan(0.05);
    expect(car.driven - frontBefore).toBeGreaterThan(2.0);
  });

  it('reacts per-wheel with chassis tilt and bump when climbing a curb (bordyur)', () => {
    const layout = buildStoreLayoutData([], shop);
    const car = layout.garage.cars[0];
    // Start on road (z = 27.1, road ends at z = 27.8) angled toward pavement curb (+z)
    car.x = -40;
    car.z = 26.8;
    car.yaw = -0.45; // pointing slightly toward +z curb
    layout.garage.enter(car);

    let maxBump = 0;
    let maxRoll = 0;
    let maxPitch = 0;
    let maxWheelSpread = 0;

    for (let i = 0; i < 90; i++) {
      layout.garage.drive(1 / 60, { gas: 0.7, wheel: 0, handbrake: false }, []);
      maxBump = Math.max(maxBump, car.curbBump);
      maxRoll = Math.max(maxRoll, Math.abs(car.roll));
      maxPitch = Math.max(maxPitch, Math.abs(car.pitch));
      const spread = Math.max(...car.wheelGround) - Math.min(...car.wheelGround);
      maxWheelSpread = Math.max(maxWheelSpread, spread);
    }

    expect(maxBump).toBeGreaterThan(0.25);
    expect(maxRoll).toBeGreaterThan(0.02);
    expect(maxPitch).toBeGreaterThan(0.01);
    expect(maxWheelSpread).toBeGreaterThan(0.05);
  });

  it('shifts through gears, collides with moving traffic cars and swaps BMW models cleanly', () => {
    const layout = buildStoreLayoutData([], shop);
    const car = layout.garage.cars[0];
    layout.garage.swapCar('bmw_e30', 'henna', car);
    expect(car.model).toBe('bmw_e30');
    expect(car.color).toBe('henna');

    car.x = -50;
    car.z = 24;
    car.yaw = 0;
    layout.garage.enter(car);

    // Accelerate through gears
    for (let i = 0; i < 160; i++) {
      layout.garage.drive(1 / 60, { gas: 1, wheel: 0, handbrake: false }, [], false);
    }
    expect(Number(car.gear)).toBeGreaterThanOrEqual(3);
    expect(car.rpm).toBeGreaterThan(0.3);

    // Put a traffic car cleanly ahead -> drive into it and verify real car-to-car collision & impact
    layout.garage.trafficObstacles = [{ x: car.x + 6.5, z: car.z, yaw: 0, length: 4.8, width: 1.9 }];
    let maxCrash = 0;
    for (let i = 0; i < 30; i++) {
      layout.garage.drive(1 / 60, { gas: 1, wheel: 0, handbrake: false }, [], false);
      maxCrash = Math.max(maxCrash, car.crashImpact);
    }
    expect(maxCrash).toBeGreaterThan(0.2);

    // Braking lights up brake lamps; reversing switches to R
    layout.garage.trafficObstacles = [];
    for (let i = 0; i < 60; i++) {
      layout.garage.drive(1 / 60, { gas: -1, wheel: 0, handbrake: false }, [], false);
    }
    expect(car.reversing).toBe(true);
    expect(car.gear).toBe('R');
  });
});
