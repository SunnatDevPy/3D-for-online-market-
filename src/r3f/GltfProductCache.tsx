import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { ProductDTO } from '../integrations/posContract';
import { getShopAssets } from '../scene/assets';
import { getShopMaterials } from '../scene/materials';
import type { ItemPlacement } from './StoreLayoutData';

/**
 * Soft glowing outline silhouette rendered around the currently hovered/aimed GLTF product!
 */
export const HoverOutlineHighlighter: React.FC<{ item: ItemPlacement | null }> = ({ item }) => {
  const geometry = item && getShopAssets().products.get(item.model);
  return geometry ? <Outline item={item} geometry={geometry} /> : null;
};

/** The same mesh pushed out along its normals, seen from the inside: an even edge at any size. */
const outlineMaterial = new THREE.MeshBasicMaterial({
  color: '#ffc24b',
  side: THREE.BackSide,
  transparent: true,
  opacity: 0.95,
  toneMapped: false
});
const outlineWidth = { value: 0.005 };
outlineMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uWidth = outlineWidth;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uWidth;')
    .replace('#include <begin_vertex>', 'vec3 transformed = position + normalize( normal ) * uWidth;');
};

const Outline: React.FC<{ item: ItemPlacement; geometry: THREE.BufferGeometry }> = ({ item, geometry }) => {
  useFrame(({ clock }) => {
    outlineWidth.value = 0.005 + Math.sin(clock.getElapsedTime() * 6.5) * 0.0015;
  });
  return (
    <mesh
      geometry={geometry}
      material={outlineMaterial}
      position={item.position}
      quaternion={item.quaternion}
    />
  );
};

interface SingleProductProps {
  product: ProductDTO;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

/** One product inside the trolley, in the air or on the checkout belt */
export const SingleGltfProduct: React.FC<SingleProductProps> = (props) => {
  const { model } = props.product.visual;
  const geometry = model && getShopAssets().products.get(model);
  if (!geometry) return null;
  const { position, rotation, scale } = props;
  return (
    <mesh
      geometry={geometry}
      material={getShopMaterials().productLoose(model)}
      position={position}
      rotation={rotation}
      scale={scale}
    />
  );
};

export interface FlyingItemSpec {
  id: number;
  product: ProductDTO;
  start: [number, number, number];
}

export const FlyingProductArcs: React.FC<{
  flights: FlyingItemSpec[];
  getDropTarget: () => THREE.Vector3;
  onArrive: (id: number, product: ProductDTO) => void;
}> = ({ flights, getDropTarget, onArrive }) => {
  return (
    <>
      {flights.map((f) => (
        <FlyingArcOne key={f.id} flight={f} getDropTarget={getDropTarget} onArrive={onArrive} />
      ))}
    </>
  );
};

const FlyingArcOne: React.FC<{
  flight: FlyingItemSpec;
  getDropTarget: () => THREE.Vector3;
  onArrive: (id: number, product: ProductDTO) => void;
}> = ({ flight, getDropTarget, onArrive }) => {
  const meshRef = useRef<THREE.Group>(null);
  const progress = useRef(0);
  const done = useRef(false);
  const startVec = useMemo(
    () => new THREE.Vector3(flight.start[0], flight.start[1], flight.start[2]),
    [flight.start]
  );

  useFrame((_, dt) => {
    if (done.current || !meshRef.current) return;
    progress.current += dt / 0.34;
    const t = Math.min(1, progress.current);
    const e = 1 - Math.pow(1 - t, 3);

    const end = getDropTarget();
    const midX = (startVec.x + end.x) * 0.5;
    const midY = Math.max(startVec.y, end.y) + 0.42;
    const midZ = (startVec.z + end.z) * 0.5;

    const inv = 1 - e;
    meshRef.current.position.set(
      inv * inv * startVec.x + 2 * inv * e * midX + e * e * end.x,
      inv * inv * startVec.y + 2 * inv * e * midY + e * e * end.y,
      inv * inv * startVec.z + 2 * inv * e * midZ + e * e * end.z
    );
    meshRef.current.rotation.y += dt * 7.5;
    meshRef.current.rotation.x += dt * 4.5;
    meshRef.current.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.72, e));

    if (t >= 1) {
      done.current = true;
      onArrive(flight.id, flight.product);
    }
  });

  return (
    <group ref={meshRef} position={flight.start}>
      <SingleGltfProduct product={flight.product} />
    </group>
  );
};
