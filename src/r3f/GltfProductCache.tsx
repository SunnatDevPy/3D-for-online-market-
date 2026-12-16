import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { ProductCategory, ProductDTO, ProductShape } from '../integrations/posContract';
import { getShopAssets } from '../scene/assets';
import { getShopMaterials } from '../scene/materials';
import { ItemPlacement, ZoneBoundsInfo } from './StoreLayoutData';

export function modelUrlForShape(shape: ProductShape): string {
  return `./models/${shape}.glb`;
}

/** Old simple shapes, still used by the dry shelf. Extracts the BufferGeometry from a loaded GLTF scene */
export function useShapeGeometry(shape: ProductShape): THREE.BufferGeometry {
  const gltf = useGLTF(modelUrlForShape(shape), true);
  return useMemo(() => {
    let found: THREE.BufferGeometry | null = null;
    gltf.scene.traverse((obj) => {
      if (!found && obj instanceof THREE.Mesh && obj.geometry) {
        found = obj.geometry;
      }
    });
    return found ?? new THREE.BoxGeometry(0.12, 0.12, 0.12);
  }, [gltf]);
}

interface ShapeInstancedBatchProps {
  shape: ProductShape;
  items: ItemPlacement[];
  takenUids: Set<string>;
  castShadow: boolean;
  registerPickMesh: (mesh: THREE.InstancedMesh, items: ItemPlacement[]) => void;
  unregisterPickMesh: (mesh: THREE.InstancedMesh) => void;
}

/**
 * Renders all instances of a single GLTF shape within a shelf zone in 1 draw call!
 */
const ShapeInstancedBatch: React.FC<ShapeInstancedBatchProps> = ({
  shape,
  items,
  takenUids,
  castShadow,
  registerPickMesh,
  unregisterPickMesh
}) => {
  const geometry = useShapeGeometry(shape);
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.52,
        metalness: 0.08
      }),
    []
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    registerPickMesh(mesh, items);
    return () => unregisterPickMesh(mesh);
  }, [items, registerPickMesh, unregisterPickMesh]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    items.forEach((item, idx) => {
      const hidden = takenUids.has(item.uid);
      if (hidden) {
        dummy.position.set(0, -100, 0);
        dummy.scale.setScalar(0.0001);
      } else {
        dummy.position.set(item.position[0], item.position[1], item.position[2]);
        dummy.rotation.set(item.rotation[0], item.rotation[1], item.rotation[2]);
        dummy.scale.setScalar(item.scale);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);

      color.set(item.tintHex);
      mesh.setColorAt(idx, color);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, takenUids]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, items.length]}
      castShadow={castShadow}
      receiveShadow
      frustumCulled={false}
    />
  );
};

interface ZoneProductClusterProps {
  zoneInfo: ZoneBoundsInfo;
  zoneItems: ItemPlacement[];
  takenUids: Set<string>;
  castShadow: boolean;
  registerPickMesh: (mesh: THREE.InstancedMesh, items: ItemPlacement[]) => void;
  unregisterPickMesh: (mesh: THREE.InstancedMesh) => void;
}

/**
 * Lazy-loads / culls each shelf zone's instanced GLTF products by distance to the camera
 * so distant shelves cost 0 draw calls on mid/low Android phones!
 */
const ZoneProductCluster: React.FC<ZoneProductClusterProps> = ({
  zoneInfo,
  zoneItems,
  takenUids,
  castShadow,
  registerPickMesh,
  unregisterPickMesh
}) => {
  const { camera } = useThree();
  const [mounted, setMounted] = useState(true);
  const checkTimer = useRef(0);
  const centerVec = useMemo(
    () => new THREE.Vector3(zoneInfo.center[0], zoneInfo.center[1], zoneInfo.center[2]),
    [zoneInfo.center]
  );

  const grouped = useMemo(() => {
    const map = new Map<ProductShape, ItemPlacement[]>();
    for (const item of zoneItems) {
      const list = map.get(item.shape) ?? [];
      list.push(item);
      map.set(item.shape, list);
    }
    return Array.from(map.entries());
  }, [zoneItems]);

  useFrame((_, dt) => {
    checkTimer.current += dt;
    if (checkTimer.current < 0.25) return;
    checkTimer.current = 0;
    const dist = camera.position.distanceTo(centerVec);
    const shouldBeActive = dist <= zoneInfo.cullDistance;
    if (shouldBeActive !== mounted) {
      setMounted(shouldBeActive);
    }
  });

  if (!mounted) return null;

  return (
    <group name={`ZoneProducts-${zoneInfo.zone}`}>
      {grouped.map(([shape, list]) => (
        <ShapeInstancedBatch
          key={shape}
          shape={shape}
          items={list}
          takenUids={takenUids}
          castShadow={castShadow}
          registerPickMesh={registerPickMesh}
          unregisterPickMesh={unregisterPickMesh}
        />
      ))}
    </group>
  );
};

export interface InstancedStoreProductsProps {
  zones: ZoneBoundsInfo[];
  items: ItemPlacement[];
  takenUids: Set<string>;
  castShadow: boolean;
  registerPickMesh: (mesh: THREE.InstancedMesh, items: ItemPlacement[]) => void;
  unregisterPickMesh: (mesh: THREE.InstancedMesh) => void;
}

export const InstancedStoreProducts: React.FC<InstancedStoreProductsProps> = ({
  zones,
  items,
  takenUids,
  castShadow,
  registerPickMesh,
  unregisterPickMesh
}) => {
  const itemsByZone = useMemo(() => {
    const m = new Map<ProductCategory, ItemPlacement[]>();
    for (const it of items) {
      if (it.model) continue; // drawn by scene/ModelProducts
      const arr = m.get(it.zone) ?? [];
      arr.push(it);
      m.set(it.zone, arr);
    }
    return m;
  }, [items]);

  return (
    <>
      {zones.map((z) => {
        const list = itemsByZone.get(z.zone);
        if (!list || list.length === 0) return null;
        return (
          <ZoneProductCluster
            key={z.zone}
            zoneInfo={z}
            zoneItems={list}
            takenUids={takenUids}
            castShadow={castShadow}
            registerPickMesh={registerPickMesh}
            unregisterPickMesh={unregisterPickMesh}
          />
        );
      })}
    </>
  );
};

/**
 * Soft glowing outline silhouette rendered around the currently hovered/aimed GLTF product!
 */
export const HoverOutlineHighlighter: React.FC<{ item: ItemPlacement | null }> = ({ item }) => {
  if (!item) return null;
  return <HoverOutlineInner item={item} />;
};

const HoverOutlineInner: React.FC<{ item: ItemPlacement }> = ({ item }) => {
  const geometry = item.model && getShopAssets().products.get(item.model);
  return geometry ? <Outline item={item} geometry={geometry} /> : <SimpleOutline item={item} />;
};

const SimpleOutline: React.FC<{ item: ItemPlacement }> = ({ item }) => (
  <Outline item={item} geometry={useShapeGeometry(item.shape)} />
);

/** The same mesh pushed out along its normals, seen from the inside: an even edge at any size. */
const outlineMaterial = new THREE.MeshBasicMaterial({
  color: '#38bdf8',
  side: THREE.BackSide,
  transparent: true,
  opacity: 0.75,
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
      {...(item.quaternion ? { quaternion: item.quaternion } : { rotation: item.rotation })}
      scale={item.scale}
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
  if (!geometry) return <SimpleProduct {...props} />;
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

const SimpleProduct: React.FC<SingleProductProps> = ({ product, position, rotation, scale = 1 }) => (
  <mesh
    geometry={useShapeGeometry(product.visual.shape)}
    position={position}
    rotation={rotation}
    scale={(product.visual.scale ?? 1) * scale}
  >
    <meshStandardMaterial vertexColors color={product.visual.primaryColor} roughness={0.5} metalness={0.08} />
  </mesh>
);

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
