import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useSettings } from '../core/settings';
import { ENV_POS, setStreetEnv, withCaptureLeds } from './materials';

export type GraphicsQuality = 'high' | 'low';

export const TONE_MAPPING = THREE.NeutralToneMapping;
export const EXPOSURE = 0.82;
/** Over the empty places of the car park, higher than the cars */
const STREET_POS = new THREE.Vector3(0.5, 2.6, 18);

/**
 * Photographs the finished shop once and uses that picture for all reflections and for the light
 * on moving things (cart, doors). Must be mounted inside the same Suspense boundary as the shop.
 */
export const EnvCapture: React.FC<{ onReady: () => void }> = ({ onReady }) => {
  const { gl, scene } = useThree();
  const frame = useRef(0);
  const target = useRef<THREE.WebGLRenderTarget | null>(null);
  const street = useRef<THREE.WebGLRenderTarget | null>(null);

  useFrame(() => {
    if (frame.current < 0) return;
    if (++frame.current < 3) return; // let instanced meshes and canvases upload first
    frame.current = -1;
    // flakes close to the camera would be blots in every window
    const flakes = scene.getObjectByName('qor');
    if (flakes) flakes.visible = false;
    const pmrem = new THREE.PMREMGenerator(gl);
    // the second round lights the old fixtures with the first picture, the third settles it
    withCaptureLeds(() => {
      for (let i = 0; i < 3; i++) {
        const next = pmrem.fromScene(scene, 0, 0.05, 900, { size: 512, position: ENV_POS });
        scene.environment = next.texture;
        target.current?.dispose();
        target.current = next;
      }
    });
    // and one picture of the street with the sun in it, for the cars and the outside of the window
    const sunColor = new THREE.Color(1, 0.94, 0.84).multiplyScalar(330);
    const sun = new THREE.Mesh(new THREE.SphereGeometry(3), new THREE.MeshBasicMaterial({ color: sunColor }));
    sun.position.set(-0.45, 1, 0.6).normalize().multiplyScalar(50).add(STREET_POS);
    scene.add(sun);
    street.current?.dispose();
    street.current = pmrem.fromScene(scene, 0, 0.1, 900, { size: 256, position: STREET_POS });
    scene.remove(sun);
    sun.geometry.dispose();
    sun.material.dispose();
    setStreetEnv(street.current.texture);
    pmrem.dispose();
    if (flakes) flakes.visible = true;
    onReady();
  });

  useEffect(
    () => () => {
      scene.environment = null;
      setStreetEnv(null);
      street.current?.dispose();
      street.current = null;
      target.current?.dispose();
      target.current = null;
      frame.current = 0;
    },
    [scene]
  );
  return null;
};

/**
 * Reports once when the picture stays below 45 frames per second for four seconds.
 * It never switches back, because a resolution that jumps up and down is itself a flicker.
 */
export const AdaptiveResolution: React.FC<{ onSlow: () => void }> = ({ onSlow }) => {
  const s = useRef({ time: 0, frames: 0, bad: 0, done: false });
  useFrame((_, dt) => {
    const v = s.current;
    if (v.done || dt > 0.5) return; // a long gap means the tab was hidden
    v.time += dt;
    v.frames++;
    if (v.time < 1) return;
    v.bad = v.frames / v.time < 45 ? v.bad + 1 : 0;
    v.time = v.frames = 0;
    if (v.bad >= 4) {
      v.done = true;
      onSlow();
    }
  });
  return null;
};

/** Brightness from the settings */
export const Brightness: React.FC = () => {
  const gl = useThree((s) => s.gl);
  const { brightness } = useSettings();
  useEffect(() => {
    gl.toneMappingExposure = EXPOSURE * brightness;
  }, [gl, brightness]);
  return null;
};

/** Screen effects. "Past" draws straight to the screen, with the same light and colours. */
export const ScreenEffects: React.FC<{ quality: GraphicsQuality }> = ({ quality }) =>
  quality === 'high' ? (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur luminanceThreshold={1.6} luminanceSmoothing={0.4} intensity={0.22} radius={0.6} />
      <Vignette eskil={false} offset={0.28} darkness={0.26} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <HueSaturation saturation={0.07} />
      <BrightnessContrast brightness={0} contrast={0.06} />
    </EffectComposer>
  ) : null;
