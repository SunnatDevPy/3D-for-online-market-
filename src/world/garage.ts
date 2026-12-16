import { onRoad, type Spot } from './city';
import type { AABB2D, CollisionWorld } from './CollisionWorld';
import type { CarModel } from './traffic';

export interface CarSize {
  length: number;
  width: number;
  axles: number[];
  wheel?: number;
  tyre?: number;
  track?: number;
}

/** A car of the car park. The shopper can sit in any of them. */
export interface OwnCar {
  model: CarModel;
  color: string;
  x: number;
  z: number;
  /** 0 looks to +x, as everywhere with cars */
  yaw: number;
  /** Height of the chassis ground plane under it (spring-damped) */
  y: number;
  /** Vertical suspension velocity (m/s) */
  vy: number;
  /** Chassis pitch in radians (+ = nose up, e.g. climbing curb / launch squat; - = braking dive) */
  pitch: number;
  vpitch: number;
  /** Chassis roll in radians (+ = right side down / left side up) */
  roll: number;
  vroll: number;
  /** World velocity vector (m/s) for true 2D momentum & drifting */
  vx: number;
  vz: number;
  /** Longitudinal forward speed along heading (m/s, < 0 backwards) */
  v: number;
  /** Lateral slip velocity (m/s, > 0 sliding right) */
  vLat: number;
  /** Yaw angular velocity (rad/s, > 0 turning left) */
  omega: number;
  /** Turn of the front wheels (rad, > 0 to the left) */
  steer: number;
  /** Metres driven by front wheels (always rolls with road speed) */
  driven: number;
  /** Metres driven by rear wheels (locks during handbrake slide, spins up on power-drift) */
  rearDriven: number;
  /** True while handbrake (Space) is pulled */
  handbrake: boolean;
  /** Current normalized drift/slide intensity 0..1 (for tire screech, smoke, skidmarks & HUD) */
  drift: number;
  /** Smoothed per-wheel ground heights for each axle*2 wheel [axle0_R, axle0_L, axle1_R, axle1_L, ...] */
  wheelGround: number[];
  /** Per-wheel vertical offset relative to body corner (metres) for independent wheel-curb articulation */
  wheelLift: number[];
  /** Latest curb impact intensity (0..1) consumed by audio/camera */
  curbBump: number;
  /** Recent rear grip recovery factor 0..1 (prevents abrupt snap when releasing handbrake) */
  rearGrip: number;
  size: CarSize;
  home: { x: number; z: number; yaw: number };
  box: AABB2D & { open?: boolean };
  /** Not drawn: the shopper's own car before it arrives */
  away: boolean;
  /** Number of the online visitor who drives it */
  by: number;
}

export const CAR_NAMES: Record<CarModel, string> = {
  sport: 'Superkar',
  poyga: 'Poyga mashinasi',
  kupe: 'Kupe',
  elektro: 'Elektromobil',
  krossover: 'Krossover',
  mercedes: 'Mercedes',
  a_class: 'Mercedes A-Class',
  c_class: 'Mercedes C-Class',
  e_class: 'Mercedes E-Class',
  s_class: 'Mercedes S-Class',
  g_class: 'Mercedes G-Class',
  glc: 'Mercedes GLC',
  gle: 'Mercedes GLE Coupé',
  gls: 'Mercedes GLS',
  amg: 'Mercedes-AMG GT',
  eqs: 'Mercedes EQS',
  bmw_e30: 'BMW M3 (E30)',
  bmw_e34: 'BMW M5 (E34)',
  bmw_e38: 'BMW 750iL (E38)',
  bmw_e39: 'BMW M5 (E39)',
  bmw_e46: 'BMW M3 (E46)',
  bmw_e60: 'BMW M5 (E60)',
  bmw_f90: 'BMW M5 (F90)',
  bmw_g82: 'BMW M4 (G82)',
  bmw_x5: 'BMW X5 M',
  bmw_x6: 'BMW X6 M',
  furgon: 'Furgon',
  samosval: 'Samosval',
  avtobus: 'Avtobus'
};

/** Top speed in metres a second and how hard the engine pulls */
const ENGINE: Partial<Record<CarModel, [number, number]>> = {
  sport: [24, 8.8],
  poyga: [26, 9.6],
  kupe: [21, 7.0],
  elektro: [21, 8.2],
  amg: [24, 8.8],
  eqs: [21, 7.8],
  bmw_e30: [20, 6.8],
  bmw_e34: [21, 7.0],
  bmw_e38: [20, 6.2],
  bmw_e39: [22, 7.6],
  bmw_e46: [22, 7.8],
  bmw_e60: [23, 8.2],
  bmw_f90: [25, 9.2],
  bmw_g82: [25, 9.2],
  bmw_x5: [22, 7.8],
  bmw_x6: [22, 8.0]
};
const USUAL: [number, number] = [18, 5.4];
const BACKWARDS = 5.5;
const BRAKE = 13.5;

/** RWD / sporty cars that kick out and hold long drifts naturally under throttle */
const DRIFT_BIAS: Partial<Record<CarModel, number>> = {
  sport: 1.15,
  poyga: 1.18,
  kupe: 1.12,
  amg: 1.16,
  bmw_e30: 1.2,
  bmw_e34: 1.16,
  bmw_e38: 1.06,
  bmw_e39: 1.18,
  bmw_e46: 1.22,
  bmw_e60: 1.18,
  bmw_f90: 1.2,
  bmw_g82: 1.24,
  bmw_x5: 1.05,
  bmw_x6: 1.08
};

/** Cars stay out of the square before the shop and out of the park */
const NO_CARS: AABB2D[] = [
  { minX: -13.4, maxX: 10.2, minZ: 8, maxZ: 14.75 },
  { minX: -41.6, maxX: -36.4, minZ: 32.6, maxZ: 33 }
];
/** From here one can open the door of a car */
const REACH = 1.5;
/** A car left on the road is brought back to its place when the shopper is this far away */
const TOWED = 38;

export interface Pedals {
  /** 1 full speed ahead, -1 brake and then backwards */
  gas: number;
  /** 1 right, -1 left */
  wheel: number;
  handbrake: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class Garage {
  readonly cars: OwnCar[];
  /** The car the shopper sits in */
  driving: OwnCar | null = null;
  /** Places the traffic must keep free: used while the shopper's car arrives */
  hold: Spot[] = [];
  /** No other car is where the arriving one wants to drive; kept by the street */
  clear = true;
  private groundAt: (x: number, z: number) => number;

  constructor(
    private readonly world: CollisionWorld,
    parked: ReadonlyArray<{ model: CarModel; color: string; x: number; z: number; yaw: number }>,
    sizes: Record<CarModel, CarSize>,
    groundAt?: (x: number, z: number) => number
  ) {
    this.groundAt = groundAt ?? (() => 0);
    this.cars = parked.map(({ model, color, x, z, yaw }) => {
      const size = sizes[model];
      const wheelCount = size.axles.length * 2;
      const g0 = groundAt ? groundAt(x, z) : NaN;
      const car: OwnCar = {
        model,
        color,
        x,
        z,
        yaw,
        y: g0,
        vy: 0,
        pitch: 0,
        vpitch: 0,
        roll: 0,
        vroll: 0,
        vx: 0,
        vz: 0,
        v: 0,
        vLat: 0,
        omega: 0,
        steer: 0,
        driven: 0,
        rearDriven: 0,
        handbrake: false,
        drift: 0,
        wheelGround: new Array(wheelCount).fill(Number.isNaN(g0) ? 0 : g0),
        wheelLift: new Array(wheelCount).fill(0),
        curbBump: 0,
        rearGrip: 1,
        size,
        home: { x, z, yaw },
        box: world.addBox(x, z, 0, 0, 0),
        away: false,
        by: 0
      };
      this.settle(car);
      return car;
    });
  }

  /** Allows supplying groundAt after construction if needed */
  setGroundSampler(fn: (x: number, z: number) => number): void {
    this.groundAt = fn;
    for (const car of this.cars) {
      const g = fn(car.x, car.z);
      if (Number.isNaN(car.y)) car.y = g;
      car.wheelGround.fill(g);
      car.wheelLift.fill(0);
    }
  }

  /** Puts the box that stops a walker round the car */
  settle(car: OwnCar): void {
    const [c, s] = [Math.abs(Math.cos(car.yaw)) / 2, Math.abs(Math.sin(car.yaw)) / 2];
    const w = car.size.length * c + car.size.width * s;
    const d = car.size.length * s + car.size.width * c;
    Object.assign(car.box, { minX: car.x - w, maxX: car.x + w, minZ: car.z - d, maxZ: car.z + d });
  }

  goHome(car: OwnCar): void {
    const g = this.groundAt(car.home.x, car.home.z);
    Object.assign(car, car.home, {
      y: g,
      vy: 0,
      pitch: 0,
      vpitch: 0,
      roll: 0,
      vroll: 0,
      vx: 0,
      vz: 0,
      v: 0,
      vLat: 0,
      omega: 0,
      steer: 0,
      handbrake: false,
      drift: 0,
      curbBump: 0,
      rearGrip: 1
    });
    car.wheelGround.fill(g);
    car.wheelLift.fill(0);
    this.settle(car);
  }

  /** Points along both sides of a car */
  private outline(car: OwnCar): Spot[] {
    const [c, s] = [Math.cos(car.yaw), Math.sin(car.yaw)];
    const out: Spot[] = [];
    for (const u of [-0.48, -0.16, 0.16, 0.48]) {
      for (const w of [-0.45, 0.45]) {
        const [a, b] = [u * car.size.length, w * car.size.width];
        out.push({ x: car.x + a * c + b * s, z: car.z - a * s + b * c });
      }
    }
    return out;
  }

  /** What the traffic has to wait for */
  onStreet(): Spot[] {
    const out = [...this.hold];
    for (const car of this.cars) {
      if (car.away || (car.x === car.home.x && car.z === car.home.z)) continue;
      out.push(...this.outline(car).filter((p) => onRoad(p.x, p.z)));
    }
    return out;
  }

  /** The car whose door is within reach */
  near(p: Spot): OwnCar | null {
    let best: OwnCar | null = null;
    let least = REACH;
    for (const car of this.cars) {
      if (car.away || car.by) continue;
      const [dx, dz] = [p.x - car.x, p.z - car.z];
      const [c, s] = [Math.cos(car.yaw), Math.sin(car.yaw)];
      const along = Math.abs(dx * c - dz * s) - car.size.length / 2;
      const aside = Math.abs(dx * s + dz * c) - car.size.width / 2;
      const d = Math.hypot(Math.max(along, 0), Math.max(aside, 0));
      if (d < least) {
        least = d;
        best = car;
      }
    }
    return best;
  }

  enter(car: OwnCar): void {
    this.driving = car;
    car.box.open = true; // the driver must not bump into the own car
    car.handbrake = false;
    car.drift = 0;
    car.rearGrip = 1;
  }

  /** Where the driver stands after getting out: on the left when there is room. null: no room on any side, or still moving */
  leave(): Spot | null {
    const car = this.driving;
    if (!car || Math.hypot(car.vx, car.vz) > 1.35) return null;
    const [c, s] = [Math.cos(car.yaw), Math.sin(car.yaw)];
    this.settle(car);
    car.box.open = undefined;
    for (const [along, side] of [[0.2, -1], [0.2, 1], [-1.6, -1], [-1.6, 1], [0, 0]]) {
      const [a, b] = side ? [along, side * (car.size.width / 2 + 0.55)] : [-car.size.length / 2 - 0.6, 0];
      const p = { x: car.x + a * c + b * s, z: car.z - a * s + b * c };
      const at = this.world.resolve(p.x, p.z, 0.36);
      if (Math.hypot(at.x - p.x, at.z - p.z) < 0.5 && this.world.free(at.x, at.z, 0.34)) {
        car.vx = car.vz = car.v = car.vLat = car.omega = car.steer = car.drift = 0;
        car.handbrake = false;
        this.driving = null;
        return at;
      }
    }
    car.box.open = true;
    return null;
  }

  /**
   * Accurate 2D dynamic tire-slip & drift engine + 4-wheel curb suspension.
   * people: walkers; the car brakes by itself before it could touch anybody.
   */
  drive(dt: number, pedals: Pedals, people: ReadonlyArray<Spot>): void {
    const car = this.driving;
    if (!car) return;

    const [top, pull] = ENGINE[car.model] ?? USUAL;
    const driftFactor = DRIFT_BIAS[car.model] ?? 1.0;
    const { gas, wheel, handbrake } = pedals;
    car.handbrake = handbrake;
    car.curbBump = 0;

    // Speed-sensitive steering limit: stays generous when counter-steering a drift!
    const speed = Math.hypot(car.vx, car.vz);
    const driftBonus = Math.min(0.22, car.drift * 0.25);
    const maxSteer = clamp(0.66 / (1 + (speed / 12.5) ** 1.45) + driftBonus, 0.22, 0.72);
    // Snappy steer response (extra crisp when counter-steering)
    const targetSteer = -wheel * maxSteer;
    const steerRate = Math.sign(targetSteer) !== Math.sign(car.steer) ? 14 : 9.5;
    car.steer += (targetSteer - car.steer) * (1 - Math.exp(-steerRate * dt));

    // Sub-step physics at <= 1/90s or 0.16m travel for rock-solid drift & curb accuracy
    const subSteps = Math.max(2, Math.ceil(Math.max(dt / 0.011, (speed * dt) / 0.16)));
    const h = dt / subSteps;

    const axles = car.size.axles;
    const rearAx = axles[0];
    const frontAx = axles[axles.length - 1];
    const wheelbase = Math.max(1.8, frontAx - rearAx);
    const lf = Math.max(0.7, frontAx);
    const lr = Math.max(0.7, -rearAx);

    let accelLongLast = 0;
    let accelLatLast = 0;

    for (let i = 0; i < subSteps; i++) {
      const fx = Math.cos(car.yaw);
      const fz = -Math.sin(car.yaw);
      const rx = Math.sin(car.yaw);
      const rz = Math.cos(car.yaw);

      // Decompose world velocity into heading-aligned forward (vLong) & sideways (vLat)
      let vLong = car.vx * fx + car.vz * fz;
      let vLat = car.vx * rx + car.vz * rz;
      const spd = Math.hypot(vLong, vLat);

      // ---- Longitudinal drive / brake / handbrake forces
      let fLong = 0;
      const rollingDrag = 0.65 + 0.016 * spd * spd;

      if (handbrake) {
        // Real handbrake: locks rear wheels.
        // At moving speeds, moderate rear braking keeps momentum alive so the car slides & drifts!
        // At parking speeds (< 2.2 m/s), stops cleanly.
        const hbBrake = spd < 2.2 ? 12.5 : 4.6;
        if (Math.abs(vLong) > 0.05) {
          fLong -= Math.sign(vLong) * hbBrake;
        } else {
          vLong = 0;
        }
        // Pressing gas while on handbrake allows RWD power-oversteer / clutch-kick drift sustain!
        if (gas > 0.05 && vLong > -0.2) {
          fLong += pull * 0.58 * gas * Math.max(0, 1 - vLong / top);
        }
      } else if (gas > 0.05) {
        if (vLong < -0.25) {
          fLong += BRAKE * gas;
        } else {
          // Slight torque boost off the line for snappy launch
          const lowBoost = 1 + 0.25 * Math.exp(-Math.max(0, vLong) / 5.5);
          fLong += pull * lowBoost * gas * Math.max(0, 1 - vLong / (top * Math.min(1, 0.35 + gas)));
        }
      } else if (gas < -0.05) {
        if (vLong > 0.25) {
          fLong -= BRAKE * -gas;
        } else {
          fLong += 5.2 * gas * Math.max(0, 1 - Math.abs(vLong) / BACKWARDS);
        }
      } else {
        // Gentle engine braking / coasting
        if (Math.abs(vLong) > 0.04) fLong -= Math.sign(vLong) * (1.2 + rollingDrag);
        else vLong = 0;
      }

      if (Math.abs(vLong) > 0.05) {
        fLong -= Math.sign(vLong) * (0.014 * vLong * vLong);
      }

      // ---- Dynamic Rear Traction & Handbrake Drift Model
      // Handbrake drops rear lateral grip sharply; releasing handbrake recovers grip smoothly
      // so the drift transitions naturally without snapping.
      const powerSlide = !handbrake && gas > 0.65 && Math.abs(vLat) > 1.8 && vLong > 4.5 && driftFactor > 1.05;
      const targetRearGrip = handbrake ? 0.14 / driftFactor : powerSlide ? 0.44 / driftFactor : 1.0;
      const gripRate = targetRearGrip < car.rearGrip ? 18.0 : 3.2;
      car.rearGrip += (targetRearGrip - car.rearGrip) * (1 - Math.exp(-gripRate * h));

      // ---- Front & Rear Tire Slip Angles (2D Bicycle Dynamic Model)
      // Positive yaw turns left (-right), so front lateral velocity = vLat - omega * lf, rear = vLat + omega * lr
      const vLatF = vLat - car.omega * lf;
      const vLatR = vLat + car.omega * lr;

      let fLatF = 0;
      let fLatR = 0;

      if (spd > 0.28 || Math.abs(car.omega) > 0.05) {
        const denom = Math.max(Math.abs(vLong), 1.35);
        const dirSign = vLong >= -0.05 ? 1 : -1;

        // Slip angles (rad)
        const alphaF = Math.atan2(vLatF, denom) + car.steer * dirSign;
        const alphaR = Math.atan2(vLatR, denom);

        // Smooth Pacejka-inspired lateral force saturation
        const maxLatF = 14.2; // Strong front bite so you can initiate & counter-steer cleanly!
        const maxLatR = 13.8 * car.rearGrip;
        const stiffF = 3.2;
        const stiffR = handbrake ? 1.55 : 3.4;

        fLatF = -maxLatF * Math.tanh(alphaF * stiffF);
        fLatR = -maxLatR * Math.tanh(alphaR * stiffR);

        // During handbrake initiation with steering input, add natural weight-transfer kick
        // so tapping Space + A/D immediately swings the tail into a smooth drift!
        if (handbrake && vLong > 3.2 && Math.abs(car.steer) > 0.08) {
          const kick = car.steer * Math.min(1, (vLong - 2.5) / 7.5) * 4.8 * driftFactor;
          car.omega += kick * h;
        }
      } else {
        // Low-speed parking settle: prevent creeping/oscillation
        vLat *= Math.exp(-16 * h);
        car.omega *= Math.exp(-16 * h);
      }

      // Low-speed kinematic blend (< 3 m/s) for ultra-precise parking maneuverability
      if (spd < 3.0 && !handbrake) {
        const kinBlend = 1 - spd / 3.0;
        const targetOmega = (vLong * Math.tan(car.steer)) / wheelbase;
        car.omega += (targetOmega - car.omega) * Math.min(1, kinBlend * 14 * h);
        vLat *= Math.exp(-12 * kinBlend * h);
      }

      // Integrate local velocities & angular velocity (with rigid-body yaw inertia)
      const aLong = fLong + vLat * car.omega;
      const aLat = fLatF + fLatR - vLong * car.omega;
      // Yaw torque: front lateral force (-right = left) pushes nose left (+omega); rear pushes tail (+right -> -omega)
      const yawInertia = 0.22 * (wheelbase * wheelbase + car.size.width * car.size.width);
      const yawTorque = (-fLatF * lf + fLatR * lr) / yawInertia;
      const yawDamp = handbrake ? 1.05 : 2.35;

      vLong += aLong * h;
      vLat += aLat * h;
      car.omega += (yawTorque - car.omega * yawDamp) * h;
      car.omega = clamp(car.omega, -3.4, 3.4);

      // Gentle lateral tire friction bleed when drifting
      if (Math.abs(vLat) > 0.05) {
        const latBleed = handbrake ? 0.55 : 1.3;
        vLat -= Math.sign(vLat) * Math.min(Math.abs(vLat), latBleed * h);
      }

      // Stop completely at tiny speeds with no throttle
      if (Math.abs(gas) <= 0.05 && Math.hypot(vLong, vLat) < 0.08) {
        vLong = 0;
        vLat = 0;
        car.omega = 0;
      }

      // Pedestrian safety auto-braking
      const way = Math.sign(vLong);
      if (way !== 0) {
        for (const p of people) {
          const ahead = ((p.x - car.x) * fx + (p.z - car.z) * fz) * way - car.size.length / 2;
          const aside = Math.abs((p.x - car.x) * rx + (p.z - car.z) * rz);
          if (ahead > -0.6 && ahead < 30 && aside < car.size.width / 2 + 0.45) {
            const safeMax = Math.sqrt(2 * 13 * Math.max(0, ahead - 0.9));
            if (Math.abs(vLong) > safeMax) vLong = way * safeMax;
          }
        }
      }

      // Convert back to world velocity & integrate pose
      car.yaw += car.omega * h;
      const nfX = Math.cos(car.yaw);
      const nfZ = -Math.sin(car.yaw);
      const nrX = Math.sin(car.yaw);
      const nrZ = Math.cos(car.yaw);

      car.vx = vLong * nfX + vLat * nrX;
      car.vz = vLong * nfZ + vLat * nrZ;
      car.v = vLong;
      car.vLat = vLat;

      accelLongLast = fLong;
      accelLatLast = fLatF + fLatR;

      // Move + resolve wall/building collisions
      this.moveWithCollision(car, h);

      // Wheel rotation tracking:
      // Front wheels always roll with longitudinal speed;
      // Rear wheels LOCK when handbrake is held (no throttle), or spin faster on power-oversteer!
      car.driven += car.v * h;
      if (handbrake && gas <= 0.05) {
        // Rear wheels locked!
      } else if (handbrake && gas > 0.05) {
        car.rearDriven += Math.max(car.v, 6.5 * gas) * 1.45 * h;
      } else {
        car.rearDriven += car.v * (1 + 0.35 * car.drift * Math.max(0, gas)) * h;
      }

      // 4-wheel curb detection & spring-damper chassis suspension
      this.stepSuspension(car, h, accelLongLast, accelLatLast);
    }

    // Compute normalized drift intensity (0..1) from slip angle & lateral speed
    const finalSpeed = Math.hypot(car.vx, car.vz);
    const slipAngle = finalSpeed > 1.8 ? Math.abs(Math.atan2(car.vLat, Math.max(Math.abs(car.v), 0.6))) : 0;
    const rawDrift =
      finalSpeed > 2.2
        ? clamp(
            Math.max(
              (Math.abs(car.vLat) - 1.1) / 5.5,
              handbrake && finalSpeed > 2.8 ? 0.45 + Math.abs(car.vLat) / 7.5 : 0,
              (slipAngle - 0.16) / 0.55
            ),
            0,
            1
          )
        : 0;
    car.drift += (rawDrift - car.drift) * (1 - Math.exp(-10 * dt));
  }

  /** Step passive suspension settle for non-driven cars (e.g. parked or online guests) */
  settleSuspension(car: OwnCar, dt: number): void {
    this.stepSuspension(car, dt, 0, 0);
  }

  private stepSuspension(car: OwnCar, dt: number, accelLong: number, accelLat: number): void {
    const [c, s] = [Math.cos(car.yaw), Math.sin(car.yaw)];
    const axles = car.size.axles;
    const track = car.size.track ?? Math.max(0.65, car.size.width * 0.42);
    const wheelbase = Math.max(1.8, axles[axles.length - 1] - axles[0]);

    let sumY = 0;
    let frontSum = 0;
    let rearSum = 0;
    let rightSum = 0;
    let leftSum = 0;
    let frontCount = 0;
    let rearCount = 0;

    let idx = 0;
    const speed = Math.hypot(car.vx, car.vz);

    for (let ai = 0; ai < axles.length; ai++) {
      const ax = axles[ai];
      const isFront = ai === axles.length - 1;
      for (const side of [1, -1]) {
        // side = 1 is RIGHT (+z local in car frame: x = ax*c + tr*s, z = -ax*s + tr*c)
        const wx = car.x + ax * c + side * track * s;
        const wz = car.z - ax * s + side * track * c;
        const rawG = this.groundAt(wx, wz);
        const prevG = car.wheelGround[idx] ?? rawG;

        // Detect curb step UP or drop DOWN on this exact wheel!
        const deltaG = rawG - prevG;
        if (Math.abs(deltaG) > 0.035 && !Number.isNaN(car.y)) {
          const hitSpeed = clamp(speed / 9.0, 0.2, 1.35);
          if (deltaG > 0.035) {
            // Wheel climbed UP onto a curb (bordyur)!
            // 1) Tactile vertical bump + pitch/roll impulse on that exact corner
            const jolt = deltaG * (2.6 + 2.4 * hitSpeed);
            car.vy += jolt * 0.48;
            car.vpitch += (isFront ? 1 : -1) * jolt * 0.62;
            car.vroll += (side > 0 ? -1 : 1) * jolt * 1.15;

            // 2) Real curb resistance: gently scrubs speed when tire climbs the 12cm lip
            const scrub = speed < 2.2 ? 0.86 : 0.945;
            car.vx *= scrub;
            car.vz *= scrub;
            car.v *= scrub;

            // 3) Subtle steering tug toward the wheel that struck the curb!
            if (isFront && speed > 1.2) {
              car.omega += -side * 0.14 * hitSpeed;
            }

            car.curbBump = Math.max(car.curbBump, clamp(0.32 + hitSpeed * 0.55, 0.3, 1));
          } else {
            // Wheel dropped OFF a curb down onto asphalt
            const drop = Math.abs(deltaG) * (1.8 + 1.5 * hitSpeed);
            car.vy -= drop * 0.35;
            car.vpitch -= (isFront ? 1 : -1) * drop * 0.42;
            car.vroll -= (side > 0 ? -1 : 1) * drop * 0.78;
            car.curbBump = Math.max(car.curbBump, clamp(0.2 + hitSpeed * 0.35, 0.2, 0.75));
          }
        }

        // Fast tire compliance (wheels climb the curb over ~0.04s instead of teleporting)
        const tireSmooth = Number.isNaN(car.y) ? 1 : 1 - Math.exp(-36 * dt);
        const wG = prevG + (rawG - prevG) * tireSmooth;
        car.wheelGround[idx] = wG;

        sumY += wG;
        if (isFront) {
          frontSum += wG;
          frontCount++;
        } else if (ai === 0) {
          rearSum += wG;
          rearCount++;
        }
        if (side > 0) rightSum += wG;
        else leftSum += wG;
        idx++;
      }
    }

    const wheelTotal = Math.max(1, idx);
    const targetY = sumY / wheelTotal;
    if (Number.isNaN(car.y)) {
      car.y = targetY;
      car.vy = car.pitch = car.vpitch = car.roll = car.vroll = 0;
      car.wheelLift.fill(0);
      return;
    }

    const frontAvg = frontCount ? frontSum / frontCount : targetY;
    const rearAvg = rearCount ? rearSum / rearCount : targetY;
    const rightAvg = rightSum / (wheelTotal / 2);
    const leftAvg = leftSum / (wheelTotal / 2);

    // Terrain-induced chassis plane + dynamic acceleration squat / brake dive / cornering roll
    const terrainPitch = Math.atan2(frontAvg - rearAvg, wheelbase);
    const terrainRoll = Math.atan2(leftAvg - rightAvg, track * 2);
    const dynPitch = clamp(accelLong * 0.0042, -0.045, 0.038);
    // Turning left (fLat < 0, accelerating left) leans body outward to the right (+roll)
    const dynRoll = clamp(-accelLat * 0.0068, -0.085, 0.085);

    const targetPitch = clamp(terrainPitch + dynPitch, -0.18, 0.18);
    const targetRoll = clamp(terrainRoll + dynRoll, -0.22, 0.22);

    // Spring-damper integration (feels planted, responsive & never oscillates!)
    const kY = 85;
    const cY = 14.5;
    car.vy += ((targetY - car.y) * kY - car.vy * cY) * dt;
    car.y = clamp(car.y + car.vy * dt, targetY - 0.16, targetY + 0.18);

    const kP = 72;
    const cP = 12.5;
    car.vpitch += ((targetPitch - car.pitch) * kP - car.vpitch * cP) * dt;
    car.pitch = clamp(car.pitch + car.vpitch * dt, -0.22, 0.22);

    const kR = 78;
    const cR = 13.0;
    car.vroll += ((targetRoll - car.roll) * kR - car.vroll * cR) * dt;
    car.roll = clamp(car.roll + car.vroll * dt, -0.26, 0.26);

    // Compute per-wheel local vertical travel relative to the tilted chassis!
    // So when a single wheel climbs a curb, that exact wheel articulates up into its arch cleanly.
    let wi = 0;
    for (let ai = 0; ai < axles.length; ai++) {
      const ax = axles[ai];
      for (const side of [1, -1]) {
        const cornerChassisY = car.y + ax * Math.sin(car.pitch) - side * track * Math.sin(car.roll);
        car.wheelLift[wi] = clamp(car.wheelGround[wi] - cornerChassisY, -0.14, 0.16);
        wi++;
      }
    }
  }

  private moveWithCollision(car: OwnCar, dt: number): void {
    const [x0, z0] = [car.x, car.z];
    car.x += car.vx * dt;
    car.z += car.vz * dt;

    const [c, s] = [Math.cos(car.yaw), Math.sin(car.yaw)];
    const r = car.size.width / 2;
    const far = car.size.length / 2 - r;
    let [px, pz, spin] = [0, 0, 0];

    for (const u of [far, 0, -far]) {
      const [ax, az] = [car.x + u * c, car.z - u * s];
      let at = this.world.resolve(ax, az, r);
      for (const b of NO_CARS) {
        const nx = Math.max(b.minX, Math.min(at.x, b.maxX));
        const nz = Math.max(b.minZ, Math.min(at.z, b.maxZ));
        const d = Math.hypot(at.x - nx, at.z - nz);
        if (d < r && d > 1e-6) at = { x: nx + ((at.x - nx) / d) * r, z: nz + ((at.z - nz) / d) * r };
        else if (d <= 1e-6) at = { x: at.x, z: b.maxZ + r };
      }
      const [dx, dz] = [at.x - ax, at.z - az];
      if (Math.abs(dx) > Math.abs(px)) px = dx;
      if (Math.abs(dz) > Math.abs(pz)) pz = dz;
      spin += (u * (-s * dx - c * dz)) / (2 * far * far);
    }

    if (px || pz) {
      car.x += px;
      car.z += pz;
      car.yaw += clamp(spin * 0.45, -0.05, 0.05);
      // Project velocity along impact wall so the car slides cleanly instead of teleporting/sticking
      const len = Math.hypot(px, pz);
      if (len > 1e-6) {
        const nx = px / len;
        const nz = pz / len;
        const vn = car.vx * nx + car.vz * nz;
        if (vn < 0) {
          car.vx -= nx * vn * 1.12;
          car.vz -= nz * vn * 1.12;
          car.vx *= 0.88;
          car.vz *= 0.88;
        }
      }
      const wentX = (car.x - x0) / Math.max(dt, 1e-4);
      const wentZ = (car.z - z0) / Math.max(dt, 1e-4);
      const nfX = Math.cos(car.yaw);
      const nfZ = -Math.sin(car.yaw);
      const nrX = Math.sin(car.yaw);
      const nrZ = Math.cos(car.yaw);
      car.v = wentX * nfX + wentZ * nfZ;
      car.vLat = wentX * nrX + wentZ * nrZ;
      car.omega *= 0.55;
    }
  }

  /** Cars that other online visitors drive go where those drive them. car -1: on foot */
  guests(others: ReadonlyArray<{ id: number; x: number; z: number; yaw: number; car: number }>, dt: number): void {
    for (const car of this.cars) if (car.by && !others.some((o) => o.id === car.by && this.cars[o.car] === car)) car.by = 0;
    for (const o of others) {
      const car = this.cars[o.car];
      if (!car || car === this.driving || car.away || (car.by && car.by !== o.id)) continue;
      car.by = o.id;
      const k = Math.hypot(o.x - car.x, o.z - car.z) > 8 ? 1 : 1 - Math.exp(-5 * dt);
      const turn = o.yaw + Math.PI / 2 - car.yaw;
      const [x, z] = [car.x, car.z];
      car.x += (o.x - x) * k;
      car.z += (o.z - z) * k;
      car.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      car.vx = (car.x - x) / Math.max(dt, 1e-3);
      car.vz = (car.z - z) / Math.max(dt, 1e-3);
      car.v = Math.cos(car.yaw) * car.vx - Math.sin(car.yaw) * car.vz;
      car.driven += k < 1 ? car.v * dt : 0;
      car.rearDriven = car.driven;
      this.settle(car);
    }
  }

  /** Cars left somewhere come back once the shopper is gone */
  tow(you: Spot): void {
    for (const car of this.cars) {
      if (car === this.driving || car.away || car.by || (car.x === car.home.x && car.z === car.home.z)) continue;
      if (Math.hypot(you.x - car.x, you.z - car.z) > TOWED && Math.hypot(you.x - car.home.x, you.z - car.home.z) > 12) this.goHome(car);
    }
  }
}
