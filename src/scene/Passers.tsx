import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { Crowd } from '../world/city';
import { getShopAssets } from './assets';
import { getShopMaterials } from './materials';
import { type Head, JACKETS, Rig, shadowGeometry, shadowMaterial } from './People';

const TROUSERS = ['#ffffff', '#c9d2e6', '#d8cdb9', '#8f949e', '#b5a596'];
const SEE = 85;

/** The same part for the other side of the body: mirrored, with its triangles turned round. */
function mirrored(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.clone();
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name);
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const index = g.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, b);
  }
  return g;
}

interface Kind {
  rig: Rig;
  parts: Array<{ key: string; at: THREE.Object3D }>;
}

/** Walkers and people on benches. All share one set of instanced parts, so a full street costs few draw calls. */
export const Passers: React.FC<{ crowd: Crowd; seated: number; groundAt: (x: number, z: number) => number }> = ({ crowd, seated, groundAt }) => {
  const { crowd: parts, data } = getShopAssets();
  const mats = getShopMaterials();
  const seats = useMemo(() => data.street.seats.filter((_, i) => (i * 7) % 18 < seated), [data, seated]);

  const set = useMemo(() => {
    const most = crowd.walkers.length + seats.length;
    const group = new THREE.Group();
    const meshes = new Map<string, THREE.InstancedMesh>();
    const own: THREE.BufferGeometry[] = [];
    const add = (key: string, geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const m = new THREE.InstancedMesh(geometry, material, most);
      m.frustumCulled = false; // the people are sorted out one by one below
      m.count = 0;
      if (material !== shadowMaterial()) m.setColorAt(0, new THREE.Color());
      meshes.set(key, m);
      group.add(m);
      return m;
    };
    for (const [name, geometry] of parts) {
      const material = mats.street(name.startsWith('leg') ? 'trousers' : 'person');
      add(`${name}:1`, geometry, material);
      if (name.startsWith('head') || name.startsWith('torso')) continue;
      const other = mirrored(geometry);
      own.push(other);
      add(`${name}:-1`, other, material);
    }
    const shadows = add('shadow', shadowGeometry, shadowMaterial());
    shadows.renderOrder = 1;

    const kind = (head: Head, height: number): Kind => {
      const list: Kind['parts'] = [];
      const rig = new Rig(
        (name, side) => {
          const at = new THREE.Object3D();
          list.push({ key: `${name}:${side}`, at });
          return at;
        },
        head,
        'torso_jacket',
        height
      );
      return { rig, parts: list };
    };
    const kinds = [kind('head_man', 1), kind('head_woman', 0.94), kind('head_man', 0.97), kind('head_woman', 0.91)];
    const dress = Array.from({ length: most }, (_, i) => ({
      jacket: new THREE.Color(JACKETS[(i * 5 + 2) % JACKETS.length]),
      trousers: new THREE.Color(TROUSERS[(i * 3) % TROUSERS.length])
    }));
    return { group, meshes, kinds, dress, own };
  }, [crowd, seats, parts, mats]);

  useEffect(
    () => () => {
      for (const m of set.meshes.values()) m.dispose();
      for (const g of set.own) g.dispose();
    },
    [set]
  );

  const tools = useMemo(
    () => ({ frustum: new THREE.Frustum(), view: new THREE.Matrix4(), ball: new THREE.Sphere(undefined, 1.2), m: new THREE.Matrix4(), phase: new Map<number, number>() }),
    []
  );

  useFrame(({ camera, clock }, rawDt) => {
    const { meshes, kinds, dress } = set;
    const { frustum, view, ball, m, phase } = tools;
    const dt = Math.min(0.05, rawDt);
    const time = clock.elapsedTime;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const mesh of meshes.values()) mesh.count = 0;

    const draw = (who: number, x: number, z: number, yaw: number, pose: (rig: Rig) => void) => {
      const y = groundAt(x, z);
      ball.center.set(x, y + 0.9, z);
      const near = Math.hypot(camera.position.x - x, camera.position.z - z);
      if (near > SEE || near < 0.45 || !frustum.intersectsSphere(ball)) return;
      const { rig, parts: list } = kinds[who % kinds.length];
      rig.root.position.set(x, y, z);
      rig.root.rotation.y = yaw;
      pose(rig);
      rig.root.updateMatrixWorld(true);
      for (const { key, at } of list) {
        const mesh = meshes.get(key)!;
        mesh.setMatrixAt(mesh.count, at.matrixWorld);
        mesh.setColorAt(mesh.count, key.startsWith('leg') ? dress[who].trousers : dress[who].jacket);
        mesh.count++;
      }
      const shadow = meshes.get('shadow')!;
      shadow.setMatrixAt(shadow.count++, m.makeTranslation(x, y + 0.014, z));
    };

    crowd.walkers.forEach((w, i) => {
      if (crowd.hidden(w)) return;
      const p = (phase.get(i) ?? i) + w.v * dt * 4.4;
      phase.set(i, p);
      draw(i, w.x, w.z, w.yaw, (rig) => {
        rig.stand();
        const speed = Math.min(1, w.v / 1.4);
        rig.walk(p, speed < 0.03 ? 0 : speed);
        rig.head.rotation.set(0.04, Math.sin(time * 0.5 + i * 2) * 0.25, 0);
      });
    });
    seats.forEach(([x, z, yaw], k) => {
      const i = crowd.walkers.length + k;
      draw(i, x, z, yaw, (rig) => {
        rig.sit();
        rig.head.rotation.set(0.1 + 0.08 * Math.sin(time * 0.6 + k), Math.sin(time * 0.35 + k * 1.9) * 0.6, 0);
      });
    });

    for (const mesh of meshes.values()) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });

  const openings = useRef<THREE.InstancedMesh>(null);
  useFrame(() => {
    const mesh = openings.current;
    if (!mesh) return;
    const open = crowd.openDoors().slice(0, 8);
    open.forEach((d, i) => {
      mesh.setMatrixAt(i, tools.m.makeRotationY(Math.atan2(d.nx, d.nz)).setPosition(d.x + d.nx * 0.025, groundAt(d.x + d.nx, d.z + d.nz) + 1.43, d.z + d.nz * 0.025));
    });
    mesh.count = open.length;
    mesh.visible = open.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <primitive object={set.group} />
      {/* the door of a shop stands open while somebody goes through it */}
      <instancedMesh ref={openings} args={[undefined, undefined, 8]} frustumCulled={false}>
        <planeGeometry args={[1.04, 2.86]} />
        <meshBasicMaterial color="#2b2219" />
      </instancedMesh>
    </>
  );
};
