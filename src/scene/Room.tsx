import React, { useMemo } from 'react';
import * as THREE from 'three';
import { getShopAssets } from './assets';
import { getShopMaterials } from './materials';

/** A cable is thinner than a pixel from afar: keep it one pixel wide and fade it instead, so it never breaks up. */
const cableMaterial = (() => {
  const m = new THREE.MeshBasicMaterial({ color: '#8d8c88', transparent: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
	float dist = - ( viewMatrix * modelMatrix * instanceMatrix * vec4( position, 1.0 ) ).z;
	float grow = max( 1.0, dist * 1.6 / ( projectionMatrix[ 1 ][ 1 ] * 400.0 ) / 0.004 );
	transformed.xz *= grow;
	vFade = 1.0 / grow;`
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n	gl_FragColor.a *= vFade;');
  };
  return m;
})();

/** White dome pendants over the counters, merged into three instanced meshes. */
const Pendants: React.FC = () => {
  const spots = getShopAssets().data.pendants;
  const { dome, cable, bulb } = useMemo(() => {
    const pts = [
      [0.0, 0.16],
      [0.03, 0.16],
      [0.035, 0.135],
      [0.1, 0.12],
      [0.16, 0.075],
      [0.185, 0.02],
      [0.187, 0.0],
      [0.181, 0.0],
      [0.155, 0.07],
      [0.095, 0.112],
      [0.0, 0.125]
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return {
      dome: new THREE.LatheGeometry(pts, 36),
      cable: new THREE.CylinderGeometry(0.004, 0.004, 0.86, 6).translate(0, 0.59, 0),
      bulb: new THREE.SphereGeometry(0.042, 16, 12).translate(0, 0.05, 0)
    };
  }, []);
  const place = (m: THREE.InstancedMesh | null) => {
    if (!m) return;
    const mat = new THREE.Matrix4();
    spots.forEach(([x, z], i) => m.setMatrixAt(i, mat.makeTranslation(x, 2.28, z)));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  };
  return (
    <>
      <instancedMesh ref={place} args={[dome, undefined, spots.length]}>
        <meshStandardMaterial color="#e9e8e4" roughness={0.45} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={place} args={[cable, cableMaterial, spots.length]} />
      <instancedMesh ref={place} args={[bulb, undefined, spots.length]}>
        <meshBasicMaterial color={[3.2, 2.7, 2.1]} />
      </instancedMesh>
    </>
  );
};

/** Floor, walls, ceiling, light tracks and the bodies of all fridges, with light baked in Blender. Never moves, never casts realtime shadows. */
export const Room: React.FC = React.memo(() => {
  const { room } = getShopAssets();
  const mats = getShopMaterials();
  return (
    <group name="Room">
      <mesh geometry={room.get('floor')![0].geometry} material={mats.floor} />
      <mesh geometry={room.get('ceiling')![0].geometry} material={mats.ceiling} />
      {room.get('walls')!.map((p) => (
        <mesh key={p.material} geometry={p.geometry} material={mats.baked(p.material, 'walls')} />
      ))}
      {room.get('tracks')!.map((p) => (
        <mesh
          key={p.material}
          geometry={p.geometry}
          material={p.material === 'led' ? mats.led : mats.unbaked(p.material)}
        />
      ))}
      {(['fridge', 'fridges', 'counters', 'dry', 'bakery'] as const).map((name) =>
        room
          .get(name)!
          .map((p) => <mesh key={name + p.material} geometry={p.geometry} material={mats.baked(p.material, name)} />)
      )}
      {room.get('counter_glass')!.map((p) => (
        <mesh key="counter_glass" geometry={p.geometry} material={mats.lid} renderOrder={2} />
      ))}
      <mesh geometry={room.get('letters')![0].geometry} material={mats.letter} />
      <Pendants />
    </group>
  );
});
