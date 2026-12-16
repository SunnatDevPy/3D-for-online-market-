import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ItemPlacement, PiecePlacement } from '../r3f/StoreLayoutData';
import { getShopAssets } from './assets';
import { getShopMaterials } from './materials';

interface BatchProps {
  model: string;
  items: ItemPlacement[];
  takenUids: Set<string>;
  registerPickMesh: (mesh: THREE.InstancedMesh, items: ItemPlacement[]) => void;
  unregisterPickMesh: (mesh: THREE.InstancedMesh) => void;
}

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const ONE = new THREE.Vector3(1, 1, 1);

/** All pieces of one product in a single draw call, each with its own baked light. */
const ModelBatch: React.FC<BatchProps> = ({ model, items, takenUids, registerPickMesh, unregisterPickMesh }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => {
    const src = getShopAssets().products.get(model)!;
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) g.setAttribute(name, attr);
    g.setIndex(src.index);
    g.setAttribute(
      'aLight',
      new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => i.light)), 4)
    );
    return g;
  }, [items, model]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const matrices = useMemo(() => {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    return items.map((i) =>
      new THREE.Matrix4().compose(p.fromArray(i.position), q.fromArray(i.quaternion), ONE)
    );
  }, [items]);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    registerPickMesh(mesh, items);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere(); // before hiding anything, so it stays valid when pieces come back
    return () => unregisterPickMesh(mesh);
  }, [items, matrices, geometry, registerPickMesh, unregisterPickMesh]);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    items.forEach((it, i) => mesh.setMatrixAt(i, takenUids.has(it.uid) ? HIDDEN : matrices[i]));
    mesh.instanceMatrix.needsUpdate = true;
  }, [items, matrices, takenUids, geometry]);

  return <instancedMesh ref={ref} args={[geometry, getShopMaterials().productShelf(model), items.length]} />;
};

export const ModelProducts: React.FC<Omit<BatchProps, 'model'>> = ({ items, ...rest }) => {
  const groups = useMemo(() => {
    const m = new Map<string, ItemPlacement[]>();
    for (const it of items) {
      const list = m.get(it.model);
      if (list) list.push(it);
      else m.set(it.model, [it]);
    }
    return [...m];
  }, [items]);
  return (
    <group name="ModelProducts">
      {groups.map(([model, list]) => (
        <ModelBatch key={model} model={model} items={list} {...rest} />
      ))}
    </group>
  );
};

const NONE = new Set<string>();
const ignore = () => {};

/** Garlands and the like: drawn like products, but the pointer goes through them. */
export const Decor: React.FC<{ pieces: PiecePlacement[] }> = ({ pieces }) => (
  <ModelProducts items={pieces as ItemPlacement[]} takenUids={NONE} registerPickMesh={ignore} unregisterPickMesh={ignore} />
);
