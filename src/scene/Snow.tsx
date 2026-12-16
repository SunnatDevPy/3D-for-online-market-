import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { GraphicsQuality } from './SceneLight';
import { getShopAssets } from './assets';

/** The flakes fill a box that goes with the camera */
const BOX = new THREE.Vector3(36, 13, 36);
const COUNT = 8500;

/** Falling snow. All flakes move on the graphics card; none falls inside the shop or under its awning. */
export const Snowfall: React.FC<{ night: boolean; quality: GraphicsQuality }> = ({ night, quality }) => {
  const { data } = getShopAssets();
  const points = useMemo(() => {
    const at = new Float32Array(COUNT * 3);
    const own = new Float32Array(COUNT * 2);
    for (let i = 0; i < COUNT; i++) {
      at.set([Math.random() * BOX.x, Math.random() * BOX.y, Math.random() * BOX.z], i * 3);
      own.set([Math.random(), Math.random()], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('own', new THREE.BufferAttribute(own, 2));
    const { room, entrance } = data;
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uHeight: { value: 720 },
        uColor: { value: new THREE.Color() },
        uBox: { value: BOX },
        uRoof: { value: new THREE.Vector4(room.wallL - 8, room.wallR + 5, entrance.z + 1.3, 4.6) }
      },
      vertexShader: /* glsl */ `
        uniform float uTime, uHeight;
        uniform vec3 uBox;
        uniform vec4 uRoof;
        attribute vec2 own;
        varying float vA;
        void main() {
          vec3 p = position;
          p.y -= uTime * ( 0.75 + 0.65 * own.x );
          p.x += uTime * 0.28 + 0.35 * sin( uTime * ( 0.5 + own.y ) + own.x * 40.0 );
          p.z += 0.35 * cos( uTime * ( 0.6 + own.x ) + own.y * 40.0 );
          p = mod( p - cameraPosition, uBox ) - 0.5 * uBox + cameraPosition;
          vec4 v = viewMatrix * vec4( p, 1.0 );
          gl_Position = projectionMatrix * v;
          float size = 0.034 + 0.036 * own.y;
          float px = size * projectionMatrix[ 1 ][ 1 ] * uHeight * 0.5 / max( - v.z, 0.1 );
          // flakes smaller than a pixel would flicker: they stay one pixel and a half and get paler
          gl_PointSize = clamp( px, 1.8, 26.0 );
          vA = min( 1.0, px / 1.8 ) * smoothstep( 0.35, 1.2, - v.z ) * ( 1.0 - smoothstep( 0.38, 0.5, length( ( p - cameraPosition ).xz ) / uBox.x ) );
          if ( p.x > uRoof.x && p.x < uRoof.y && p.z < uRoof.z && p.y < uRoof.w ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vA;
        void main() {
          float d = length( gl_PointCoord - 0.5 ) * 2.0;
          gl_FragColor = vec4( uColor, vA * 0.9 * ( 1.0 - smoothstep( 0.35, 1.0, d ) ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 5;
    p.name = 'qor';
    return p;
  }, [data]);

  useEffect(
    () => () => {
      points.geometry.dispose();
      (points.material as THREE.Material).dispose();
    },
    [points]
  );

  useEffect(() => {
    points.geometry.setDrawRange(0, quality === 'high' ? COUNT : 2500);
    (points.material as THREE.ShaderMaterial).uniforms.uColor.value.setScalar(night ? 0.42 : 1.1);
  }, [points, quality, night]);

  useFrame(({ clock, gl }) => {
    const { uniforms } = points.material as THREE.ShaderMaterial;
    uniforms.uTime.value = clock.elapsedTime;
    uniforms.uHeight.value = gl.domElement.height;
  });

  return <primitive object={points} />;
};
