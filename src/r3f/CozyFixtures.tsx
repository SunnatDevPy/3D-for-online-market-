import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { ProductDTO } from '../integrations/posContract';
import { SingleGltfProduct } from './GltfProductCache';
import { CHECKOUT_ZONE_CENTER, PriceTagPlacement } from './StoreLayoutData';
import {
  getCleanPriceTagTexture,
  getCozySignTexture,
  PosMonitorCanvas
} from './StoreTextures';

interface CozyFixturesProps {
  priceTags: PriceTagPlacement[];
  castShadow: boolean;
  hasItemsInCart: boolean;
  posMonitor: PosMonitorCanvas;
  scannerFlash: number;
  beltProduct: ProductDTO | null;
}

/**
 * Clean white boutique price tag card with big readable UZS price.
 */
const CleanPriceCard: React.FC<{ tag: PriceTagPlacement }> = ({ tag }) => {
  const tex = useMemo(
    () =>
      getCleanPriceTagTexture(
        tag.product.name,
        tag.product.price,
        tag.product.unit,
        tag.product.plu
      ),
    [tag.product]
  );

  return (
    <group position={tag.position} rotation={[0, tag.rotationY, 0]}>
      <RoundedBox args={[0.34, 0.128, 0.014]} radius={0.006} smoothness={2}>
        <meshStandardMaterial color="#ffffff" roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0, 0.0085]}>
        <planeGeometry args={[0.325, 0.118]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
};

export const CozyFixtures: React.FC<CozyFixturesProps> = ({
  priceTags,
  castShadow,
  hasItemsInCart,
  posMonitor,
  scannerFlash,
  beltProduct
}) => {
  const kassaSignTex = useMemo(
    () => getCozySignTexture('KASSA • AYNEX POS', "TEZKOR TO'LOV • FISKAL CHEK", '#b8292f', '#fef08a'),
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
      {/* =================================================================== */}
      {/* 1. ENTRANCE-LEFT DOUBLE KASSA • AYNEX POS (RoundedBox cozy counter) */}
      {/* =================================================================== */}
      <group position={[-2.45, 0, 4.9]}>
        {[-0.9, 0.9].map((oz) => (
          <group key={oz} position={[0, 0, oz]}>
            <RoundedBox
              args={[0.92, 0.86, 1.66]}
              radius={0.045}
              smoothness={3}
              position={[0, 0.43, 0]}
              castShadow={castShadow}
              receiveShadow
            >
              <meshStandardMaterial color="#454952" roughness={0.55} metalness={0.15} />
            </RoundedBox>
            <RoundedBox args={[0.97, 0.08, 1.71]} radius={0.025} smoothness={3} position={[0, 0.83, 0]}>
              <meshStandardMaterial color="#f5efe6" roughness={0.35} />
            </RoundedBox>
            <RoundedBox args={[0.99, 0.05, 1.73]} radius={0.02} smoothness={2} position={[0, 0.895, 0]}>
              <meshStandardMaterial color="#e5e0d8" roughness={0.35} />
            </RoundedBox>
          </group>
        ))}

        {/* Conveyor belt */}
        <RoundedBox args={[0.56, 0.026, 1.35]} radius={0.008} smoothness={2} position={[0.14, 0.93, 0.75]}>
          <meshStandardMaterial color="#27272a" roughness={0.8} />
        </RoundedBox>

        {/* Animated item riding across scanner belt during checkout */}
        {beltProduct && (
          <group ref={beltItemRef} position={[0.14, 0.95, 1.15]}>
            <SingleGltfProduct product={beltProduct} scale={1.0} />
          </group>
        )}

        {/* Glowing red barcode scanner pad (triggers subtle Bloom when flashing!) */}
        <RoundedBox args={[0.28, 0.025, 0.24]} radius={0.008} smoothness={2} position={[0.14, 0.93, -0.15]}>
          <meshStandardMaterial
            color="#18181b"
            emissive="#ef4444"
            emissiveIntensity={scannerFlash > 0 ? 2.8 : 0.9}
            toneMapped={false}
          />
        </RoundedBox>

        {/* Aynex POS Terminal Monitor */}
        <mesh position={[-0.18, 0.94, -0.55]}>
          <cylinderGeometry args={[0.1, 0.12, 0.04, 14]} />
          <meshStandardMaterial color="#27272a" roughness={0.4} />
        </mesh>
        <mesh position={[-0.18, 1.1, -0.55]}>
          <cylinderGeometry args={[0.028, 0.032, 0.3, 12]} />
          <meshStandardMaterial color="#27272a" roughness={0.4} />
        </mesh>
        <group position={[-0.14, 1.34, -0.55]} rotation={[-0.14, Math.PI / 2 + 0.18, 0]}>
          <RoundedBox args={[0.54, 0.35, 0.045]} radius={0.018} smoothness={2} castShadow={castShadow}>
            <meshStandardMaterial color="#18181b" roughness={0.4} />
          </RoundedBox>
          <mesh position={[0, 0, 0.024]}>
            <planeGeometry args={[0.48, 0.29]} />
            <meshBasicMaterial map={posMonitor.texture} />
          </mesh>
        </group>

        {/* Blue & Charcoal Stacked Hand-Baskets next to Kassa */}
        {[0, 1, 2].map((b) => (
          <RoundedBox
            key={b}
            args={[0.42, 0.18, 0.3]}
            radius={0.025}
            smoothness={2}
            position={[0, 0.1 + b * 0.2, 2.02]}
            castShadow={castShadow}
          >
            <meshStandardMaterial color={b === 2 ? '#2563eb' : '#3f3f46'} roughness={0.55} />
          </RoundedBox>
        ))}

        {/* Stacked Egg Crates ("Tuxum") at North End of Kassa */}
        {[0, 1].map((col) =>
          [0, 1, 2, 3, 4].map((layer) => (
            <RoundedBox
              key={`${col}-${layer}`}
              args={[0.34, 0.085, 0.34]}
              radius={0.015}
              smoothness={2}
              position={[-0.2 + col * 0.38, 0.045 + layer * 0.09, -2.02]}
              castShadow={castShadow}
            >
              <meshStandardMaterial color="#c4a684" roughness={0.85} />
            </RoundedBox>
          ))
        )}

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
          rotation={[-Math.PI / 2, 0, 0]}
          position={[CHECKOUT_ZONE_CENTER.x - -2.45, 0.02, CHECKOUT_ZONE_CENTER.z - 4.9]}
        >
          <ringGeometry args={[0.76, 0.92, 42]} />
          <meshBasicMaterial
            color={hasItemsInCart ? '#22c55e' : '#38bdf8'}
            transparent
            opacity={hasItemsInCart ? 0.72 : 0.32}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* =================================================================== */}
      {/* 4. LEFT-FRONT BEHIND KASSA: Cozy Rounded OKA POLKA                  */}
      {/* =================================================================== */}
      <group position={[-4.75, 0, 4.9]} rotation={[0, Math.PI / 2, 0]}>
        <RoundedBox args={[5.4, 0.56, 0.65]} radius={0.03} smoothness={2} position={[0, 0.28, 0]} castShadow={castShadow} receiveShadow>
          <meshStandardMaterial color="#3f3f46" roughness={0.5} />
        </RoundedBox>
        <mesh position={[0, 1.32, -0.29]}>
          <boxGeometry args={[5.36, 1.85, 0.06]} />
          <meshStandardMaterial color="#fffdf9" roughness={0.7} />
        </mesh>
        {[0.58, 1.06, 1.54, 2.02].map((sy) => (
          <RoundedBox key={sy} args={[5.32, 0.045, 0.57]} radius={0.012} smoothness={2} position={[0, sy, 0.02]} receiveShadow>
            <meshStandardMaterial color="#f5efe6" roughness={0.45} />
          </RoundedBox>
        ))}
      </group>

      {/* =================================================================== */}
      {/* 7. CLEAN WHITE ROUNDED PRICE CARDS                                  */}
      {/* =================================================================== */}
      {priceTags.map((tag) => (
        <CleanPriceCard key={tag.id} tag={tag} />
      ))}
    </group>
  );
};
