import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { pictureTexture } from '../custom/customProducts';
import { buildShape, type CustomShape, type Outline } from '../custom/shapes';

interface Props {
  picture: HTMLCanvasElement;
  outline: Outline;
  shape: CustomShape;
  /** metres */
  height: number;
  depth: number;
}

const Light: React.FC = () => {
  const { gl, scene } = useThree();
  useEffect(() => {
    const maker = new THREE.PMREMGenerator(gl);
    const env = maker.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.55;
    maker.dispose();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene]);
  return null;
};

const Model: React.FC<Props & { drag: React.RefObject<{ turn: number; held: boolean }> }> = ({ picture, outline, shape, height, depth, drag }) => {
  const ref = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const g = buildShape(shape, outline, height, depth);
    g.computeBoundingSphere();
    const k = 1 / g.boundingSphere!.radius; // any size fills the window
    return g.scale(k, k, k);
  }, [shape, outline, height, depth]);
  const texture = useMemo(() => pictureTexture(picture), [picture]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame((_, dt) => {
    if (!drag.current.held) drag.current.turn += Math.min(dt, 0.05) * 0.7;
    if (ref.current) ref.current.rotation.y = drag.current.turn;
  });
  return (
    <mesh ref={ref} geometry={geometry}>
      <meshStandardMaterial map={texture} roughness={0.55} />
    </mesh>
  );
};

/** The finished product, turning slowly; it can also be turned with the mouse or a finger. */
export const Preview3D: React.FC<Props> = (props) => {
  const drag = useRef({ turn: -0.5, held: false });
  return (
    <div
      className="preview"
      onPointerDown={(e) => {
        drag.current.held = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current.held) drag.current.turn += e.movementX * 0.012;
      }}
      onPointerUp={() => (drag.current.held = false)}
      onPointerCancel={() => (drag.current.held = false)}
    >
      <Canvas camera={{ position: [0, 0.55, 3.5], fov: 36 }} onCreated={({ camera }) => camera.lookAt(0, 0, 0)}>
        <Light />
        <Model {...props} drag={drag} />
      </Canvas>
    </div>
  );
};
