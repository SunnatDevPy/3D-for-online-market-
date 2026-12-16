import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { FUEL_BAY, WASH_BAY } from '../world/city';
import type { Garage } from '../world/garage';

const FOAM_COUNT = 42;

function signTexture(title: string, sub: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0f172a';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = accent;
  g.lineWidth = 6;
  g.strokeRect(5, 5, 502, 118);
  g.fillStyle = '#ffffff';
  g.font = '800 48px "Plus Jakarta Sans", Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText(title, 256, 62);
  g.fillStyle = accent;
  g.font = '700 26px "Plus Jakarta Sans", Arial, sans-serif';
  g.fillText(sub, 256, 102);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Interactive Drive-Through OKA Avtomoyka (Car Wash) + Glowing Zapravka Refuel Bay.
 * Sits inside the paved service yard (district.json YARDS[0]) with spinning foam brushes & spray jets.
 */
export const CarServiceHub: React.FC<{ roadY: number; garage: Garage }> = ({ roadY, garage }) => {
  const brushL = useRef<THREE.Mesh>(null);
  const brushR = useRef<THREE.Mesh>(null);
  const brushTop = useRef<THREE.Mesh>(null);
  const fuelLineRef = useRef<THREE.MeshBasicMaterial>(null);
  const washLineRef = useRef<THREE.MeshBasicMaterial>(null);
  const foamRef = useRef<THREE.InstancedMesh>(null);

  const washSign = useMemo(() => signTexture('OKA AVTOMOYKA', "KO'PIKLI YUVISH • BEPUL", '#38bdf8'), []);
  const foamGeo = useMemo(() => new THREE.SphereGeometry(0.14, 7, 7), []);
  const foamMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.78, depthWrite: false, toneMapped: false }),
    []
  );
  const foamSeeds = useMemo(
    () =>
      Array.from({ length: FOAM_COUNT }, (_, i) => ({
        x: (Math.random() - 0.5) * 4.4,
        z: (Math.random() - 0.5) * 2.5,
        phase: (i / FOAM_COUNT) * Math.PI * 2,
        speed: 1.5 + Math.random() * 1.4,
        scale: 0.55 + Math.random() * 0.9
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(
    () => () => {
      washSign.dispose();
      foamGeo.dispose();
      foamMat.dispose();
    },
    [washSign, foamGeo, foamMat]
  );

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const t = clock.elapsedTime;
    const car = garage.driving;
    const washing = Boolean(car?.washing);
    const refueling = Boolean(car?.refueling);

    const spin = washing ? 8.5 : 1.4;
    if (brushL.current) brushL.current.rotation.y += spin * dt;
    if (brushR.current) brushR.current.rotation.y -= spin * dt;
    if (brushTop.current) brushTop.current.rotation.x += spin * dt;

    if (fuelLineRef.current) {
      fuelLineRef.current.opacity = refueling ? 0.85 : 0.38 + Math.sin(t * 2.6) * 0.14;
    }
    if (washLineRef.current) {
      washLineRef.current.opacity = washing ? 0.9 : 0.4 + Math.sin(t * 3.0) * 0.15;
    }

    if (foamRef.current) {
      foamRef.current.visible = washing;
      if (washing) {
        for (let i = 0; i < FOAM_COUNT; i++) {
          const s = foamSeeds[i];
          const fall = (t * s.speed + s.phase) % 2.4;
          const y = roadY + 2.65 - fall;
          const drift = Math.sin(t * 5 + s.phase) * 0.16;
          dummy.position.set(WASH_BAY.x + s.x + drift, Math.max(roadY + 0.12, y), WASH_BAY.z + s.z);
          const sc = s.scale * (fall > 1.9 ? 1.5 : 1);
          dummy.scale.set(sc, sc * 0.85, sc);
          dummy.updateMatrix();
          foamRef.current.setMatrixAt(i, dummy.matrix);
        }
        foamRef.current.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group name="CarServiceHub">
      {/* Glowing green Zapravka refuel pad between the two pump islands */}
      <group position={[FUEL_BAY.x, roadY + 0.025, FUEL_BAY.z]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.1, 2.38, 32]} />
          <meshBasicMaterial ref={fuelLineRef} color="#22c55e" transparent opacity={0.45} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>

      {/* Drive-Through OKA AVTOMOYKA Archway */}
      <group position={[WASH_BAY.x, roadY, WASH_BAY.z]}>
        {/* Ground cyan pad */}
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.65, 1.92, 32]} />
          <meshBasicMaterial ref={washLineRef} color="#38bdf8" transparent opacity={0.48} depthWrite={false} toneMapped={false} />
        </mesh>

        {/* Steel gantry legs (outside the 3.4m car lane) */}
        {[-1.85, 1.85].map((zOff, i) => (
          <group key={i} position={[0, 0, zOff]}>
            <mesh position={[-1.9, 1.55, 0]}>
              <boxGeometry args={[0.26, 3.1, 0.26]} />
              <meshStandardMaterial color="#0284c7" roughness={0.35} metalness={0.55} />
            </mesh>
            <mesh position={[1.9, 1.55, 0]}>
              <boxGeometry args={[0.26, 3.1, 0.26]} />
              <meshStandardMaterial color="#0284c7" roughness={0.35} metalness={0.55} />
            </mesh>
            <mesh position={[0, 3.05, 0]}>
              <boxGeometry args={[4.2, 0.28, 0.28]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.5} />
            </mesh>
          </group>
        ))}

        {/* Overhead roof canopy */}
        <mesh position={[0, 3.22, 0]}>
          <boxGeometry args={[4.4, 0.24, 4.1]} />
          <meshStandardMaterial color="#0369a1" roughness={0.32} metalness={0.45} />
        </mesh>
        {/* Glowing cyan LED strip under roof */}
        <mesh position={[0, 3.06, 0]}>
          <boxGeometry args={[3.9, 0.05, 3.3]} />
          <meshBasicMaterial color="#7dd3fc" toneMapped={false} />
        </mesh>

        {/* Double-sided neon AVTOMOYKA sign facing entry & exit */}
        <mesh position={[-2.22, 3.24, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[3.6, 0.9]} />
          <meshBasicMaterial map={washSign} toneMapped={false} />
        </mesh>
        <mesh position={[2.22, 3.24, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[3.6, 0.9]} />
          <meshBasicMaterial map={washSign} toneMapped={false} />
        </mesh>

        {/* Rotating turquoise side foam brushes */}
        <mesh ref={brushL} position={[0, 1.35, -1.48]}>
          <cylinderGeometry args={[0.34, 0.34, 2.25, 12]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.85} />
        </mesh>
        <mesh ref={brushR} position={[0, 1.35, 1.48]}>
          <cylinderGeometry args={[0.34, 0.34, 2.25, 12]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.85} />
        </mesh>
        {/* Overhead spinning roller brush */}
        <mesh ref={brushTop} position={[0, 2.48, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.26, 0.26, 2.8, 12]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.85} />
        </mesh>
      </group>

      {/* Animated water & soap foam spray when washing */}
      <instancedMesh ref={foamRef} args={[foamGeo, foamMat, FOAM_COUNT]} visible={false} frustumCulled={false} />
    </group>
  );
};
