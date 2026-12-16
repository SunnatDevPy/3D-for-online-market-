import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { Gate } from '../world/CollisionWorld';
import type { ShopStatus } from '../core/workHours';
import { getHoursTexture } from '../r3f/StoreTextures';
import { getShopAssets } from './assets';
import { getShopMaterials } from './materials';

interface StreetProps {
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  /** Other customers within reach of the sensor */
  callers: React.MutableRefObject<Array<{ x: number; z: number }>>;
  /** Blocks the doorway until the leaves are far enough apart */
  gate: Gate;
  /** Outside working hours the door only lets people out */
  status: ShopStatus;
  /** Somebody stands before the closed door */
  onClosedDoor: () => void;
  onDoorMove: (opening: boolean) => void;
}

/** Distances at which the sensor opens and closes the door: two values, so it never trembles between them. */
const OPEN_AT = 2.5;
const CLOSE_AT = 3.1;

/** Splits a flat double pane into [the side that looks to -z, the side that looks to +z]. */
function splitByFace(g: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const normal = g.getAttribute('normal');
  const index = g.getIndex()!;
  const sides: [number[], number[]] = [[], []];
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    sides[normal.getZ(t[0]) > 0 ? 1 : 0].push(...t);
  }
  return sides.map((list) => {
    const half = g.clone();
    half.setIndex(list);
    return half;
  });
}

/** Pavement, steps, sign and awning, with the sliding door that opens by itself. */
export const Street: React.FC<StreetProps> = ({ playerPosRef, callers, gate, status, onClosedDoor, onDoorMove }) => {
  const { room, data } = getShopAssets();
  const mats = getShopMaterials();
  const e = data.entrance;
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const amount = useRef(0);
  const open = useRef(false);
  const refused = useRef(false);
  const front = useMemo(() => splitByFace(room.get('front_glass')![0].geometry), [room]);
  const pane = useMemo(() => splitByFace(room.get('auto_glass')![0].geometry), [room]);
  const plate = useMemo(() => getHoursTexture(status.from, status.to, status.open), [status.from, status.to, status.open]);
  useEffect(() => () => plate.dispose(), [plate]);

  useFrame((_, dt) => {
    const p = playerPosRef.current;
    const dist = Math.hypot(p.x - e.x, p.z - e.z);
    const near = dist < (open.current ? CLOSE_AT : OPEN_AT);
    const locked = !status.open && !open.current && p.z > e.z;
    if (near && locked && !refused.current) onClosedDoor();
    refused.current = near && locked;
    const others = callers.current.some((c) => status.open || open.current || c.z < e.z);
    const want = (near && !locked) || others;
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

  /** turned: the leaf stands the other way round, so its sides change places */
  const leaf = (turned: boolean) => (
    <>
      {room.get('auto_frame')!.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={mats.unbaked(p.material)} />
      ))}
      <mesh geometry={pane[turned ? 0 : 1]} material={mats.glassStreet} renderOrder={2} />
      <mesh geometry={pane[turned ? 1 : 0]} material={mats.lid} renderOrder={2} />
    </>
  );

  return (
    <group name="Street">
      {room.get('outside')!.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={mats.baked(p.material, 'outside')} />
      ))}
      <mesh geometry={room.get('rails')![0].geometry} material={mats.unbaked('iron')} />
      <mesh geometry={front[1]} material={mats.glassStreet} renderOrder={2} />
      <mesh geometry={front[0]} material={mats.lid} renderOrder={2} />
      {/* working hours on the glass beside the door */}
      <group position={[e.x + 2 * e.half + 0.5, 1.5, e.z + 0.012]}>
        <mesh>
          <boxGeometry args={[0.5, 0.64, 0.008]} />
          <meshStandardMaterial color="#e9e7e2" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.007]}>
          <planeGeometry args={[0.48, 0.62]} />
          <meshBasicMaterial map={plate} />
        </mesh>
      </group>
      <group ref={right}>{leaf(false)}</group>
      {/* the same leaf turned round its inner edge */}
      <group ref={left}>
        <group rotation={[0, Math.PI, 0]}>{leaf(true)}</group>
      </group>
    </group>
  );
};
