import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { SoundManager } from '../audio/SoundManager';
import type { StreetSound } from '../audio/StreetSound';
import { customerTour } from '../world/tour';
import { Crowd, insideShop, MOST_WALKERS, onRoad, type Spot, type Walker } from '../world/city';
import type { CollisionWorld, Gate } from '../world/CollisionWorld';
import type { Garage } from '../world/garage';
import { RingTraffic } from '../world/district';
import { CAR_MODELS, type CarModel, type Road, Traffic } from '../world/traffic';
import { Boards, Fountain, Plane } from './CityLife';
import { CarServiceHub } from './CarServiceHub';
import { Passers } from './Passers';
import type { GraphicsQuality } from './SceneLight';
import { getShopAssets } from './assets';
import { getShopMaterials, setNight, setSkyMood, setSnow } from './materials';
import { useSettings } from '../core/settings';
import { Snowfall } from './Snow';

/** Height of the indicators over the road and how far in from the corners; usual: 0.66, 0.03, 0.2 */
const INDICATOR: Partial<Record<CarModel, [number, number, number]>> = {
  sport: [0.52, 0.16, 0.24],
  poyga: [0.55, 0.16, 0.24],
  kupe: [0.62, 0.14, 0.22],
  elektro: [0.64, 0.14, 0.22],
  krossover: [0.72, 0.14, 0.2],
  mercedes: [0.68, 0.14, 0.2],
  a_class: [0.62, 0.16, 0.2],
  c_class: [0.68, 0.14, 0.2],
  e_class: [0.7, 0.14, 0.2],
  s_class: [0.71, 0.14, 0.2],
  g_class: [0.93, 0.03, 0.12],
  glc: [0.86, 0.12, 0.2],
  gle: [0.89, 0.12, 0.2],
  gls: [0.95, 0.12, 0.2],
  amg: [0.57, 0.16, 0.22],
  eqs: [0.62, 0.16, 0.22],
  bmw_e30: [0.66, 0.06, 0.16],
  bmw_e34: [0.68, 0.07, 0.16],
  bmw_e38: [0.67, 0.09, 0.18],
  bmw_e39: [0.66, 0.1, 0.18],
  bmw_e46: [0.62, 0.12, 0.2],
  bmw_e60: [0.68, 0.12, 0.2],
  bmw_f90: [0.69, 0.13, 0.2],
  bmw_g82: [0.66, 0.13, 0.2],
  bmw_x5: [0.9, 0.11, 0.2],
  bmw_x6: [0.86, 0.11, 0.2]
};
const wheelOf = (model: CarModel) => (model === 'furgon' || model === 'samosval' || model === 'avtobus' ? 'wheel_big' : 'wheel');
const UP = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const LIT = { r: '#ff3b2a', y: '#ffc02e', g: '#36f08a' } as const;
const DIM = { r: '#3a0d0a', y: '#38290a', g: '#0a2f1c' } as const;

const SKID_MAX = 220;
const SMOKE_MAX = 56;

export interface MapCarDot {
  x: number;
  z: number;
  own?: boolean;
}

interface OutdoorsProps {
  night: boolean;
  quality: GraphicsQuality;
  you: React.MutableRefObject<THREE.Vector3>;
  collision: CollisionWorld;
  groundAt: (x: number, z: number) => number;
  sound: SoundManager;
  gate: Gate;
  garage: Garage;
  /** Filled here: the walkers, for the driver */
  people: React.MutableRefObject<Walker[]>;
  /** Customers near the door of the shop are put here for its sensor */
  callers: React.MutableRefObject<Spot[]>;
  /** What customers look at: the products on the shelves */
  goods: ReadonlyArray<{ position: [number, number, number] }>;
  /** Optional live car dots ref shared with Minimap / Full Map */
  mapCarsRef?: React.MutableRefObject<MapCarDot[]>;
}

interface WheelMeshGroup {
  /** Tire, alloy rim, brake disc — spin around the wheel axle */
  spin: THREE.InstancedMesh[];
  /** Brake calipers (kolodka) — steer with front knuckles & move with suspension, NEVER spin! */
  fixed: THREE.InstancedMesh[];
}

interface SmokePuff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
}

/** Streets, houses, trees, passers-by and the moving cars with their traffic lights. */
export const Outdoors: React.FC<OutdoorsProps> = ({
  night,
  quality,
  you,
  collision,
  groundAt,
  sound,
  gate,
  garage,
  people,
  callers,
  goods,
  mapCarsRef
}) => {
  const { room, data } = getShopAssets();
  const mats = getShopMaterials();
  const s = data.street;

  const { snow, timeMode } = useSettings();
  const timeModeRef = useRef(timeMode);
  timeModeRef.current = timeMode;
  const skyMoodRef = useRef({ night: night ? 1 : 0, sunset: 0 });
  useEffect(() => {
    if (timeMode === 'auto') setNight(night);
  }, [night, timeMode]);
  useMemo(() => setSnow(snow), [snow]);

  // ---- trees
  const trees = useMemo(() => {
    const group = new THREE.Group();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (const kind of [0, 1]) {
      const spots = s.trees.filter((t) => t[4] === kind);
      for (const part of ['wood', 'leaf'] as const) {
        const geometry = room.get(`tree_${part}_${kind}`)![0].geometry;
        const mesh = new THREE.InstancedMesh(geometry, mats.street(part === 'leaf' ? 'leaves' : 'bark'), spots.length);
        spots.forEach(([x, z, size, turn], i) =>
          mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, s.pavement, z), q.setFromAxisAngle(UP, turn), new THREE.Vector3(size, size, size)))
        );
        group.add(mesh);
      }
    }
    return group;
  }, [room, mats, s]);

  // ---- cars: one set for each model. Every picture it is filled with those cars that the camera sees.
  const fleet = useMemo(() => {
    const traffic = new Traffic(s.cars);
    const town = new RingTraffic(s.cars);
    const group = new THREE.Group();
    const paint = new THREE.Color();
    const all = [...s.parked, ...traffic.cars, ...town.cars];
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false; // they move, and the set is small
      group.add(mesh);
      return mesh;
    };
    const sets = new Map(
      CAR_MODELS.map((model) => {
        const colors = all.filter((c) => c.model === model).map((c) => c.color);
        // Reserve +8 spare slots per model so player + online players can live-swap into ANY BMW/Mercedes from Garage!
        const capacity = Math.max(8, colors.length + 8);
        const meshes = room.get(`car_${model}`)!.map((p) => {
          const mesh = add(p.geometry, mats.street(p.material), capacity);
          if (p.material === 'paint') {
            for (let i = 0; i < capacity; i++) mesh.setColorAt(i, paint.set('#fff'));
          }
          return mesh;
        });
        return [model, meshes] as const;
      })
    );
    const count = { wheel: 80, wheel_big: 24 };
    for (const c of all) count[wheelOf(c.model)] += s.cars[c.model].axles.length * 2;
    const wheelSet = (kind: keyof typeof count): WheelMeshGroup => {
      const spin: THREE.InstancedMesh[] = [];
      const fixed: THREE.InstancedMesh[] = [];
      for (const p of room.get(kind)!) {
        const mesh = add(p.geometry, mats.street(p.material), count[kind]);
        // Separate brake calipers (kolodka) so they NEVER spin with the tire & rim!
        if (p.material === 'caliper') fixed.push(mesh);
        else spin.push(mesh);
      }
      return { spin, fixed };
    };
    const wheels = { wheel: wheelSet('wheel'), wheel_big: wheelSet('wheel_big') };
    const shadows = add(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mats.carShadow, all.length + 34);
    shadows.renderOrder = 1;
    const paintMap = new Map<string, THREE.Color>();
    for (const [key, rgb] of Object.entries(s.paints)) {
      paintMap.set(key, new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace));
    }
    const defaultPaint = new THREE.Color('#ffffff');
    // amber lamps on the four corners (traffic + player's own Q/E/X turn signals & hazards)
    const blinkers = add(
      new THREE.BoxGeometry(0.07, 0.1, 0.2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.35, 0.08) }),
      traffic.cars.length * 2 + 6
    );
    // Player car glowing red brake lights, white reverse lights & front headlight flares
    const brakeLights = add(
      new THREE.BoxGeometry(0.035, 0.082, 0.23),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.015, 0.015) }),
      4
    );
    brakeLights.count = 0;
    const reverseLights = add(
      new THREE.BoxGeometry(0.035, 0.058, 0.12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.85, 3.0) }),
      4
    );
    reverseLights.count = 0;
    const headLights = add(
      new THREE.BoxGeometry(0.04, 0.082, 0.22),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.05, 2.7) }),
      64
    );
    headLights.count = 0;

    // Asphalt drift skidmark decals (1 instanced draw call)
    const skidMat = new THREE.MeshBasicMaterial({
      color: '#121316',
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    const skids = add(new THREE.PlaneGeometry(0.55, 0.24).rotateX(-Math.PI / 2), skidMat, SKID_MAX);
    skids.count = 0;
    skids.renderOrder = 1;

    // Soft tire drift smoke puffs (1 instanced draw call, smooth sphere with gentle mist opacity)
    const smokeMat = new THREE.MeshBasicMaterial({
      color: '#e8ecf2',
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });
    const smokeMesh = add(new THREE.SphereGeometry(0.22, 10, 8), smokeMat, SMOKE_MAX);
    smokeMesh.count = 0;
    smokeMesh.renderOrder = 2;

    return {
      traffic,
      town,
      group,
      sets,
      wheels,
      shadows,
      paintMap,
      defaultPaint,
      blinkers,
      brakeLights,
      reverseLights,
      headLights,
      skids,
      smokeMesh
    };
  }, [room, mats, s]);

  const driftFx = useRef<{
    skidCursor: number;
    skidCount: number;
    skidTimer: number;
    smokeTimer: number;
    puffs: SmokePuff[];
  }>({
    skidCursor: 0,
    skidCount: 0,
    skidTimer: 0,
    smokeTimer: 0,
    puffs: []
  });

  const place = useMemo(() => {
    const body = new THREE.Matrix4();
    const part = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const size = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const qPitch = new THREE.Quaternion();
    const qRoll = new THREE.Quaternion();
    const roll = new THREE.Quaternion();
    const caliperRot = new THREE.Quaternion();
    const flip = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
    const steered = new THREE.Quaternion();
    const view = new THREE.Frustum();
    const seen = new THREE.Matrix4();
    const ball = new THREE.Sphere(new THREE.Vector3(), 1);
    const allWheelMeshes = () => [
      ...fleet.wheels.wheel.spin,
      ...fleet.wheels.wheel.fixed,
      ...fleet.wheels.wheel_big.spin,
      ...fleet.wheels.wheel_big.fixed
    ];
    const begin = (camera: THREE.Camera) => {
      view.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const list of [...fleet.sets.values(), allWheelMeshes()]) for (const mesh of list) mesh.count = 0;
    };
    const end = () => {
      for (const list of [...fleet.sets.values(), allWheelMeshes()]) {
        for (const mesh of list) {
          mesh.visible = mesh.count > 0;
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
      }
    };
    /** colorKey: paint name in shop.json street.paints */
    const car = (
      model: CarModel,
      colorKey: string,
      x: number,
      z: number,
      yaw: number,
      rolled: number,
      steer = 0,
      y = s.road,
      pitch = 0,
      bodyRoll = 0,
      rearRolled?: number,
      wheelLift?: ReadonlyArray<number>,
      dirt = 0
    ) => {
      const c = s.cars[model];
      const modelMeshes = fleet.sets.get(model);
      if (!modelMeshes || modelMeshes[0].count >= modelMeshes[0].instanceMatrix.count) return;
      ball.center.set(x, y + 1.2, z);
      // a little more than the car, since the camera moves on before the picture is drawn
      ball.radius = c.length / 2 + 2.5;
      if (!view.intersectsSphere(ball)) return;

      // Full 3D chassis attitude: yaw (Y) -> pitch (Z, + lifts nose) -> roll (X, + dips right side)
      turn.setFromAxisAngle(UP, yaw);
      if (pitch) {
        qPitch.setFromAxisAngle(AXIS_Z, pitch);
        turn.multiply(qPitch);
      }
      if (bodyRoll) {
        qRoll.setFromAxisAngle(AXIS_X, bodyRoll);
        turn.multiply(qRoll);
      }

      body.compose(pos.set(x, y, z), turn, size.set(1, 1, 1));
      const baseColor = fleet.paintMap.get(colorKey) ?? fleet.defaultPaint;
      const paintColor = dirt > 0.04 ? baseColor.clone().lerp(new THREE.Color('#7c766b'), Math.min(0.42, dirt * 0.42)) : baseColor;
      for (const mesh of modelMeshes) {
        if (mesh.instanceColor) mesh.setColorAt(mesh.count, paintColor);
        mesh.setMatrixAt(mesh.count++, body);
      }

      const wGroup = fleet.wheels[wheelOf(model)];
      if (wGroup.spin[0] && wGroup.spin[0].count + c.axles.length * 2 > wGroup.spin[0].instanceMatrix.count) return;
      let wi = 0;
      const rearSpin = rearRolled ?? rolled;
      for (let ai = 0; ai < c.axles.length; ai++) {
        const ax = c.axles[ai];
        const isFront = ax > 0;
        const spinDist = isFront ? rolled : rearSpin;
        for (const side of [1, -1]) {
          const lift = wheelLift ? (wheelLift[wi] ?? 0) : 0;
          wi++;

          // 1) Spinning wheel parts (tire, rim, brake disc)
          roll.setFromAxisAngle(AXIS_Z, (-spinDist / c.wheel) * side);
          if (side < 0) roll.premultiply(flip);
          if (steer && isFront) roll.premultiply(steered.setFromAxisAngle(UP, steer));
          part.compose(pos.set(ax, c.wheel + lift, side * c.track), roll, size.set(c.wheel, c.wheel, c.tyre)).premultiply(body);
          for (const mesh of wGroup.spin) mesh.setMatrixAt(mesh.count++, part);

          // 2) Stationary brake caliper (kolodka): steers with front wheels & lifts with curb suspension, NEVER spins!
          if (wGroup.fixed.length > 0) {
            caliperRot.identity();
            if (side < 0) caliperRot.premultiply(flip);
            if (steer && isFront) caliperRot.premultiply(steered.setFromAxisAngle(UP, steer));
            part.compose(pos.set(ax, c.wheel + lift, side * c.track), caliperRot, size.set(c.wheel, c.wheel, c.tyre)).premultiply(body);
            for (const mesh of wGroup.fixed) mesh.setMatrixAt(mesh.count++, part);
          }
        }
      }
    };
    return { car, begin, end };
  }, [fleet, s]);

  const nightRef = useRef(night);
  nightRef.current = night;
  const shopDoor = getShopAssets().data.entrance;
  const crowd = useMemo(() => new Crowd(quality === 'high' ? MOST_WALKERS : 13, {
    x: shopDoor.x,
    z: shopDoor.z,
    working: () => !nightRef.current,
    doorOpen: () => gate.open,
    tour: (random) => customerTour(collision, goods, shopDoor, random)
  }), [quality, collision, goods, gate, shopDoor]);

  const lamps = useMemo(
    () => new Map(room.get('signals')!.map((p) => [p.material, { geometry: p.geometry, material: new THREE.MeshBasicMaterial() }])),
    [room]
  );
  const shown = useRef('');
  const busStood = useRef(false);
  const sky = useRef<THREE.Mesh>(null);
  const beamLightRef = useRef<THREE.SpotLight>(null);
  const beamTargetObj = useMemo(() => new THREE.Object3D(), []);
  const shade = useMemo(
    () => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3() }),
    []
  );

  useFrame(({ camera, clock }, rawDt) => {
    const { traffic, town, shadows, blinkers, brakeLights, reverseLights, headLights, skids, smokeMesh } = fleet;
    const dt = Math.min(rawDt, 0.05);
    const me = you.current;
    const walking = crowd.onRoad();
    if (onRoad(me.x, me.z) && !garage.driving) walking.push(me);
    walking.push(...garage.onStreet());
    people.current = crowd.walkers;
    traffic.step(dt, walking);
    town.step(dt, [...crowd.walkers, me, ...garage.onStreet()]);
    crowd.step(dt, traffic.time, me);
    callers.current = crowd.atOurDoor(1.9);
    const movers = (collision.movers = crowd.walkers
      // somebody who squeezes past must not push the shopper into a shelf
      .filter((w) => !(w.errand && w.errand.held > 3) && !crowd.hidden(w) && Math.abs(w.x - me.x) < 4 && Math.abs(w.z - me.z) < 4)
      .map((w) => ({ minX: w.x - 0.12, maxX: w.x + 0.12, minZ: w.z - 0.12, maxZ: w.z + 0.12 })));
    sky.current?.position.set(camera.position.x, 0, camera.position.z);
    const solid = (x: number, z: number, yaw: number, length: number, width: number) => {
      if (Math.abs(x - me.x) > 9 || Math.abs(z - me.z) > 9) return;
      const [cos, sin] = [Math.abs(Math.cos(yaw)) / 2, Math.abs(Math.sin(yaw)) / 2];
      const [w, d] = [length * cos + width * sin, length * sin + width * cos];
      movers.push({ minX: x - w, maxX: x + w, minZ: z - d, maxZ: z + d });
    };
    let lit = 0;
    const shadow = (n: number, x: number, z: number, yaw: number, length: number, width: number, y = s.road) => {
      // the sun stands high on the left, so the shadow lies a little to the right and towards the shop
      shade.q.setFromAxisAngle(UP, yaw);
      shade.m.compose(shade.p.set(x + 0.25, y + 0.012, z - 0.32), shade.q, shade.s.set(length + 0.9, 1, width + 0.85));
      shadows.setMatrixAt(n, shade.m);
    };

    // ---- Day / Sunset / Night live sky & lighting controller
    const tm = timeModeRef.current;
    let targetNight = nightRef.current ? 1 : 0;
    let targetSunset = 0;
    if (tm === 'day') {
      targetNight = 0;
      targetSunset = 0;
    } else if (tm === 'sunset') {
      targetNight = 0.24;
      targetSunset = 1.0;
    } else if (tm === 'night') {
      targetNight = 1;
      targetSunset = 0;
    } else if (tm === 'cycle') {
      // Smooth 180-second Day -> Golden Sunset -> Night -> Golden Dawn cycle
      const phase = ((clock.elapsedTime / 180) % 1) * Math.PI * 2;
      const sunHeight = Math.cos(phase); // +1 noon, 0 horizon, -1 midnight
      targetNight = THREE.MathUtils.clamp(-sunHeight * 1.15 + 0.15, 0, 1);
      targetSunset = Math.exp(-Math.pow(sunHeight / 0.34, 2));
    }
    const prevMood = skyMoodRef.current;
    const smoothRate = 1 - Math.exp(-3.2 * dt);
    const nextNight = prevMood.night + (targetNight - prevMood.night) * smoothRate;
    const nextSunset = prevMood.sunset + (targetSunset - prevMood.sunset) * smoothRate;
    if (Math.abs(nextNight - prevMood.night) > 0.0015 || Math.abs(nextSunset - prevMood.sunset) > 0.0015) {
      prevMood.night = nextNight;
      prevMood.sunset = nextSunset;
      setSkyMood(nextNight, nextSunset);
    }
    const duskHeadlights = prevMood.night > 0.45 || prevMood.sunset > 0.55;

    const mapDots: MapCarDot[] | null = mapCarsRef ? [] : null;
    const obstacles: typeof garage.trafficObstacles = [];

    place.begin(camera);
    garage.cars.forEach((c, i) => {
      const x = c.away ? 9999 : c.x;
      if (c !== garage.driving && !c.away) {
        garage.settleSuspension(c, dt);
      }
      const cy = Number.isNaN(c.y) ? groundAt(c.x, c.z) : c.y;
      place.car(c.model, c.color, x, c.z, c.yaw, c.driven, c.steer, cy, c.pitch, c.roll, c.rearDriven, c.wheelLift, c.dirt);
      shadow(i, x, c.z, c.yaw, c.size.length, c.size.width, cy);
      if (mapDots && !c.away && c !== garage.driving) mapDots.push({ x: c.x, z: c.z, own: true });
    });
    garage.tow(me);
    garage.clear = true;
    const heard: Parameters<StreetSound['cars']>[0] = traffic.cars.map((c, i) => {
      const { x, z, yaw, steer } = traffic.place(c);
      place.car(c.model, c.color, x, z, yaw, c.driven, steer);
      obstacles.push({ x, z, yaw, length: c.length, width: c.width });
      if (mapDots) mapDots.push({ x, z });
      const blink = traffic.blinks(c);
      if (blink) {
        shade.q.setFromAxisAngle(UP, yaw);
        const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
        for (const end of [1, -1]) {
          const [high, inX, inZ] = INDICATOR[c.model] ?? [0.66, 0.03, 0.2];
          const [ax, az] = [end * (c.length / 2 - inX), blink * (c.width / 2 - inZ)];
          shade.m.compose(shade.p.set(x + ax * cos + az * sin, s.road + high, z - ax * sin + az * cos), shade.q, shade.s.set(1, 1, 1));
          blinkers.setMatrixAt(lit++, shade.m);
        }
      }
      shadow(s.parked.length + i, x, z, yaw, c.length, c.width);
      if (x > -8 && x < 15 && z > 19 && z < 24.2) garage.clear = false;
      solid(x, z, yaw, c.length, c.width);
      if (c.model === 'avtobus') {
        if (c.stood > 0 && !busStood.current) sound.street?.brake(x, z);
        busStood.current = c.stood > 0;
      }
      return { x, z, v: c.v, model: c.model };
    });
    const firstTown = s.parked.length + traffic.cars.length;
    town.cars.forEach((c, i) => {
      const { x, z, yaw, steer } = town.place(c);
      place.car(c.model, c.color, x, z, yaw, c.driven, steer);
      obstacles.push({ x, z, yaw, length: c.length, width: c.width });
      if (mapDots) mapDots.push({ x, z });
      shadow(firstTown + i, x, z, yaw, c.length, c.width);
      solid(x, z, yaw, c.length, c.width);
      heard.push({ x, z, v: c.v, model: c.model });
    });

    // ---- Online Players' Real 3D BMW/Mercedes Cars (any Garage model & paint color!)
    let shadowIdx = firstTown + town.cars.length;
    let headCount = 0;
    for (const rc of garage.remoteCars.values()) {
      const spec = s.cars[rc.model];
      if (!spec) continue;
      place.car(rc.model, rc.color, rc.x, rc.z, rc.yaw, rc.driven, 0, rc.y);
      if (shadowIdx < shadows.instanceMatrix.count) {
        shadow(shadowIdx++, rc.x, rc.z, rc.yaw, spec.length, spec.width, rc.y);
      }
      if (mapDots) mapDots.push({ x: rc.x, z: rc.z, own: true });
      heard.push({ x: rc.x, z: rc.z, v: Math.abs(rc.v), model: rc.model });
      if (duskHeadlights && headCount + 2 <= headLights.instanceMatrix.count) {
        const [rcos, rsin] = [Math.cos(rc.yaw), Math.sin(rc.yaw)];
        const [rhigh, rinX] = INDICATOR[rc.model] ?? [0.66, 0.05, 0.2];
        shade.q.setFromAxisAngle(UP, rc.yaw);
        for (const side of [-1, 1]) {
          const ax = spec.length / 2 - rinX * 0.25;
          const az = side * Math.max(0.28, spec.width / 2 - 0.30);
          shade.m.compose(
            shade.p.set(rc.x + ax * rcos + az * rsin, rc.y + rhigh + 0.03, rc.z - ax * rsin + az * rcos),
            shade.q,
            shade.s.set(1, 1, 1)
          );
          headLights.setMatrixAt(headCount++, shade.m);
        }
      }
    }
    // Clear unused remote shadow slots
    for (let si = shadowIdx; si < shadows.instanceMatrix.count; si++) {
      shadow(si, 9999, 9999, 0, 1, 1, s.road);
    }
    garage.trafficObstacles = obstacles;

    if (mapCarsRef && mapDots) mapCarsRef.current = mapDots;

    // ---- Player Driven Car Lights (Brake, Reverse, Q/E/X Signals, Night Headlight Beam) & Drift/Crash FX
    const mine = garage.driving;
    const fx = driftFx.current;
    let brakeCount = 0;
    let revCount = 0;
    if (mine) {
      const speed = Math.hypot(mine.vx, mine.vz);
      sound.street?.skid(mine.drift, speed);
      if (mine.curbBump > 0.16) sound.street?.curbBump(mine.curbBump);
      if (mine.crashImpact > 0.14) sound.street?.crash(mine.crashImpact);

      const [cos, sin] = [Math.cos(mine.yaw), Math.sin(mine.yaw)];
      const [high, inX, inZ] = INDICATOR[mine.model] ?? [0.66, 0.05, 0.2];
      const cy = Number.isNaN(mine.y) ? s.road : mine.y;
      shade.q.setFromAxisAngle(UP, mine.yaw);

      // Glowing red brake lights (tucked cleanly inside rear taillight clusters)
      if (mine.braking) {
        for (const side of [-1, 1]) {
          const ax = -(mine.size.length / 2 - inX * 0.25);
          const az = side * Math.max(0.28, mine.size.width / 2 - 0.31);
          shade.m.compose(
            shade.p.set(mine.x + ax * cos + az * sin, cy + high + 0.075, mine.z - ax * sin + az * cos),
            shade.q,
            shade.s.set(1, 1, 1)
          );
          brakeLights.setMatrixAt(brakeCount++, shade.m);
        }
      }

      // Glowing white reverse lights
      if (mine.reversing) {
        for (const side of [-1, 1]) {
          const ax = -(mine.size.length / 2 - inX * 0.25);
          const az = side * Math.max(0.2, mine.size.width / 2 - 0.44);
          shade.m.compose(
            shade.p.set(mine.x + ax * cos + az * sin, cy + high + 0.02, mine.z - ax * sin + az * cos),
            shade.q,
            shade.s.set(1, 1, 1)
          );
          reverseLights.setMatrixAt(revCount++, shade.m);
        }
      }

      // Player's Q/E/X turn signals & hazard blinkers (1.6 Hz)
      if (mine.signal !== 0 && Math.floor(clock.elapsedTime * 3.2) % 2 === 0) {
        const sides = mine.signal === 2 ? [-1, 1] : [mine.signal];
        for (const side of sides) {
          for (const end of [1, -1]) {
            const ax = end * (mine.size.length / 2 - inX);
            const az = side * (mine.size.width / 2 - inZ);
            shade.m.compose(
              shade.p.set(mine.x + ax * cos + az * sin, cy + high, mine.z - ax * sin + az * cos),
              shade.q,
              shade.s.set(1, 1, 1)
            );
            blinkers.setMatrixAt(lit++, shade.m);
          }
        }
      }

      // Headlights & dynamic road SpotLight beam (auto at night/sunset or toggled via L)
      const lightsOn = mine.headlightsOverride ?? duskHeadlights;
      if (lightsOn) {
        for (const side of [-1, 1]) {
          const ax = mine.size.length / 2 - inX * 0.25;
          const az = side * Math.max(0.28, mine.size.width / 2 - 0.30);
          shade.m.compose(
            shade.p.set(mine.x + ax * cos + az * sin, cy + high + 0.03, mine.z - ax * sin + az * cos),
            shade.q,
            shade.s.set(1, 1, 1)
          );
          headLights.setMatrixAt(headCount++, shade.m);
        }
      }
      if (beamLightRef.current) {
        beamLightRef.current.visible = lightsOn;
        if (lightsOn) {
          const frontDist = mine.size.length / 2 + 0.15;
          beamLightRef.current.position.set(mine.x + frontDist * cos, cy + high + 0.12, mine.z - frontDist * sin);
          beamTargetObj.position.set(mine.x + (frontDist + 16) * cos, cy - 0.2, mine.z - (frontDist + 16) * sin);
          beamTargetObj.updateMatrixWorld();
        }
      }

      if (mine.drift > 0.22 && speed > 2.4) {
        const spec = s.cars[mine.model];
        const rearAx = spec.axles[0];
        const track = spec.track;
        const velYaw = Math.atan2(-mine.vz, mine.vx);

        fx.skidTimer += dt;
        if (fx.skidTimer >= 0.032) {
          fx.skidTimer = 0;
          for (const side of [1, -1]) {
            const wx = mine.x + rearAx * cos + side * track * sin;
            const wz = mine.z - rearAx * sin + side * track * cos;
            const wy = groundAt(wx, wz) + 0.015;
            shade.q.setFromAxisAngle(UP, velYaw);
            shade.m.compose(shade.p.set(wx, wy, wz), shade.q, shade.s.set(0.55 + speed * 0.035, 1, spec.tyre * 1.15));
            skids.setMatrixAt(fx.skidCursor, shade.m);
            fx.skidCursor = (fx.skidCursor + 1) % SKID_MAX;
            fx.skidCount = Math.min(SKID_MAX, fx.skidCount + 1);
          }
          skids.count = fx.skidCount;
          skids.visible = fx.skidCount > 0;
          skids.instanceMatrix.needsUpdate = true;
        }

        fx.smokeTimer += dt;
        if (fx.smokeTimer >= 0.045) {
          fx.smokeTimer = 0;
          for (const side of [1, -1]) {
            const wx = mine.x + rearAx * cos + side * track * sin;
            const wz = mine.z - rearAx * sin + side * track * cos;
            const wy = groundAt(wx, wz) + 0.14;
            if (fx.puffs.length >= SMOKE_MAX) fx.puffs.shift();
            fx.puffs.push({
              x: wx + (Math.random() - 0.5) * 0.18,
              y: wy,
              z: wz + (Math.random() - 0.5) * 0.18,
              vx: -mine.vx * 0.08 + (Math.random() - 0.5) * 0.5,
              vy: 0.55 + Math.random() * 0.55 + mine.drift * 0.4,
              vz: -mine.vz * 0.08 + (Math.random() - 0.5) * 0.5,
              age: 0,
              life: 0.55 + Math.random() * 0.35,
              size: 0.45 + mine.drift * 0.65
            });
          }
        }
      }
    } else {
      sound.street?.skid(0, 0);
      if (beamLightRef.current) beamLightRef.current.visible = false;
    }

    brakeLights.count = brakeCount;
    brakeLights.visible = brakeCount > 0;
    if (brakeCount > 0) brakeLights.instanceMatrix.needsUpdate = true;
    reverseLights.count = revCount;
    reverseLights.visible = revCount > 0;
    if (revCount > 0) reverseLights.instanceMatrix.needsUpdate = true;
    headLights.count = headCount;
    headLights.visible = headCount > 0;
    if (headCount > 0) headLights.instanceMatrix.needsUpdate = true;

    // Update smoke puffs
    if (fx.puffs.length > 0) {
      let alive = 0;
      for (let i = 0; i < fx.puffs.length; i++) {
        const p = fx.puffs[i];
        p.age += dt;
        if (p.age >= p.life) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy *= Math.exp(-1.5 * dt);
        const t = p.age / p.life;
        const sc = p.size * (0.55 + t * 2.1) * (1 - t * 0.55);
        shade.q.identity();
        shade.m.compose(shade.p.set(p.x, p.y, p.z), shade.q, shade.s.set(sc, sc * 0.72, sc));
        smokeMesh.setMatrixAt(alive, shade.m);
        fx.puffs[alive++] = p;
      }
      fx.puffs.length = alive;
      smokeMesh.count = alive;
      smokeMesh.visible = alive > 0;
      smokeMesh.instanceMatrix.needsUpdate = true;
    } else if (smokeMesh.visible) {
      smokeMesh.count = 0;
      smokeMesh.visible = false;
    }

    for (const c of garage.cars) if (c.by) heard.push({ x: c.x, z: c.z, v: Math.abs(c.v), model: c.model });
    if (mine) heard.push({ x: mine.x, z: mine.z, v: Math.hypot(mine.vx, mine.vz), model: mine.model, gears: true });
    blinkers.count = lit;
    blinkers.visible = lit > 0;
    blinkers.instanceMatrix.needsUpdate = true;
    if (sound.street) {
      const e = camera.matrixWorld.elements;
      sound.street.listen(me.x, 1.6, me.z, e[0], e[2], insideShop(me), gate.open);
      sound.street.cars(heard);
    }
    place.end();
    shadows.instanceMatrix.needsUpdate = true;

    const on = traffic.lamps;
    const now = on.m + on.c + on.a + on.b;
    if (shown.current !== now) {
      shown.current = now;
      for (const [name, { material }] of lamps) {
        const color = name[1] as 'r' | 'y' | 'g';
        const lit = on[name[0] as Road] === color;
        material.color.set(lit ? LIT[color] : DIM[color]).multiplyScalar(lit ? 2.2 : 1);
      }
    }
  });

  return (
    <group name="Outdoors">
      {room.get('street')!.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={mats.baked(p.material, 'street')} />
      ))}
      {room.get('city')!.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={mats.baked(p.material, 'city')} />
      ))}
      {room.get('district')!.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={mats.baked(p.material, 'district')} />
      ))}
      {['things', 'places'].flatMap((name) =>
        room.get(name)!.map((p) => <mesh key={`${name}-${p.material}`} geometry={p.geometry} material={mats.street(p.material)} />)
      )}
      {[...lamps].map(([name, l]) => (
        <mesh key={name} geometry={l.geometry} material={l.material} />
      ))}
      <primitive object={trees} />
      <primitive object={fleet.group} />
      <primitive object={beamTargetObj} />
      <spotLight
        ref={beamLightRef}
        visible={false}
        color="#fff6e0"
        intensity={48}
        distance={36}
        angle={0.58}
        penumbra={0.55}
        decay={1.4}
        target={beamTargetObj}
      />
      <Passers crowd={crowd} seated={quality === 'high' ? 11 : 6} groundAt={groundAt} />
      <CarServiceHub roadY={s.road} garage={garage} />
      <Boards night={night} />
      {snow ? <Snowfall night={night} quality={quality} /> : <Fountain night={night} />}
      <Plane night={night} sound={sound} />
      <mesh ref={sky} name="sky" geometry={room.get('backdrop')![0].geometry} material={mats.backdrop} renderOrder={-10} frustumCulled={false} />
    </group>
  );
};
