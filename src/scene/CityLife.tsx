import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { SoundManager } from '../audio/SoundManager';
import { ADS } from '../core/ads';
import { getBoardTexture } from '../r3f/adTextures';
import { getShopAssets } from './assets';
import { getShopMaterials } from './materials';

/** Advertising boards; their texts are in src/core/ads.ts. After dark they are lit. */
export const Boards: React.FC<{ night: boolean }> = ({ night }) => {
  const { data } = getShopAssets();
  return (
    <>
      {data.street.boards.map((b) => (
        <mesh key={b.id} name={`reklama-${b.id}`} position={b.pos} rotation-y={b.yaw} userData={{ title: ADS[b.id].title }}>
          <planeGeometry args={[b.w, b.h]} />
          <meshBasicMaterial map={getBoardTexture(b.id, b.w / b.h)} color={night ? '#b9b9b9' : '#f2f2f2'} />
        </mesh>
      ))}
    </>
  );
};

const DROPS = 300;
/** Middle of the fountain, see PLAZA in blender/city.py */
const JET = new THREE.Vector3(-39, 1.28, 47);

/** Water of the fountain: one jet in the middle and a veil that runs over the upper bowl. */
export const Fountain: React.FC<{ night: boolean }> = ({ night }) => {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const tools = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() }), []);
  useFrame(({ clock, camera }) => {
    const drops = mesh.current;
    if (!drops) return;
    drops.visible = camera.position.distanceToSquared(JET) < 70 * 70;
    if (!drops.visible) return;
    const { m, p, q, s } = tools;
    for (let i = 0; i < DROPS; i++) {
      const a = i * 2.39996;
      const jet = i % 3 === 0;
      const life = jet ? 1.1 : 0.52;
      const t = ((clock.elapsedTime + i * 0.137) % life) / life;
      const sec = t * life;
      const r = jet ? 0.05 + sec * (0.25 + 0.12 * ((i * 7) % 5) * 0.25) : 0.9 + sec * 0.35;
      const y = jet ? 3.9 * sec - 4.9 * sec * sec * 0.85 : -0.36 - 2.6 * sec * sec;
      p.set(JET.x + Math.cos(a) * r, JET.y + y, JET.z + Math.sin(a) * r);
      const size = 0.009 + 0.005 * ((i * 5) % 3);
      drops.setMatrixAt(i, m.compose(p, q, s.set(size, size * (jet ? 2.2 : 3), size)));
    }
    drops.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, DROPS]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 1]} />
      <meshBasicMaterial color={night ? '#33475c' : '#e8f4fa'} transparent opacity={0.72} depthWrite={false} />
    </instancedMesh>
  );
};

/** Courses of the aeroplane: along the main road and across it, with its height */
const COURSES: Array<[from: THREE.Vector3, to: THREE.Vector3]> = [
  [new THREE.Vector3(-820, 165, 70), new THREE.Vector3(820, 190, -20)],
  [new THREE.Vector3(60, 175, 820), new THREE.Vector3(-20, 160, -820)],
  [new THREE.Vector3(780, 180, 160), new THREE.Vector3(-820, 175, 20)]
];
const FLIGHT = 21;
const PAUSE = 16;

function trailTexture(): THREE.DataTexture {
  const [w, h] = [64, 16];
  const px = new Uint8Array(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const across = Math.sin((Math.PI * (y + 0.5)) / h);
      px[(y * w + x) * 4 + 3] = Math.round(200 * across * across * ((x + 0.5) / w) ** 1.5);
    }
  }
  const t = new THREE.DataTexture(px, w, h);
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** An airliner that flies over now and then and leaves a white trail. */
export const Plane: React.FC<{ night: boolean; sound: SoundManager }> = ({ night, sound }) => {
  const { room } = getShopAssets();
  const mats = getShopMaterials();
  const group = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Mesh>(null);
  const trail = useMemo(trailTexture, []);
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime + PAUSE * 0.5;
    const round = Math.floor(t / (FLIGHT + PAUSE));
    const k = (t - round * (FLIGHT + PAUSE) - PAUSE) / FLIGHT;
    g.visible = k > 0;
    if (!g.visible) {
      sound.street?.plane(null);
      return;
    }
    const [from, to] = COURSES[round % COURSES.length];
    g.position.lerpVectors(from, to, k);
    sound.street?.plane(g.position);
    g.rotation.y = Math.atan2(-(to.z - from.z), to.x - from.x);
    if (flash.current) flash.current.visible = night && clock.elapsedTime % 1.2 < 0.12;
  });
  return (
    <group ref={group} name="samolyot" visible={false}>
      {room.get('plane')!.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={mats.street(p.material)} frustumCulled={false} />
      ))}
      {[-5.6, 5.6].map((z) => (
        <mesh key={z} position={[-118, -1.8, z]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[230, 3.4]} />
          <meshBasicMaterial map={trail} color={night ? '#31405c' : '#ffffff'} transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh ref={flash} position={[0, -2.2, 0]} visible={false}>
        <sphereGeometry args={[0.9]} />
        <meshBasicMaterial color={[6, 1, 1]} />
      </mesh>
    </group>
  );
};
