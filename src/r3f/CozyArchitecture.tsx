import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import { getCozySignTexture } from './StoreTextures';

const STORE_D = 17.0;

/**
 * Parts of the old interior that are still in use: clock, back sign and door mat.
 * Floor, walls, ceiling and lights live in scene/Room.tsx.
 */
export const CozyArchitecture: React.FC = () => {
  const backSignTex = useMemo(
    () =>
      getCozySignTexture(
        "OKA GO'SHT",
        "HALOL GO'SHT • KOLBASA • QAZI • SIRLAR",
        '#b8292f',
        '#fde68a'
      ),
    []
  );

  const welcomeTex = useMemo(
    () => getCozySignTexture("OKA GO'SHT", 'XUSH KELIBSIZ • KIRISH', '#27272a', '#ef4444'),
    []
  );

  return (
    <group name="CozyArchitecture">
      {/* Cozy Red Round Wall Clock above front-right fridge */}
      <group position={[4.14, 2.6, 7.55]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh>
          <torusGeometry args={[0.2, 0.028, 10, 24]} />
          <meshStandardMaterial color="#b8292f" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0, 0.005]}>
          <circleGeometry args={[0.19, 24]} />
          <meshStandardMaterial color="#fffdf9" roughness={0.45} />
        </mesh>
        <mesh position={[-0.02, 0.03, 0.015]} rotation={[0, 0, 0.7]}>
          <boxGeometry args={[0.014, 0.1, 0.008]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0.03, 0.04, 0.018]} rotation={[0, 0, -0.6]}>
          <boxGeometry args={[0.01, 0.14, 0.008]} />
          <meshStandardMaterial color="#b8292f" />
        </mesh>
      </group>

      {/* Deep-red brand sign on the blue back wall */}
      <group position={[0, 2.7, -STORE_D / 2 + 0.08]}>
        <RoundedBox args={[4.5, 0.82, 0.12]} radius={0.04} smoothness={3}>
          <meshStandardMaterial color="#9e1f24" roughness={0.42} />
        </RoundedBox>
        <mesh position={[0, 0, 0.063]}>
          <planeGeometry args={[4.34, 0.72]} />
          <meshStandardMaterial map={backSignTex} roughness={0.38} />
        </mesh>
      </group>

      {/* Cozy Entrance Floor Mat */}
      <group position={[0.85, 0.011, STORE_D / 2 - 0.72]}>
        <RoundedBox args={[2.1, 0.022, 0.96]} radius={0.008} smoothness={2}>
          <meshStandardMaterial color="#27272a" roughness={0.92} />
        </RoundedBox>
        <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.98, 0.84]} />
          <meshStandardMaterial map={welcomeTex} roughness={0.92} />
        </mesh>
      </group>

    </group>
  );
};
