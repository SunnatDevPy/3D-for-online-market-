import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getShopAssets } from './assets';
import { getShopMaterials } from './materials';

export interface DoorRuntime {
  id: string;
  label: string;
  kind: 'fridge_door' | 'freezer_lid';
  isOpen: boolean;
  toggle: () => boolean;
}

export interface DoorRegistry {
  registerDoorMesh: (mesh: THREE.Object3D, door: DoorRuntime) => void;
  unregisterDoorMesh: (mesh: THREE.Object3D) => void;
  hoveredDoorId: string | null;
}

interface Panel {
  id: string;
  label: string;
  /** Closed position in the space of the fridge */
  at: [number, number, number];
  /** Way it travels when opened */
  slide: [number, number, number];
}

/** Never drawn, only aimed at. */
const HIT_MATERIAL = new THREE.MeshBasicMaterial({ visible: false });

interface SlidingPanelsProps extends DoorRegistry {
  kind: DoorRuntime['kind'];
  frame: 'door_frame' | 'lid_frame';
  glass: 'door_glass' | 'lid_glass';
  panels: Panel[];
  position: [number, number, number];
  rotationY?: number;
}

/**
 * Glass panels in pairs. A panel slides in front of (or behind) its partner, so only one of a pair
 * can be open: opening one closes the other, like the real fridge.
 */
const SlidingPanels: React.FC<SlidingPanelsProps> = ({
  kind,
  frame,
  glass,
  panels,
  position,
  rotationY = 0,
  registerDoorMesh,
  unregisterDoorMesh,
  hoveredDoorId
}) => {
  const { room } = getShopAssets();
  const mats = getShopMaterials();

  const doors = useMemo(() => {
    const open = new Array<boolean>(panels.length).fill(false);
    return panels.map((p, i): DoorRuntime => ({
      id: p.id,
      label: p.label,
      kind,
      get isOpen() {
        return open[i];
      },
      toggle() {
        open[i] = !open[i];
        if (open[i]) open[i % 2 === 0 ? i + 1 : i - 1] = false;
        return open[i];
      }
    }));
  }, [panels, kind]);

  const glassRefs = useRef<Array<THREE.Mesh | null>>([]);
  const frameRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const hitRefs = useRef<Array<THREE.Mesh | null>>([]);
  const progress = useRef<number[]>(panels.map(() => 0));
  const dirty = useRef(true);

  useEffect(() => {
    const meshes = hitRefs.current.slice();
    meshes.forEach((m, i) => m && registerDoorMesh(m, doors[i]));
    return () => meshes.forEach((m) => m && unregisterDoorMesh(m));
  }, [doors, registerDoorMesh, unregisterDoorMesh]);

  const matrix = useMemo(() => new THREE.Matrix4(), []);
  useFrame((_, dt) => {
    doors.forEach((d, i) => {
      const target = d.isOpen ? 1 : 0;
      const cur = progress.current[i];
      if (cur === target) return;
      const next = cur + (target - cur) * (1 - Math.exp(-7 * Math.min(dt, 0.05)));
      progress.current[i] = Math.abs(target - next) < 0.0012 ? target : next;
      dirty.current = true;
    });
    if (!dirty.current) return;
    dirty.current = false;
    panels.forEach(({ at, slide }, i) => {
      const k = progress.current[i];
      const x = at[0] + slide[0] * k;
      const y = at[1] + slide[1] * k;
      const z = at[2] + slide[2] * k;
      glassRefs.current[i]?.position.set(x, y, z);
      matrix.makeTranslation(x, y, z);
      for (const m of frameRefs.current) m?.setMatrixAt(i, matrix);
    });
    for (const m of frameRefs.current) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  });

  const [plain, hover] = kind === 'freezer_lid' ? [mats.lid, mats.lidHover] : [mats.glass, mats.glassHover];
  const glassGeometry = room.get(glass)![0].geometry;
  // The whole panel with its frame stops the aim: nobody reaches goods through a closed door's edge
  const hitGeometry = useMemo(() => {
    const box = new THREE.Box3();
    for (const p of [...room.get(frame)!, ...room.get(glass)!]) {
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox!);
    }
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    return new THREE.BoxGeometry(size.x, size.y, size.z).translate(centre.x, centre.y, centre.z);
  }, [room, frame, glass]);
  useEffect(() => () => hitGeometry.dispose(), [hitGeometry]);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {room.get(frame)!.map((p, k) => (
        <instancedMesh
          key={p.material}
          ref={(m) => {
            frameRefs.current[k] = m;
            dirty.current = true;
          }}
          args={[p.geometry, mats.unbaked(p.material), panels.length]}
        />
      ))}
      {panels.map((p, i) => (
        <mesh
          key={p.id}
          ref={(m) => {
            glassRefs.current[i] = m;
          }}
          geometry={glassGeometry}
          material={hoveredDoorId === p.id ? hover : plain}
          position={p.at}
          renderOrder={2}
        >
          <mesh
            ref={(m) => {
              hitRefs.current[i] = m;
            }}
            geometry={hitGeometry}
            material={HIT_MATERIAL}
          />
        </mesh>
      ))}
    </group>
  );
};

/** Depth of the two sliding tracks, in fridge space (z points at the shopper). */
const TRACK_FRONT = 0.437;
const TRACK_BACK = 0.4;

const FRIDGE_NAMES: Record<string, string> = {
  kolbasa: 'Kolbasa vitrinasi',
  sut: 'Sut mahsulotlari vitrinasi',
  sir: 'Sirlar vitrinasi',
  osma: "Osma go'sht xolodilnigi"
};
const FREEZER_NAMES: Record<string, string> = {
  marinad: 'Marinadlar morozilnigi',
  yarimtayyor: 'Yarim tayyor morozilnigi'
};

/** Every door and lid in the shop. The fridge bodies are drawn by Room. */
export const SlidingDoors: React.FC<DoorRegistry> = (registry) => {
  const { data } = getShopAssets();
  const fridges = useMemo(
    () =>
      data.fridges.map((f) => {
        const pitch = (f.length - 0.1) / f.doors;
        const panels = Array.from({ length: f.doors }, (_, i): Panel => {
          const front = i % 2 === 0;
          return {
            id: `${f.id}-door-${i + 1}`,
            label: `${FRIDGE_NAMES[f.id] ?? f.id}, ${i + 1}-eshik`,
            at: [-f.length / 2 + 0.05 + pitch * (i + 0.5), data.door.y, front ? TRACK_FRONT : TRACK_BACK],
            slide: [front ? pitch : -pitch, 0, 0]
          };
        });
        return { f, panels };
      }),
    [data]
  );
  const freezers = useMemo(
    () =>
      data.freezers.map((f) => {
        const off = f.length / 2 - f.lidHalf;
        const panels = [1, -1].map(
          (side, i): Panel => ({
            id: `${f.id}-lid-${i + 1}`,
            label: `${FREEZER_NAMES[f.id] ?? f.id}, ${i + 1}-qopqoq`,
            at: [0, f.height + (i === 0 ? 0.033 : 0.011), side * off],
            slide: [0, 0, -side * 2 * off]
          })
        );
        return { f, panels };
      }),
    [data]
  );

  return (
    <group name="SlidingDoors">
      {fridges.map(({ f, panels }) => (
        <SlidingPanels
          key={f.id}
          kind="fridge_door"
          frame="door_frame"
          glass="door_glass"
          panels={panels}
          position={[f.x, 0, f.z]}
          rotationY={(f.face * Math.PI) / 2}
          {...registry}
        />
      ))}
      {freezers.map(({ f, panels }) => (
        <SlidingPanels
          key={f.id}
          kind="freezer_lid"
          frame="lid_frame"
          glass="lid_glass"
          panels={panels}
          position={[f.x, 0, f.z]}
          {...registry}
        />
      ))}
    </group>
  );
};
