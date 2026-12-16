import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { ProductDTO } from '../integrations/posContract';
import { SingleGltfProduct } from './GltfProductCache';
import { CHECKOUT_ZONE_CENTER } from './StoreLayoutData';
import {
  getCardTerminalTexture,
  getCozySignTexture,
  getRingTexture,
  PosMonitorCanvas
} from './StoreTextures';

interface CozyFixturesProps {
  hasItemsInCart: boolean;
  posMonitor: PosMonitorCanvas;
  scannerFlash: number;
  beltProduct: ProductDTO | null;
}

/** Round foot of the monitor, with a soft edge */
const standFoot = new THREE.LatheGeometry(
  [[0, 0.02], [0.03, 0.02], [0.095, 0.012], [0.108, 0.007], [0.11, 0.002], [0.108, -0.008], [0, -0.008]]
    .reverse()
    .map(([x, y]) => new THREE.Vector2(x, y)),
  48
);

/** The receipt curls forward as it leaves the printer */
const paper = (() => {
  const g = new THREE.PlaneGeometry(0.078, 0.1, 1, 12).translate(0, 0.05, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 0.1;
    p.setZ(i, 0.045 * t * t);
    p.setY(i, p.getY(i) * (1 - 0.18 * t));
  }
  g.computeVertexNormals();
  return g;
})();

/** Moving and lit parts of the till; its body comes from blender/departments.py. */
export const CozyFixtures: React.FC<CozyFixturesProps> = ({
  hasItemsInCart,
  posMonitor,
  scannerFlash,
  beltProduct
}) => {
  const kassaSignTex = useMemo(
    () => getCozySignTexture('KASSA', "Karta, Click, Payme, naqd", '#b8292f', '#ffffff'),
    []
  );
  const ringRef = useRef<THREE.Mesh>(null);
  const beltItemRef = useRef<THREE.Group>(null);
  const beltProg = useRef(0);

  useEffect(() => {
    if (beltProduct) beltProg.current = 0;
  }, [beltProduct]);

  useFrame(({ clock }, dt) => {
    if (ringRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * (hasItemsInCart ? 4 : 1.8));
      ringRef.current.scale.setScalar(hasItemsInCart ? 0.96 + pulse * 0.08 : 0.96);
    }
    if (beltItemRef.current && beltProduct) {
      beltProg.current = Math.min(1, beltProg.current + dt * 1.5);
      beltItemRef.current.position.z = THREE.MathUtils.lerp(1.15, -0.75, beltProg.current);
      beltItemRef.current.rotation.y += dt * 1.4;
    }
  });

  return (
    <group name="CozyFixtures">
      <group position={[-2.45, 0, 4.9]}>
        {/* Animated item riding across scanner belt during checkout */}
        {beltProduct && (
          <group ref={beltItemRef} position={[0.1, 0.94, 1.15]}>
            <SingleGltfProduct product={beltProduct} scale={1.0} />
          </group>
        )}

        {/* Scanner: dark glass in a steel frame; its red cross flashes when something is scanned */}
        <group position={[0.1, 0.8645, -0.15]}>
          <RoundedBox args={[0.27, 0.012, 0.27]} radius={0.005} smoothness={3}>
            <meshStandardMaterial color="#b9bec5" metalness={0.8} roughness={0.3} />
          </RoundedBox>
          <mesh position={[0, 0.0064, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.22, 0.22]} />
            <meshStandardMaterial color="#0b0c0f" roughness={0.08} />
          </mesh>
          {[0, Math.PI / 2].map((turn) => (
            <mesh key={turn} position={[0, 0.0072, 0]} rotation={[-Math.PI / 2, 0, turn + Math.PI / 4]}>
              <planeGeometry args={[0.2, 0.006]} />
              <meshBasicMaterial color={scannerFlash > 0 ? [5, 0.35, 0.25] : [0.75, 0.05, 0.05]} />
            </mesh>
          ))}
        </group>

        {/* Monitor for the customer */}
        <mesh position={[-0.18, 0.872, -0.55]} geometry={standFoot}>
          <meshStandardMaterial color="#2a2d33" roughness={0.35} metalness={0.3} />
        </mesh>
        <mesh position={[-0.18, 1.04, -0.55]}>
          <cylinderGeometry args={[0.019, 0.019, 0.34, 24]} />
          <meshStandardMaterial color="#b9bec5" roughness={0.28} metalness={0.85} />
        </mesh>
        <group position={[-0.14, 1.34, -0.55]} rotation={[-0.14, Math.PI / 2 + 0.18, 0]}>
          <RoundedBox args={[0.53, 0.335, 0.03]} radius={0.014} smoothness={5}>
            <meshStandardMaterial color="#1b1d22" roughness={0.32} />
          </RoundedBox>
          <mesh position={[0, 0, 0.0155]}>
            <planeGeometry args={[0.5, 0.303]} />
            <meshBasicMaterial map={posMonitor.texture} color="#e4e4e4" />
          </mesh>
        </group>

        {/* Card terminal on its stand, turned to the customer */}
        <group position={[0.24, 0.885, -0.8]} rotation={[0, Math.PI / 2 + 0.15, 0]}>
          <group rotation={[-Math.PI / 2 + 0.5, 0, 0]} position={[0, 0.03, 0]}>
            <RoundedBox args={[0.094, 0.188, 0.03]} radius={0.013} smoothness={4}>
              <meshStandardMaterial color="#1d2026" roughness={0.4} />
            </RoundedBox>
            <mesh position={[0, 0, 0.0155]}>
              <planeGeometry args={[0.08, 0.16]} />
              <meshBasicMaterial map={getCardTerminalTexture()} color="#d0d0d0" />
            </mesh>
          </group>
          <RoundedBox args={[0.07, 0.04, 0.08]} radius={0.01} smoothness={3} position={[0, 0, -0.01]}>
            <meshStandardMaterial color="#2a2d33" roughness={0.45} />
          </RoundedBox>
        </group>

        {/* Receipt printer with a strip of paper */}
        <group position={[-0.12, 0.8645, -1.12]} rotation={[0, Math.PI / 2, 0]}>
          <RoundedBox args={[0.15, 0.125, 0.19]} radius={0.016} smoothness={4} position={[0, 0.0625, 0]}>
            <meshStandardMaterial color="#25282e" roughness={0.42} />
          </RoundedBox>
          <RoundedBox args={[0.1, 0.006, 0.018]} radius={0.002} smoothness={2} position={[0, 0.125, 0.045]}>
            <meshStandardMaterial color="#b9bec5" roughness={0.3} metalness={0.8} />
          </RoundedBox>
          <mesh geometry={paper} position={[0, 0.126, 0.045]}>
            <meshStandardMaterial color="#f6f6f2" roughness={0.85} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0.05, 0.098, 0.0955]}>
            <circleGeometry args={[0.004, 16]} />
            <meshBasicMaterial color={[0.3, 1.6, 0.6]} />
          </mesh>
        </group>

        {/* Overhead Cozy Deep-Red KASSA Sign */}
        <group position={[0, 2.58, 0]}>
          <RoundedBox args={[0.1, 0.44, 2.25]} radius={0.025} smoothness={2}>
            <meshStandardMaterial color="#9e1f24" roughness={0.42} />
          </RoundedBox>
          <mesh position={[0.053, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[2.12, 0.36]} />
            <meshStandardMaterial map={kassaSignTex} roughness={0.38} />
          </mesh>
          <mesh position={[-0.053, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[2.12, 0.36]} />
            <meshStandardMaterial map={kassaSignTex} roughness={0.38} />
          </mesh>
        </group>
        {[-0.9, 0.9].map((pz) => (
          <mesh key={pz} position={[0, 3.16, pz]}>
            <cylinderGeometry args={[0.014, 0.014, 0.96, 8]} />
            <meshStandardMaterial color="#d4d4d8" roughness={0.3} metalness={0.7} />
          </mesh>
        ))}

        {/* Pulsing Floor Checkout Ring */}
        <mesh
          ref={ringRef}
          visible={hasItemsInCart}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[CHECKOUT_ZONE_CENTER.x - -2.45, 0.02, CHECKOUT_ZONE_CENTER.z - 4.9]}
        >
          <planeGeometry args={[1.9, 1.9]} />
          <meshBasicMaterial map={getRingTexture()} color="#2fae6b" transparent depthWrite={false} opacity={0.7} />
        </mesh>
      </group>

    </group>
  );
};
