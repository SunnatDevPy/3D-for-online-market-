import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { getShopAssets } from '../scene/assets';
import { getShopMaterials } from '../scene/materials';
import { STAND } from './stand';

const HEIGHT = 1.32;
const SIGN_H = 0.16;

function signTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 114;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b3131b';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffffff';
  g.font = '800 62px "Plus Jakarta Sans", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('YANGI MAHSULOTLAR', c.width / 2, c.height / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A small wooden stand for the products that were added from pictures. */
export const CustomStand: React.FC = () => {
  const { wood, sign } = useMemo(
    () => ({
      wood: new THREE.MeshStandardMaterial({ map: getShopAssets().tex.wood, color: '#d8c6ad', roughness: 0.6 }),
      sign: new THREE.MeshBasicMaterial({ map: signTexture() })
    }),
    []
  );
  useEffect(
    () => () => {
      wood.dispose();
      sign.map?.dispose();
      sign.dispose();
    },
    [wood, sign]
  );
  const metal = getShopMaterials().unbaked('charcoal');
  const { width: w, depth: d, thickness: t } = STAND;
  return (
    <group position={[STAND.x, 0, STAND.z]} name="CustomStand">
      <mesh material={wood} position={[0, HEIGHT / 2, -d / 2 - 0.01]}>
        <boxGeometry args={[w + 0.06, HEIGHT, 0.02]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={metal} position={[s * (w / 2 + 0.015), HEIGHT / 2, 0]}>
          <boxGeometry args={[0.03, HEIGHT, d]} />
        </mesh>
      ))}
      {STAND.shelves.map((y) => (
        <group key={y}>
          <mesh material={wood} position={[0, y - t / 2, 0]}>
            <boxGeometry args={[w, t, d]} />
          </mesh>
          {/* rail that carries the price tags */}
          <mesh material={metal} position={[0, y - t / 2 - 0.018, d / 2 - 0.004]}>
            <boxGeometry args={[w, 0.07, 0.01]} />
          </mesh>
        </group>
      ))}
      <mesh material={metal} position={[0, 0.06, 0]}>
        <boxGeometry args={[w, 0.12, d - 0.06]} />
      </mesh>
      <mesh material={sign} position={[0, HEIGHT + SIGN_H / 2, d / 2 - 0.03]}>
        <planeGeometry args={[w + 0.06, SIGN_H]} />
      </mesh>
      <mesh material={metal} position={[0, HEIGHT + SIGN_H / 2, d / 2 - 0.046]}>
        <boxGeometry args={[w + 0.06, SIGN_H, 0.03]} />
      </mesh>
      <mesh material={wood} position={[0, HEIGHT, 0]}>
        <boxGeometry args={[w + 0.06, 0.02, d]} />
      </mesh>
    </group>
  );
};
