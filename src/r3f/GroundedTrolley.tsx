import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { ProductDTO } from '../integrations/posContract';
import { SingleGltfProduct } from './GltfProductCache';
import type { CollisionWorld } from '../world/CollisionWorld';
import { getCozySignTexture, getSoftShadowTexture } from './StoreTextures';

export interface TrolleyVisualItem {
  id: number;
  product: ProductDTO;
  slotIndex: number;
  rotY: number;
}

const CART_SLOTS: Array<[number, number, number]> = [
  [-0.14, 0.03, -0.1],
  [0.0, 0.03, -0.1],
  [0.14, 0.03, -0.1],
  [-0.14, 0.03, 0.06],
  [0.0, 0.03, 0.06],
  [0.14, 0.03, 0.06],
  [-0.12, 0.1, -0.04],
  [0.02, 0.1, -0.04],
  [0.14, 0.1, -0.02],
  [-0.1, 0.1, 0.1],
  [0.08, 0.1, 0.1],
  [-0.06, 0.17, -0.02],
  [0.08, 0.17, -0.04],
  [0.0, 0.17, 0.08],
  [-0.12, 0.16, -0.08],
  [0.12, 0.16, 0.06]
];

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
const PARKED = { x: 2.75, z: 7.2 };
const DOOR_Z = 8.1;
const RADIUS = 0.3;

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
    if (p.z > DOOR_Z) return PARKED;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const r = collision.resolve(
      p.x + fwdX * forwardDist - fwdZ * sideOffset,
      Math.min(p.z + fwdZ * forwardDist + fwdX * sideOffset, DOOR_Z),
      RADIUS
    );
    return Math.hypot(r.x - p.x, r.z - p.z) < 1.4 ? r : { x: p.x, z: p.z };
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
  const forwardDist = aspect < 0.85 ? 0.96 : 0.9;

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
    const parked = p.z > DOOR_Z;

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

  const w = 0.52;
  const d = 0.48;
  const basketH = 0.28;
  const wheelR = 0.048;
  const wheelCoords: Array<[number, number]> = [
    [-w / 2 + 0.04, -d / 2 + 0.05],
    [w / 2 - 0.04, -d / 2 + 0.05],
    [-w / 2 + 0.04, d / 2 - 0.04],
    [w / 2 - 0.04, d / 2 - 0.04]
  ];

  return (
    <group ref={rootRef} visible={visible} position={[PARKED.x, 0, PARKED.z]}>
      {/* Soft shadow directly under rolling cart */}
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[w * 2.1, d * 1.75]} />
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

      {/* Lower Chrome Chassis & Upright Struts */}
      {[-w / 2 + 0.04, w / 2 - 0.04].map((sx) => (
        <group key={sx}>
          <mesh position={[sx, 0.11, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.012, 0.012, d, 8]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.88} />
          </mesh>
          <mesh position={[sx, 0.54, d / 2 - 0.02]} rotation={[0.12, 0, 0]}>
            <cylinderGeometry args={[0.014, 0.014, 0.88, 10]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.88} />
          </mesh>
          <mesh position={[sx, 0.36, -0.02]} rotation={[-0.35, 0, 0]}>
            <cylinderGeometry args={[0.011, 0.011, 0.56, 8]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.88} />
          </mesh>
        </group>
      ))}
      {[-d / 2 + 0.05, d / 2 - 0.04].map((sz) => (
        <mesh key={sz} position={[0, 0.11, sz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.011, 0.011, w - 0.08, 8]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.88} />
        </mesh>
      ))}

      {/* Chrome Wire Basket + Piled GLTF Products */}
      <group ref={basketRef} position={[0, 0.62, 0]}>
        {/* Grid Floor */}
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <mesh key={`fx-${i}`} position={[-w / 2 + (w / 6) * i, 0.005, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0048, 0.0048, d, 6]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.86} />
          </mesh>
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={`fz-${i}`} position={[0, 0.005, -d / 2 + (d / 5) * i]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.0048, 0.0048, w, 6]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.86} />
          </mesh>
        ))}

        {/* Horizontal Perimeter Wire Loops */}
        {[0.01, 0.095, 0.185, basketH].map((y) => {
          const t = y === basketH ? 0.009 : 0.0048;
          return (
            <group key={y}>
              <mesh position={[0, y, -d / 2]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[t, t, w, 8]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.88} />
              </mesh>
              <mesh position={[0, y, d / 2]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[t, t, w, 8]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.88} />
              </mesh>
              <mesh position={[-w / 2, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[t, t, d, 8]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.88} />
              </mesh>
              <mesh position={[w / 2, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[t, t, d, 8]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.88} />
              </mesh>
            </group>
          );
        })}

        {/* Vertical Ribs */}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
          const x = -w / 2 + (w / 8) * i;
          return (
            <group key={`vr-${i}`}>
              <mesh position={[x, basketH / 2, -d / 2]}>
                <cylinderGeometry args={[0.0048, 0.0048, basketH, 6]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.86} />
              </mesh>
              <mesh position={[x, basketH / 2, d / 2]}>
                <cylinderGeometry args={[0.0048, 0.0048, basketH, 6]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.86} />
              </mesh>
            </group>
          );
        })}
        {[1, 2, 3, 4, 5].map((i) => {
          const z = -d / 2 + (d / 6) * i;
          return (
            <group key={`vs-${i}`}>
              <mesh position={[-w / 2, basketH / 2, z]}>
                <cylinderGeometry args={[0.0048, 0.0048, basketH, 6]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.86} />
              </mesh>
              <mesh position={[w / 2, basketH / 2, z]}>
                <cylinderGeometry args={[0.0048, 0.0048, basketH, 6]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.86} />
              </mesh>
            </group>
          );
        })}

        {/* Cozy Rounded Red Corner Bumpers */}
        {[-w / 2, w / 2].map((sx) =>
          [-d / 2, d / 2].map((sz) => (
            <RoundedBox
              key={`${sx}-${sz}`}
              args={[0.03, 0.034, 0.03]}
              radius={0.008}
              smoothness={2}
              position={[sx, basketH, sz]}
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
      <mesh position={[0, 0.985, d / 2 + 0.06]} rotation={[0, 0, Math.PI / 2]} castShadow={highQuality}>
        <capsuleGeometry args={[0.019, w + 0.02, 6, 12]} />
        <meshStandardMaterial color="#b8292f" roughness={0.35} />
      </mesh>
      {[-w / 2 + 0.02, w / 2 - 0.02].map((sx) => (
        <RoundedBox
          key={sx}
          args={[0.024, 0.095, 0.055]}
          radius={0.008}
          smoothness={2}
          position={[sx, 0.94, d / 2 + 0.032]}
          rotation={[0.48, 0, 0]}
        >
          <meshStandardMaterial color="#b8292f" roughness={0.35} />
        </RoundedBox>
      ))}
      <RoundedBox
        args={[0.25, 0.066, 0.012]}
        radius={0.005}
        smoothness={2}
        position={[0, 0.95, d / 2 + 0.042]}
        rotation={[-0.35, 0, 0]}
      >
        <meshStandardMaterial map={plateTex} roughness={0.35} />
      </RoundedBox>
    </group>
  );
};
