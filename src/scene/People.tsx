import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { Garage } from '../world/garage';
import { CAR_NAMES } from '../world/garage';
import type { CarModel } from '../world/traffic';
import type { OnlineClient } from '../online/OnlineClient';
import { SELLERS, type SellerSpec } from '../r3f/StoreLayoutData';
import { getShopAssets } from './assets';

export type Head = 'head_seller' | 'head_man' | 'head_woman';
type Torso = 'torso_vest' | 'torso_jacket';

/** Cloth that takes a colour chosen here; hands, faces, shoes and the vest keep their own. */
function makeMaterial(color: string): THREE.MeshStandardMaterial {
  const { tex } = getShopAssets();
  const m = new THREE.MeshStandardMaterial({
    map: tex.people,
    normalMap: tex.people_nr,
    normalScale: new THREE.Vector2(0.9, -0.9),
    roughness: 0.72,
    envMapIntensity: 1.1
  });
  const tint = { value: new THREE.Color(color) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = tint;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTint;')
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n\tdiffuseColor.rgb *= mix( vec3( 1.0 ), uTint, texture2D( normalMap, vNormalMapUv ).b );'
      )
      // blue holds the mask, so the height of the normal is worked out
      .replace(
        '#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replace(
          'mapN.xy *= normalScale;',
          'mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) );\n\tmapN.xy *= normalScale;'
        )
      );
  };
  m.customProgramCacheKey = () => 'people';
  return m;
}

/** The joints of a person. `part` makes what hangs on each of them; side -1 is the mirrored one. The face looks to +z. */
export class Rig {
  readonly root = new THREE.Group();
  readonly head: THREE.Object3D;
  readonly body = new THREE.Group();
  readonly arm: Array<{ upper: THREE.Object3D; fore: THREE.Object3D }> = [];
  readonly leg: Array<{ upper: THREE.Object3D; lower: THREE.Object3D }> = [];

  constructor(part: (name: string, side: 1 | -1) => THREE.Object3D, head: Head, torso: Torso, height = 1) {
    this.root.scale.setScalar(height);
    this.root.add(this.body);
    this.body.position.y = 0.94;
    this.body.add(part(torso, 1));
    this.head = part(head, 1);
    this.head.position.set(0, 0.535, -0.012);
    this.body.add(this.head);
    for (const side of [1, -1] as const) {
      const joint = (parent: THREE.Object3D, name: string, x: number, y: number, z: number) => {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        g.add(part(name, side));
        parent.add(g);
        return g;
      };
      const upper = joint(this.body, 'arm_upper', side * 0.186, 0.455, -0.012);
      this.arm.push({ upper, fore: joint(upper, 'arm_fore', 0, -0.285, 0) });
      const thigh = joint(this.root, 'leg_upper', side * 0.092, 0.925, 0);
      this.leg.push({ upper: thigh, lower: joint(thigh, 'leg_lower', 0, -0.44, 0) });
      upper.rotation.z = side * 0.05;
    }
  }

  /** phase: 2 pi for two steps; speed: 0 standing, 1 walking */
  walk(phase: number, speed: number): void {
    for (let i = 0; i < 2; i++) {
      const s = Math.sin(phase + i * Math.PI);
      const c = Math.cos(phase + i * Math.PI);
      this.leg[i].upper.rotation.x = -0.48 * s * speed;
      this.leg[i].lower.rotation.x = (0.1 + 0.75 * Math.max(0, c)) * speed;
      this.arm[i].upper.rotation.x = 0.42 * s * speed;
      this.arm[i].fore.rotation.x = -0.12 - 0.35 * speed;
    }
    this.body.position.y = 0.94 - 0.022 * speed * (0.5 - 0.5 * Math.cos(phase * 2));
  }

  /** Thighs level, feet on the ground: for somebody on a bench with its seat 0.45 m high */
  sit(): void {
    for (let i = 0; i < 2; i++) {
      this.leg[i].upper.position.y = 0.53;
      this.leg[i].upper.rotation.x = -1.5;
      this.leg[i].lower.rotation.x = 1.46;
      this.arm[i].upper.rotation.x = -0.5;
      this.arm[i].fore.rotation.x = -0.75;
    }
    this.body.position.y = 0.55;
  }

  /** Back on their feet after sit() */
  stand(): void {
    for (const l of this.leg) l.upper.position.y = 0.925;
  }
}

/** A person with own meshes: sellers and the other visitors */
export class Figure extends Rig {
  private material: THREE.MeshStandardMaterial;

  constructor(head: Head, torso: Torso, color: string, height = 1) {
    const { people } = getShopAssets();
    const material = makeMaterial(color);
    const part = (name: string, side: 1 | -1) => {
      const mesh = new THREE.Mesh(people.get(name), material);
      mesh.scale.x = side;
      return mesh;
    };
    super(part, head, torso, height);
    this.material = material;
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial());
    shadow.position.y = 0.012;
    shadow.renderOrder = 1;
    this.root.add(shadow);
  }

  dispose(): void {
    this.material.dispose();
  }
}

export const shadowGeometry = new THREE.PlaneGeometry(0.95, 0.85).rotateX(-Math.PI / 2);
let shadow: THREE.MeshBasicMaterial | null = null;
/** Soft dark spot under the feet */
export function shadowMaterial(): THREE.MeshBasicMaterial {
  if (shadow) return shadow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const fade = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  fade.addColorStop(0, 'rgba(0,0,0,.62)');
  fade.addColorStop(0.45, 'rgba(0,0,0,.30)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  shadow = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  return shadow;
}

const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (now: number, goal: number, rate: number, dt: number) => now + (goal - now) * (1 - Math.exp(-rate * dt));

function greetingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(6, 6, 628, 118, 40);
  g.fill();
  g.beginPath();
  g.moveTo(296, 122);
  g.lineTo(320, 154);
  g.lineTo(344, 122);
  g.fill();
  g.fillStyle = '#16181c';
  g.font = '700 58px "Plus Jakarta Sans", Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('Assalomu alaykum!', 320, 86);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Stands behind a counter, looks at you, and greets you once when you come up to it. */
const Seller: React.FC<{ spec: SellerSpec; you: React.MutableRefObject<THREE.Vector3> }> = ({ spec, you }) => {
  const { figure, bubble } = useMemo(() => {
    const f = new Figure(spec.head, 'torso_vest', spec.sleeves, spec.height);
    const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: greetingTexture(), transparent: true, depthTest: false, opacity: 0, toneMapped: false }));
    b.scale.set(0.62, 0.155, 1);
    b.position.y = 1.98;
    b.renderOrder = 5;
    f.root.add(b);
    f.root.position.set(spec.x, 0, spec.z);
    f.root.rotation.y = spec.yaw;
    return { figure: f, bubble: b };
  }, [spec]);
  useEffect(
    () => () => {
      figure.dispose();
      bubble.material.map?.dispose();
      bubble.material.dispose();
    },
    [figure, bubble]
  );
  const s = useRef({ greet: 0, near: false, look: 0, nod: 0 });

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const t = clock.elapsedTime + spec.z;
    const v = s.current;
    const dx = you.current.x - spec.x;
    const dz = you.current.z - spec.z;
    const dist = Math.hypot(dx, dz);
    const angle = turn(Math.atan2(dx, dz) - spec.yaw);
    const sees = dist < 6 && Math.abs(angle) < 1.9 && you.current.z < 8.6;
    if (sees && dist < 2.9 && !v.near) {
      v.near = true;
      v.greet = 2.8;
    } else if (dist > 5) v.near = false;
    v.greet = Math.max(0, v.greet - dt);

    const idle = Math.sin(t * 0.37) * 0.35 * Math.max(0, Math.sin(t * 0.13));
    v.look = ease(v.look, sees ? THREE.MathUtils.clamp(angle, -1.05, 1.05) : idle, 5, dt);
    v.nod = ease(v.nod, sees ? 0.02 : 0.2, 3, dt);
    figure.head.rotation.set(v.nod, v.look * 0.8, 0, 'YXZ');
    figure.body.rotation.y = v.look * 0.2;
    figure.body.position.y = 0.94 + Math.sin(t * 1.5) * 0.002;

    // the right hand comes up to greet
    const hello = v.greet > 0.5 ? 1 : 0;
    const [left, right] = figure.arm;
    const [up, fore, inward] = spec.hands === 'till' ? [-0.42, -0.95, 0.35] : [0.04, -0.3, 0.1];
    left.upper.rotation.x = up + Math.sin(t * 0.9) * 0.015;
    left.fore.rotation.x = fore;
    left.fore.rotation.z = -inward;
    right.upper.rotation.x = ease(right.upper.rotation.x, hello ? -0.75 : up, 7, dt);
    right.upper.rotation.z = ease(right.upper.rotation.z, hello ? -0.35 : -0.05, 7, dt);
    right.fore.rotation.x = ease(right.fore.rotation.x, hello ? -2.0 : fore, 7, dt);
    right.fore.rotation.z = ease(right.fore.rotation.z, hello ? Math.sin(t * 9) * 0.28 : inward, 9, dt);
    bubble.material.opacity = ease(bubble.material.opacity, hello, 8, dt);
    bubble.visible = bubble.material.opacity > 0.01;
  });

  return <primitive object={figure.root} />;
};

export const Sellers: React.FC<{ playerPosRef: React.MutableRefObject<THREE.Vector3> }> = ({ playerPosRef }) => (
  <group name="Sellers">
    {SELLERS.map((s) => (
      <Seller key={s.id} spec={s} you={playerPosRef} />
    ))}
  </group>
);

export const JACKETS = ['#2f4a6d', '#7a2f35', '#3f5a43', '#8a6a45', '#4a4450', '#b9a78c', '#2b2d33', '#5b7a86'];

interface Walker {
  figure: Figure;
  phase: number;
  speed: number;
  yaw: number;
  seen: number;
  label: THREE.Sprite;
  chat: THREE.Sprite;
  name: string;
  sub: string;
  msg: string;
}

/** What stands above an online visitor: a green dot, their name, and walking/car status */
function nameTexture(name: string, sub: string): { map: THREE.CanvasTexture; ratio: number } {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = '700 44px "Plus Jakarta Sans", Arial, sans-serif';
  const subFont = '600 28px "Plus Jakarta Sans", Arial, sans-serif';
  g.font = font;
  const w1 = g.measureText(name).width;
  g.font = subFont;
  const w2 = g.measureText(sub).width;
  c.width = Math.ceil(Math.max(w1 + 112, w2 + 112, 284));
  c.height = 116;
  g.fillStyle = 'rgba(16, 19, 24, 0.82)';
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, 30);
  g.fill();
  g.fillStyle = '#3ddc7f';
  g.beginPath();
  g.arc(44, 42, 13, 0, 7);
  g.fill();
  g.font = font;
  g.fillStyle = '#ffffff';
  g.fillText(name, 74, 58);
  g.font = subFont;
  g.fillStyle = '#a9e9c4';
  g.fillText(sub, 74, 96);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, ratio: c.width / c.height };
}

function chatBubbleTexture(msg: string): { map: THREE.CanvasTexture; ratio: number } {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = '700 42px "Plus Jakarta Sans", "Segoe UI Emoji", Arial, sans-serif';
  g.font = font;
  const tw = g.measureText(msg).width;
  c.width = Math.ceil(Math.max(tw + 76, 180));
  c.height = 118;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(4, 4, c.width - 8, 86, 28);
  g.fill();
  g.beginPath();
  g.moveTo(c.width / 2 - 16, 88);
  g.lineTo(c.width / 2, 114);
  g.lineTo(c.width / 2 + 16, 88);
  g.fill();
  g.fillStyle = '#111827';
  g.font = font;
  g.textAlign = 'center';
  g.fillText(msg, c.width / 2, 62);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, ratio: c.width / c.height };
}

function setLabel(w: Walker, name: string, sub: string): void {
  w.name = name;
  w.sub = sub;
  w.label.userData.text = name;
  const { map, ratio } = nameTexture(name, sub);
  w.label.material.map?.dispose();
  w.label.material.map = map;
  w.label.material.needsUpdate = true;
  w.label.userData.ratio = ratio;
}

function setChatBubble(w: Walker, msg: string): void {
  w.msg = msg;
  if (!msg) {
    w.chat.visible = false;
    return;
  }
  const { map, ratio } = chatBubbleTexture(msg);
  w.chat.material.map?.dispose();
  w.chat.material.map = map;
  w.chat.material.needsUpdate = true;
  w.chat.userData.ratio = ratio;
}

function disposeWalker(w: Walker): void {
  w.figure.dispose();
  w.label.material.map?.dispose();
  w.label.material.dispose();
  w.chat.material.map?.dispose();
  w.chat.material.dispose();
}

/** Other people who have the shop open, walking where they really walk. */
export const Shoppers: React.FC<{ online: OnlineClient; groundAt: (x: number, z: number) => number; garage: Garage }> = ({ online, groundAt, garage }) => {
  const group = useRef<THREE.Group>(null);
  const walkers = useRef(new Map<number, Walker>());

  useEffect(() => {
    const all = walkers.current;
    return () => {
      for (const w of all.values()) disposeWalker(w);
      all.clear();
    };
  }, []);

  useFrame((state, rawDt) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(0.1, rawDt);
    const now = state.clock.elapsedTime;
    for (const o of online.state.others) {
      let w = walkers.current.get(o.id);
      if (!w) {
        const figure = new Figure(o.id % 2 ? 'head_man' : 'head_woman', 'torso_jacket', JACKETS[o.id % JACKETS.length], o.id % 2 ? 1 : 0.94);
        figure.root.position.set(o.x, groundAt(o.x, o.z), o.z);
        const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
        label.name = 'ism';
        label.renderOrder = 6;
        const chat = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
        chat.name = 'chat';
        chat.renderOrder = 7;
        chat.visible = false;
        w = { figure, phase: 0, speed: 0, yaw: o.yaw + Math.PI, seen: now, label, chat, name: '', sub: '', msg: '' };
        g.add(label);
        g.add(chat);
        walkers.current.set(o.id, w);
        g.add(figure.root);
      }
      w.seen = now;
      const name = o.name || `Mehmon ${o.id}`;
      const carName = o.model && o.model in CAR_NAMES ? CAR_NAMES[o.model as CarModel] : '';
      const sub = carName ? `🚗 ${carName}` : 'onlayn mijoz';
      if (name !== w.name || sub !== w.sub) setLabel(w, name, sub);
      if (o.msg !== w.msg) setChatBubble(w, o.msg);
      const p = w.figure.root.position;
      const [x0, z0] = [p.x, p.z];
      const far = Math.hypot(o.x - x0, o.z - z0) > 6;
      p.x = far ? o.x : ease(x0, o.x, 6, dt);
      p.z = far ? o.z : ease(z0, o.z, 6, dt);
      p.y = ease(p.y, groundAt(p.x, p.z), 9, dt);
      const moved = far ? 0 : Math.hypot(p.x - x0, p.z - z0);
      w.speed = ease(w.speed, Math.min(1, moved / dt / 1.6), 8, dt);
      w.phase += moved * 4.4;
      w.yaw += turn(o.yaw + Math.PI - w.yaw) * (1 - Math.exp(-7 * dt));
      w.figure.root.rotation.y = w.yaw;
      w.figure.walk(w.phase, w.speed < 0.02 ? 0 : w.speed);
      const near = Math.hypot(p.x - state.camera.position.x, p.z - state.camera.position.z);
      const drives = Boolean(carName) || garage.cars[o.car]?.by === o.id;
      w.figure.root.visible = near > 0.55 && !drives;
      const high = 0.2 * Math.min(4, Math.max(1, near / 5));
      const baseH = p.y + (drives ? 1.65 : 1.86);
      w.label.scale.set(high * (w.label.userData.ratio as number), high, 1);
      w.label.position.set(p.x, baseH + high / 2, p.z);
      w.label.visible = near > 0.8 && near < 75;
      if (w.msg && near > 0.8 && near < 65) {
        const ch = high * 1.08;
        w.chat.scale.set(ch * ((w.chat.userData.ratio as number) || 2), ch, 1);
        w.chat.position.set(p.x, baseH + high + ch * 0.58, p.z);
        w.chat.visible = true;
      } else {
        w.chat.visible = false;
      }
    }
    for (const [id, w] of walkers.current) {
      if (w.seen === now) continue;
      g.remove(w.figure.root);
      g.remove(w.label);
      g.remove(w.chat);
      disposeWalker(w);
      walkers.current.delete(id);
    }
  });

  return <group ref={group} name="Shoppers" />;
};
