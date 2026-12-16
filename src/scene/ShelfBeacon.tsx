import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { ItemPlacement } from '../r3f/StoreLayoutData';

/** Glowing bobbing 3D GPS beacon hovering over the searched product on its shelf/fridge. */
export const ShelfBeacon: React.FC<{
  target: ItemPlacement | null;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  onArrive: (item: ItemPlacement) => void;
}> = ({ target, playerPosRef, onArrive }) => {
  const arrowRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const arrivedRef = useRef<string | null>(null);

  useFrame(({ clock }) => {
    if (!target) {
      arrivedRef.current = null;
      return;
    }
    const t = clock.elapsedTime;
    const [tx, ty, tz] = target.position;

    if (arrowRef.current) {
      arrowRef.current.position.set(tx, ty + 0.42 + Math.sin(t * 4.5) * 0.08, tz);
      arrowRef.current.rotation.y = t * 2.2;
    }
    if (ringRef.current) {
      const pulse = 1 + Math.sin(t * 5) * 0.16;
      ringRef.current.position.set(tx, 0.04, tz);
      ringRef.current.scale.set(pulse, pulse, 1);
    }
    if (beamRef.current) {
      beamRef.current.position.set(tx, ty + 0.9, tz);
      (beamRef.current.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(t * 4) * 0.08;
    }

    const p = playerPosRef.current;
    if (arrivedRef.current !== target.uid && Math.hypot(p.x - tx, p.z - tz) < 1.55) {
      arrivedRef.current = target.uid;
      onArrive(target);
    }
  });

  if (!target) return null;

  return (
    <group name="ShelfBeacon">
      {/* Vertical translucent light pillar visible across aisles */}
      <mesh ref={beamRef} position={[target.position[0], target.position[1] + 0.9, target.position[2]]}>
        <cylinderGeometry args={[0.045, 0.11, 1.8, 12, 1, true]} />
        <meshBasicMaterial color="#06b6d4" transparent opacity={0.25} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {/* Bobbing golden-cyan downward pointer cone right above the product */}
      <mesh ref={arrowRef} position={[target.position[0], target.position[1] + 0.42, target.position[2]]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.11, 0.22, 6]} />
        <meshBasicMaterial color="#facc15" toneMapped={false} />
      </mesh>
      {/* Pulsing floor ring */}
      <mesh ref={ringRef} position={[target.position[0], 0.04, target.position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.24, 0.34, 24]} />
        <meshBasicMaterial color="#06b6d4" transparent opacity={0.8} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
};
