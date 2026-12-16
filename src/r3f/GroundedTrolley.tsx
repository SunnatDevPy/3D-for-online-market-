import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ProductDTO } from '../integrations/posContract';
import { SingleGltfProduct } from './GltfProductCache';
import { insideShop } from '../world/city';
import type { CollisionWorld } from '../world/CollisionWorld';
import { getCozySignTexture, getSoftShadowTexture } from './StoreTextures';

export interface TrolleyVisualItem {
  id: number;
  product: ProductDTO;
  slotIndex: number;
  rotY: number;
}

const W = 0.54;
/** Length: the real shop uses deep trolleys, not hand-cart ones */
const D = 0.86;
const BASKET_H = 0.3;

/** Places in the basket: the bottom fills up first, from the front to the handle. */
const CART_SLOTS: Array<[number, number, number]> = [0.03, 0.11, 0.19].flatMap((y, layer) =>
  [-0.3, -0.15, 0, 0.15, 0.3].flatMap((z) =>
    [-0.15, 0, 0.15].map((x): [number, number, number] => [x + (layer % 2) * 0.03, y, z + (layer % 2) * 0.04])
  )
);

const CHROME = { color: '#e2e8f0', roughness: 0.24, metalness: 0.88 };

/** All wires and tubes of the trolley in one piece: one draw call instead of a hundred. */
function wireGeometry(): { basket: THREE.BufferGeometry; frame: THREE.BufferGeometry } {
  const up = new THREE.Vector3(0, 1, 0);
  const tube = (a: number[], b: number[], r: number, seg = 6) => {
    const p = new THREE.Vector3().fromArray(a);
    const q = new THREE.Vector3().fromArray(b);
    const dir = q.clone().sub(p);
    const g = new THREE.CylinderGeometry(r, r, dir.length(), seg, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()));
    const c = p.add(q).multiplyScalar(0.5);
    return g.translate(c.x, c.y, c.z);
  };
  const wire = 0.0034;
  const x = W / 2;
  const z0 = -D / 2;
  const z1 = D / 2;
  // the front leans forward and the sides open upwards, as on a real trolley
  const at = (y: number) => {
    const t = y / BASKET_H;
    return { x: x - 0.035 * (1 - t), z0: z0 + 0.07 * (1 - t), z1 };
  };
  const basket: THREE.BufferGeometry[] = [];
  for (const y of [0.005, 0.06, 0.12, 0.18, 0.24, BASKET_H]) {
    const r = y === BASKET_H ? 0.0075 : wire;
    const c = at(y);
    basket.push(
      tube([-c.x, y, c.z0], [c.x, y, c.z0], r),
      tube([-c.x, y, c.z1], [c.x, y, c.z1], r),
      tube([-c.x, y, c.z0], [-c.x, y, c.z1], r),
      tube([c.x, y, c.z0], [c.x, y, c.z1], r)
    );
  }
  const lo = at(0.005);
  const hi = at(BASKET_H);
  for (let i = 0; i <= 10; i++) {
    const k = -1 + i / 5;
    basket.push(
      tube([lo.x * k, 0.005, lo.z0], [lo.x * k, 0.005, z1], wire),
      tube([lo.x * k, 0.005, lo.z0], [hi.x * k, BASKET_H, hi.z0], wire),
      tube([lo.x * k, 0.005, z1], [hi.x * k, BASKET_H, z1], wire)
    );
  }
  for (let i = 1; i < 16; i++) {
    const k = i / 16;
    const a = THREE.MathUtils.lerp(lo.z0, z1, k);
    const b = THREE.MathUtils.lerp(hi.z0, z1, k);
    if (i % 2 === 0) basket.push(tube([-lo.x, 0.005, a], [lo.x, 0.005, a], wire));
    for (const s of [-1, 1]) basket.push(tube([s * lo.x, 0.005, a], [s * hi.x, BASKET_H, b], wire));
  }
  const frame: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const f = s * (x - 0.05);
    frame.push(
      tube([f, 0.12, z0 + 0.08], [f, 0.14, z1 - 0.04], 0.011, 10),
      tube([f, 0.14, z1 - 0.04], [f, 0.6, z1 - 0.1], 0.013, 10),
      tube([f, 0.6, z1 - 0.1], [s * (x - 0.01), 1.0, z1 + 0.07], 0.013, 10),
      tube([f, 0.6, z1 - 0.1], [f, 0.62, z0 + 0.2], 0.01, 10),
      tube([f, 0.13, z0 + 0.24], [f, 0.61, z0 + 0.36], 0.01, 10)
    );
  }
  frame.push(
    tube([-x + 0.05, 0.12, z0 + 0.08], [x - 0.05, 0.12, z0 + 0.08], 0.011, 10),
    tube([-x + 0.05, 0.14, z1 - 0.04], [x - 0.05, 0.14, z1 - 0.04], 0.011, 10)
  );
  // rack under the basket
  for (let i = 1; i < 8; i++) {
    const k = THREE.MathUtils.lerp(-x + 0.05, x - 0.05, i / 8);
    frame.push(tube([k, 0.13, z0 + 0.08], [k, 0.15, z1 - 0.04], 0.0035));
  }
  const done = { basket: mergeGeometries(basket)!, frame: mergeGeometries(frame)! };
  [...basket, ...frame].forEach((g) => g.dispose());
  return done;
}

export const CART_SLOT_COUNT = CART_SLOTS.length;

export interface TrolleyControlHandle {
  getDropTarget(): THREE.Vector3;
  triggerBounce(): void;
  snap(pos: THREE.Vector3, yaw: number): void;
}

interface GroundedTrolleyProps {
  visible: boolean;
  items: TrolleyVisualItem[];
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  playerYawRef: React.MutableRefObject<number>;
  speedRatioRef: React.MutableRefObject<number>;
  controlRef: React.MutableRefObject<TrolleyControlHandle | null>;
  highQuality: boolean;
  collision: CollisionWorld;
}

/** It waits here, beside the entrance, while the shopper is in the street. */
const PARKED = { x: 2.75, z: 7.0 };
const DOOR_Z = 8.1;
const outside = (p: THREE.Vector3) => p.z > DOOR_Z || !insideShop(p);
const RADIUS = 0.34;

/**
 * Floor-grounded 4-wheel supermarket shopping trolley (y = 0 always!).
 * Rolls smoothly ahead of the shopper with spinning rubber casters, cozy rounded edges,
 * and a soft painted shadow beneath the cart.
 */
export const GroundedTrolley: React.FC<GroundedTrolleyProps> = ({
  visible,
  items,
  playerPosRef,
  playerYawRef,
  speedRatioRef,
  controlRef,
  highQuality,
  collision
}) => {
  const { size } = useThree();
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);
  const rootRef = useRef<THREE.Group>(null);
  const basketRef = useRef<THREE.Group>(null);
  const wheelRefs = useRef<Array<THREE.Mesh | null>>([]);

  /** Place in front of the shopper, pushed out of walls and fixtures. */
  const goal = (p: THREE.Vector3, yaw: number) => {
    if (outside(p)) return PARKED;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const r = collision.resolve(
      p.x + fwdX * forwardDist - fwdZ * sideOffset,
      Math.min(p.z + fwdZ * forwardDist + fwdX * sideOffset, DOOR_Z),
      RADIUS
    );
    return Math.hypot(r.x - p.x, r.z - p.z) < 1.6 ? r : { x: p.x, z: p.z };
  };
  const goalRef = useRef(goal);
  goalRef.current = goal;

  const curPos = useRef(new THREE.Vector3(PARKED.x, 0, PARKED.z));
  const curYaw = useRef(0);
  const rollAngle = useRef(0);
  const recoil = useRef(0);
  const recoilVel = useRef(0);

  const aspect = size.width / Math.max(1, size.height);
  const sideOffset = aspect < 0.85 ? 0.0 : aspect < 1.25 ? 0.14 : 0.22;
  const forwardDist = aspect < 0.85 ? 1.16 : 1.1;

  const wires = useMemo(wireGeometry, []);
  useEffect(
    () => () => {
      wires.basket.dispose();
      wires.frame.dispose();
    },
    [wires]
  );
  const plateTex = useMemo(
    () => getCozySignTexture("OKA GO'SHT", 'AYNEX 3D', '#b8292f', '#fef08a'),
    []
  );

  useEffect(() => {
    controlRef.current = {
      getDropTarget() {
        const out = new THREE.Vector3(0, 0.16, 0);
        if (basketRef.current) {
          basketRef.current.updateWorldMatrix(true, false);
          return basketRef.current.localToWorld(out);
        }
        return curPos.current.clone().add(new THREE.Vector3(0, 0.8, 0));
      },
      triggerBounce() {
        recoilVel.current -= 0.45;
      },
      snap(pos: THREE.Vector3, yaw: number) {
        const g = goalRef.current(pos, yaw);
        curPos.current.set(g.x, 0, g.z);
        curYaw.current = yaw;
        if (rootRef.current) {
          rootRef.current.position.set(curPos.current.x, 0, curPos.current.z);
          rootRef.current.rotation.set(0, curYaw.current, 0);
        }
      }
    };
  }, [controlRef]);

  useFrame((_, dt) => {
    if (!rootRef.current || !visible) return;
    const clampedDt = Math.min(0.05, dt);

    const p = playerPosRef.current;
    const yaw = playerYawRef.current;
    const { x: tx, z: tz } = goalRef.current(p, yaw);
    const parked = outside(p);

    const prevX = curPos.current.x;
    const prevZ = curPos.current.z;
    const alpha = 1 - Math.exp(-13 * clampedDt);
    let dx = (tx - curPos.current.x) * alpha;
    let dz = (tz - curPos.current.z) * alpha;
    const step = Math.hypot(dx, dz);
    const most = 5.5 * clampedDt; // rolls up to the shopper at the door instead of jumping there
    if (step > most) {
      dx *= most / step;
      dz *= most / step;
    }
    curPos.current.x += dx;
    curPos.current.z += dz;

    let yawDiff = (parked ? 0 : yaw) - curYaw.current;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    curYaw.current += yawDiff * (1 - Math.exp(-11 * clampedDt));

    rootRef.current.position.set(curPos.current.x, 0, curPos.current.z);
    rootRef.current.rotation.set(0, curYaw.current, 0);

    // Spin wheels proportionally to floor travel
    const moved = Math.hypot(curPos.current.x - prevX, curPos.current.z - prevZ);
    rollAngle.current += moved / 0.048;
    for (const w of wheelRefs.current) {
      if (w) w.rotation.x = rollAngle.current;
    }

    // Spring-damper basket recoil
    const accel = -135 * recoil.current - 13 * recoilVel.current;
    recoilVel.current += accel * clampedDt;
    recoil.current += recoilVel.current * clampedDt;

    const micro = speedRatioRef.current > 0.08 ? Math.sin(rollAngle.current * 0.45) * 0.003 : 0;
    if (basketRef.current) {
      basketRef.current.position.y = 0.62 + recoil.current * 0.42 + micro;
    }
  });

  const w = W;
  const d = D;
  const wheelR = 0.052;
  const wheelCoords: Array<[number, number]> = [
    [-w / 2 + 0.05, -d / 2 + 0.1],
    [w / 2 - 0.05, -d / 2 + 0.1],
    [-w / 2 + 0.05, d / 2 - 0.05],
    [w / 2 - 0.05, d / 2 - 0.05]
  ];

  return (
    <group ref={rootRef} visible={visible} position={[PARKED.x, 0, PARKED.z]}>
      {/* Soft shadow directly under rolling cart */}
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[w * 1.9, d * 1.5]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} color="#000000" />
      </mesh>

      {/* 4 Caster Wheels touching y = 0 */}
      {wheelCoords.map(([wx, wz], idx) => (
        <group key={idx}>
          <mesh position={[wx, wheelR + 0.032, wz]}>
            <boxGeometry args={[0.024, 0.074, 0.028]} />
            <meshStandardMaterial color="#3f3f46" roughness={0.45} metalness={0.5} />
          </mesh>
          <mesh
            ref={(el) => {
              wheelRefs.current[idx] = el;
            }}
            position={[wx, wheelR, wz]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow={highQuality}
          >
            <cylinderGeometry args={[wheelR, wheelR, 0.026, 12]} />
            <meshStandardMaterial color="#18181b" roughness={0.85} />
          </mesh>
        </group>
      ))}

      <mesh geometry={wires.frame} castShadow={highQuality}>
        <meshStandardMaterial {...CHROME} side={THREE.DoubleSide} />
      </mesh>

      {/* Chrome Wire Basket + Piled GLTF Products */}
      <group ref={basketRef} position={[0, 0.62, 0]}>
        <mesh geometry={wires.basket}>
          <meshStandardMaterial {...CHROME} />
        </mesh>

        {/* Cozy Rounded Red Corner Bumpers */}
        {[-w / 2, w / 2].map((sx) =>
          [-d / 2, d / 2].map((sz) => (
            <RoundedBox
              key={`${sx}-${sz}`}
              args={[0.03, 0.034, 0.03]}
              radius={0.008}
              smoothness={2}
              position={[sx, BASKET_H, sz]}
            >
              <meshStandardMaterial color="#b8292f" roughness={0.38} />
            </RoundedBox>
          ))
        )}

        {/* Real Stylized GLTF Products Piled Inside Trolley */}
        <group position={[0, 0.015, 0]}>
          {items.map((entry) => {
            const slot = CART_SLOTS[entry.slotIndex % CART_SLOTS.length];
            return (
              <SingleGltfProduct
                key={entry.id}
                product={entry.product}
                position={slot}
                rotation={[0.08, entry.rotY, -0.06]}
                scale={0.72}
              />
            );
          })}
        </group>
      </group>

      {/* Cozy Rounded Deep-Red Push Handlebar */}
      <mesh position={[0, 1.0, d / 2 + 0.07]} rotation={[0, 0, Math.PI / 2]} castShadow={highQuality}>
        <capsuleGeometry args={[0.019, w + 0.02, 6, 12]} />
        <meshStandardMaterial color="#b8292f" roughness={0.35} />
      </mesh>
      {[-w / 2 + 0.02, w / 2 - 0.02].map((sx) => (
        <RoundedBox
          key={sx}
          args={[0.024, 0.095, 0.055]}
          radius={0.008}
          smoothness={2}
          position={[sx, 0.96, d / 2 + 0.05]}
          rotation={[0.48, 0, 0]}
        >
          <meshStandardMaterial color="#b8292f" roughness={0.35} />
        </RoundedBox>
      ))}
      <RoundedBox
        args={[0.25, 0.066, 0.012]}
        radius={0.005}
        smoothness={2}
        position={[0, 0.955, d / 2 + 0.052]}
        rotation={[-0.35, 0, 0]}
      >
        <meshStandardMaterial map={plateTex} roughness={0.35} />
      </RoundedBox>
    </group>
  );
};
