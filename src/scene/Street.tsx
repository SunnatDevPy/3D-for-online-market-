import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { Gate } from '../world/CollisionWorld';
import { getShopAssets } from './assets';
import { getShopMaterials } from './materials';

interface StreetProps {
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  /** Blocks the doorway until the leaves are far enough apart */
  gate: Gate;
  onDoorMove: (opening: boolean) => void;
}

/** Distances at which the sensor opens and closes the door: two values, so it never trembles between them. */
const OPEN_AT = 2.5;
const CLOSE_AT = 3.1;

/** Pavement, steps, sign and awning, with the sliding door that opens by itself. */
export const Street: React.FC<StreetProps> = ({ playerPosRef, gate, onDoorMove }) => {
  const { room, data } = getShopAssets();
  const mats = getShopMaterials();
  const e = data.entrance;
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const amount = useRef(0);
  const open = useRef(false);

  useFrame((_, dt) => {
    const p = playerPosRef.current;
    const dist = Math.hypot(p.x - e.x, p.z - e.z);
    const want = dist < (open.current ? CLOSE_AT : OPEN_AT);
    if (want !== open.current) {
      open.current = want;
      onDoorMove(want);
    }
    const target = want ? 1 : 0;
    if (amount.current !== target) {
      const next = amount.current + (target - amount.current) * (1 - Math.exp(-4.2 * Math.min(dt, 0.05)));
      amount.current = Math.abs(target - next) < 0.002 ? target : next;
      gate.open = amount.current > 0.5;
    }
    const x = amount.current * (e.half - 0.03);
    right.current?.position.set(e.x + x, 0, e.z + 0.015);
    left.current?.position.set(e.x - x, 0, e.z + 0.015);
  });

  const leaf = (
    <>
      {room.get('auto_frame')!.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={mats.unbaked(p.material)} />
      ))}
      <mesh geometry={room.get('auto_glass')![0].geometry} material={mats.glass} renderOrder={2} />
    </>
  );

  return (
    <group name="Street">
      {room.get('outside')!.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={mats.baked(p.material, 'outside')} />
      ))}
      <mesh geometry={room.get('rails')![0].geometry} material={mats.unbaked('iron')} />
      <mesh geometry={room.get('backdrop')![0].geometry} material={mats.backdrop} />
      <mesh geometry={room.get('front_glass')![0].geometry} material={mats.glass} renderOrder={2} />
      <group ref={right}>{leaf}</group>
      {/* the same leaf turned round its inner edge */}
      <group ref={left}>
        <group rotation={[0, Math.PI, 0]}>{leaf}</group>
      </group>
    </group>
  );
};
