import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { getShopAssets } from './assets';
import { getShopMaterials } from './materials';

/**
 * Small pictures of the products for the interface, photographed from the same 3D models that
 * stand on the shelves. So every product has one, also those added on the admin page.
 */

const SIZE = 160;
const done = new Map<string, string>();
const queue: string[] = [];
const listeners = new Set<() => void>();

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** Linear light to the bytes of a PNG */
const ENCODE = Uint8ClampedArray.from({ length: 1025 }, (_, i) => {
  const x = i / 1024;
  return 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
});

/** Lives inside the canvas and takes at most one picture per frame. */
export const ThumbStudio: React.FC = () => {
  const { gl, scene } = useThree();
  const studio = useMemo(() => {
    const set = new THREE.Scene();
    const mesh = new THREE.Mesh();
    const key = new THREE.DirectionalLight('#fff6ea', 1.35);
    key.position.set(-1.2, 2, 1.6);
    set.add(mesh, key);
    const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4, type: THREE.HalfFloatType });
    return { set, mesh, target, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10) };
  }, []);
  useEffect(() => () => studio.target.dispose(), [studio]);

  useFrame(() => {
    if (!queue.length || !scene.environment) return;
    const model = queue.shift()!;
    const geometry = getShopAssets().products.get(model);
    if (!geometry) return;
    const { set, mesh, target, camera } = studio;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());

    mesh.geometry = geometry;
    mesh.material = getShopMaterials().productLoose(model);
    set.environment = scene.environment;
    set.environmentIntensity = 0.85;
    // a long sausage is shown from the side, a box from the front; flat things from higher up
    const yaw = size.z > size.x * 1.5 ? 0.95 : 0.42;
    const pitch = size.y < Math.max(size.x, size.z) * 0.45 ? 0.75 : 0.32;
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(3)
      .add(centre);
    camera.lookAt(centre);
    camera.updateMatrixWorld();
    const corner = new THREE.Vector3();
    let half = 0;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      corner.applyMatrix4(camera.matrixWorldInverse);
      half = Math.max(half, Math.abs(corner.x), Math.abs(corner.y));
    }
    half *= 1.04;
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half });
    camera.updateProjectionMatrix();

    const before = { target: gl.getRenderTarget(), alpha: gl.getClearAlpha(), colour: gl.getClearColor(new THREE.Color()) };
    gl.setRenderTarget(target);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(set, camera);
    const px = new Uint16Array(SIZE * SIZE * 4);
    gl.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, px);
    gl.setRenderTarget(before.target);
    gl.setClearColor(before.colour, before.alpha);

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const image = new ImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const from = ((SIZE - 1 - y) * SIZE + x) * 4;
        const to = (y * SIZE + x) * 4;
        const a = Math.min(1, THREE.DataUtils.fromHalfFloat(px[from + 3]));
        if (a <= 0) continue;
        for (let c = 0; c < 3; c++) {
          const v = THREE.DataUtils.fromHalfFloat(px[from + c]) / a;
          image.data[to + c] = ENCODE[Math.round(Math.min(1, Math.max(0, v)) * 1024)];
        }
        image.data[to + 3] = a * 255;
      }
    }
    canvas.getContext('2d')!.putImageData(image, 0, 0);
    done.set(model, canvas.toDataURL());
    listeners.forEach((fn) => fn());
  });
  return null;
};

/** Picture of a product: prefers real uploaded photo when available, otherwise 3D-studio thumbnail. */
export const ProductThumb: React.FC<{ model: string | undefined; imageUrl?: string; size: number }> = ({
  model,
  imageUrl,
  size
}) => {
  const rendered = useSyncExternalStore(subscribe, () => (model ? done.get(model) : undefined));
  useEffect(() => {
    if (!imageUrl && model && !done.has(model) && !queue.includes(model)) queue.push(model);
  }, [model, imageUrl]);
  const src = imageUrl || rendered;
  return (
    <span className={`thumb${imageUrl ? ' is-photo' : ''}`} style={{ width: size, height: size }}>
      {src && <img src={src} width={size} height={size} alt="" draggable={false} />}
    </span>
  );
};
