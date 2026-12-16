import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { ENV_POS, withCaptureLeds } from './materials';

export type GraphicsQuality = 'high' | 'low';

export const TONE_MAPPING = THREE.NeutralToneMapping;
export const EXPOSURE = 0.82;

/**
 * Photographs the finished shop once and uses that picture for all reflections and for the light
 * on moving things (cart, doors). Must be mounted inside the same Suspense boundary as the shop.
 */
export const EnvCapture: React.FC<{ onReady: () => void }> = ({ onReady }) => {
  const { gl, scene } = useThree();
  const frame = useRef(0);
  const target = useRef<THREE.WebGLRenderTarget | null>(null);

  useFrame(() => {
    if (frame.current < 0) return;
    if (++frame.current < 3) return; // let instanced meshes and canvases upload first
    frame.current = -1;
    const pmrem = new THREE.PMREMGenerator(gl);
    // the second round lights the old fixtures with the first picture, the third settles it
    withCaptureLeds(() => {
      for (let i = 0; i < 3; i++) {
        const next = pmrem.fromScene(scene, 0, 0.05, 40, { size: 512, position: ENV_POS });
        scene.environment = next.texture;
        target.current?.dispose();
        target.current = next;
      }
    });
    pmrem.dispose();
    onReady();
  });

  useEffect(
    () => () => {
      scene.environment = null;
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

/** Screen effects. "Past" draws straight to the screen, with the same light and colours. */
export const ScreenEffects: React.FC<{ quality: GraphicsQuality }> = ({ quality }) =>
  quality === 'high' ? (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur luminanceThreshold={1.6} luminanceSmoothing={0.4} intensity={0.22} radius={0.6} />
      <Vignette eskil={false} offset={0.25} darkness={0.32} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  ) : null;
