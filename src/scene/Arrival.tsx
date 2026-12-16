import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { settings } from '../core/settings';
import type { SoundManager } from '../audio/SoundManager';
import { EYE_HEIGHT, START, START_PITCH, type StoreLayoutResult } from '../r3f/StoreLayoutData';
import { Figure } from './People';

const LANE_Z = 22.1;
const FROM_X = 11.2;
const RADIUS = 4.2;
const TURN_SPEED = 3.4;
const CRUISE = 7.5;
const BRAKE = 2.6;
/** Seconds after the car has stopped */
const OUT_AT = 0.55;
const OUT_TAKES = 0.75;
const PACE = 2.1;
const SWOOP = 1.5;

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * The beginning: the shopper's car comes along the road and parks, the shopper gets out and walks to the door.
 * Then the picture slips behind the shopper's eyes and the game begins.
 */
export const Arrival: React.FC<{ layout: StoreLayoutResult; sound: SoundManager; onDone: () => void }> = ({ layout, sound, onDone }) => {
  const { garage, groundAt } = layout;
  const car = garage.cars[0];
  const figure = useMemo(() => {
    const f = new Figure('head_man', 'torso_jacket', '#2f4a6d');
    f.root.visible = false;
    return f;
  }, []);
  const s = useRef({ way: 0, v: CRUISE, stopped: -1, waited: 0, door: 0, phase: 0, done: false });
  const t = useMemo(
    () => ({ look: new THREE.Vector3(FROM_X, 0.8, LANE_Z), eye: new THREE.Vector3(), from: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0), e: new THREE.Euler() }),
    []
  );

  useEffect(() => {
    garage.hold = [{ x: FROM_X + 8, z: LANE_Z }];
    car.away = true;
    return () => {
      garage.hold = [];
      car.away = false;
      garage.goHome(car);
      figure.dispose();
    };
  }, [garage, car, figure]);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const v = s.current;
    if (v.done) return;
    const { x: homeX, z: homeZ } = car.home;
    const straight = FROM_X - homeX - RADIUS;
    const arc = (RADIUS * Math.PI) / 2;
    const total = straight + arc + (LANE_Z - RADIUS - homeZ);

    // ---- the car
    if (v.stopped < 0) {
      v.waited += dt;
      if (car.away && !garage.clear && v.waited < 4) v.v = CRUISE;
      else {
        car.away = false;
        const left = total - v.way;
        const top = Math.min(CRUISE, v.way < straight ? Math.sqrt(TURN_SPEED ** 2 + 2 * BRAKE * (straight - v.way)) : TURN_SPEED, Math.sqrt(2 * BRAKE * Math.max(left, 0)) + 0.12);
        v.v += (top - v.v) * (1 - Math.exp(-9 * dt));
        const step = Math.min(v.v * dt, left);
        v.way += step;
        car.v = v.v;
        car.driven += step;
        if (v.way < straight) Object.assign(car, { x: FROM_X - v.way, z: LANE_Z, yaw: Math.PI, steer: 0 });
        else if (v.way < straight + arc) {
          const a = (v.way - straight) / RADIUS;
          // to the right of somebody who drives to -x lies -z
          Object.assign(car, { x: homeX + RADIUS * (1 - Math.sin(a)), z: LANE_Z - RADIUS * (1 - Math.cos(a)), yaw: Math.PI - a, steer: -0.5 * Math.sin(Math.min(1, a * 3) * (Math.PI / 2)) });
        } else Object.assign(car, { x: homeX, z: LANE_Z - RADIUS - (v.way - straight - arc), yaw: Math.PI / 2, steer: 0 });
        if (left < 0.02) {
          garage.goHome(car);
          v.stopped = 0;
        }
      }
    } else v.stopped += dt;

    // ---- the shopper: out on the left side, round the front of the car, to the door
    const side = homeX - car.size.width / 2 - 0.5;
    const path = [[side, homeZ - 0.25], [side, homeZ - car.size.length / 2 - 0.55], START];
    const f = figure.root;
    let walked = 0;
    let length = 0;
    for (let i = 1; i < path.length; i++) length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    const out = v.stopped - OUT_AT;
    if (out > 0) {
      if (v.door === 0) {
        v.door = 1;
        sound.playCarDoor(true);
      }
      f.visible = true;
      const up = smooth(Math.min(1, out / OUT_TAKES));
      walked = Math.min(length, Math.max(0, out - OUT_TAKES) * PACE);
      if (v.door === 1 && walked > 0.5) {
        v.door = 2;
        sound.playCarDoor(false);
      }
      let [x, z] = path[0];
      let yaw = -Math.PI / 2;
      let rest = walked;
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1], path[i]];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (rest > 0) {
          const k = Math.min(1, rest / d);
          [x, z] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
          yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
        }
        rest -= d;
      }
      // out of the seat: from the middle of the car sideways, and up
      f.position.set(x + (1 - up) * 0.55, groundAt(x, z), z);
      const turn = Math.atan2(Math.sin(yaw - f.rotation.y), Math.cos(yaw - f.rotation.y));
      f.rotation.y = walked > 0 ? f.rotation.y + turn * (1 - Math.exp(-7 * dt)) : -Math.PI / 2;
      if (up < 1) {
        figure.sit();
        const [l, r] = figure.leg;
        for (const leg of [l, r]) {
          leg.upper.position.y = 0.4 + 0.525 * up;
          leg.upper.rotation.x = -1.5 * (1 - up);
          leg.lower.rotation.x = 1.46 * (1 - up);
        }
        figure.body.position.y = 0.42 + 0.52 * up;
        figure.body.rotation.x = 0.5 * Math.sin(up * Math.PI);
      } else {
        figure.stand();
        figure.body.rotation.x = 0;
        const moves = walked > 0 && walked < length;
        if (moves) v.phase += PACE * dt * 4.4;
        figure.walk(v.phase, moves ? 1 : 0);
      }
      if (walked > 0 && walked < length && Math.floor(v.phase / Math.PI) !== Math.floor((v.phase - PACE * dt * 4.4) / Math.PI)) sound.playFootstep(settings().snow);
    }

    // ---- the camera: waits near the door, then slips into the shopper
    const goal = out > 0 ? t.eye.set(f.position.x, 1.0, f.position.z) : t.eye.set(car.away ? FROM_X : car.x, 0.35, car.away ? LANE_Z : car.z);
    t.look.lerp(goal, 1 - Math.exp(-5 * dt));
    const drift = Math.min(1, (v.waited + Math.max(0, v.stopped)) / 8);
    camera.position.set(4.3 - 1.1 * drift, 1.05 + 0.35 * drift, 13.2 - 0.5 * drift);
    const left = length - walked;
    const k = out > OUT_TAKES ? smooth(Math.max(0, Math.min(1, 1 - left / (PACE * SWOOP)))) : 0;
    camera.quaternion.setFromRotationMatrix(t.m.lookAt(camera.position, t.look, t.up));
    if (k > 0) {
      t.eye.set(START[0], groundAt(...START) + EYE_HEIGHT, START[1]);
      // a bow round the back of the shopper, not through the face
      t.from.copy(camera.position).lerp(t.eye, k);
      t.from.z += Math.sin(k * Math.PI) * 1.5;
      camera.position.copy(t.from);
      camera.quaternion.slerp(t.q.setFromEuler(t.e.set(START_PITCH, 0, 0, 'YXZ')), k);
      f.visible = camera.position.distanceTo(f.position) > 1.75;
    }
    if (left < 0.01 && out > OUT_TAKES) {
      v.done = true;
      onDone();
    }
  });

  return <primitive object={figure.root} />;
};
