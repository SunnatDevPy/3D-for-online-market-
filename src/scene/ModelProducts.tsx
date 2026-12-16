import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ItemPlacement, PriceTagPlacement } from '../r3f/StoreLayoutData';
import { formatUzs } from '../integrations/posContract';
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
      new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => i.light ?? [1, 1, 1, 1])), 4)
    );
    return g;
  }, [items, model]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const matrices = useMemo(() => {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    return items.map((i) =>
      new THREE.Matrix4().compose(p.fromArray(i.position), q.fromArray(i.quaternion ?? [0, 0, 0, 1]), ONE)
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
      if (!it.model) continue;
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

const TAG_W = 0.105;
const TAG_H = 0.05;
const COLS = 9; // keeps the picture below 4096 px, the limit of many phones
const CELL_W = 420;
const CELL_H = 200;

/** Small white shelf tags: one texture and one draw call for the whole shop. */
export const ShelfTags: React.FC<{ tags: PriceTagPlacement[] }> = ({ tags }) => {
  const built = useMemo(() => {
    const rows = Math.ceil(tags.length / COLS);
    const canvas = document.createElement('canvas');
    canvas.width = COLS * CELL_W;
    canvas.height = rows * CELL_H;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#f6f6f3';
    c.fillRect(0, 0, canvas.width, canvas.height);

    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    tags.forEach((t, i) => {
      const x0 = (i % COLS) * CELL_W;
      const y0 = Math.floor(i / COLS) * CELL_H;
      c.textAlign = 'left';
      c.fillStyle = '#2b2b2b';
      let size = 34;
      do {
        c.font = `600 ${size}px Arial, sans-serif`;
        size -= 1;
      } while (c.measureText(t.product.name).width > CELL_W - 40 && size > 16);
      c.fillText(t.product.name, x0 + 20, y0 + 48, CELL_W - 40);
      c.fillStyle = '#111111';
      c.font = '800 64px Arial, sans-serif';
      const price = formatUzs(t.product.price).replace(" so'm", '');
      c.fillText(price, x0 + 20, y0 + 122);
      const unitX = x0 + 32 + c.measureText(price).width;
      c.font = '600 26px Arial, sans-serif';
      c.fillText(`so'm/${t.product.unit}`, unitX, y0 + 120, x0 + CELL_W - 12 - unitX);
      c.font = '500 24px Arial, sans-serif';
      c.fillStyle = '#555555';
      c.fillText(`PLU ${t.product.plu}`, x0 + 20, y0 + 172);
      for (let b = 0, bx = x0 + 200; bx < x0 + CELL_W - 24; b++) {
        const w = 2 + ((i * 7 + b * 5) % 4);
        if (b % 2 === 0) c.fillRect(bx, y0 + 142, w, 38);
        bx += w;
      }

      // text runs to the reader's right: towards +z on a fridge that looks to -x
      const dir = t.rotationY > 0 ? -1 : 1;
      const [x, y, z] = t.position;
      const k = pos.length / 3;
      for (const [sz, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(x, y + (sy * TAG_H) / 2, z + (dir * sz * TAG_W) / 2);
        const m = 3; // keep clear of the neighbouring tag
        uv.push(
          (x0 + (sz < 0 ? m : CELL_W - m)) / canvas.width,
          1 - (y0 + (sy < 0 ? CELL_H - m : m)) / canvas.height
        );
      }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(idx);
    return { texture, geometry };
  }, [tags]);

  useEffect(
    () => () => {
      built.texture.dispose();
      built.geometry.dispose();
    },
    [built]
  );

  return (
    <mesh name="ShelfTags" geometry={built.geometry}>
      <meshBasicMaterial map={built.texture} color="#d8d8d8" />
    </mesh>
  );
};
