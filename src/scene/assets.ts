import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** [x, y, z, qx, qy, qz, qw, light from above, front, sides, below] */
export type PieceRow = number[];

export type ProductSheet = 'products' | 'dairy' | 'cheese' | 'fresh' | 'meat';
export type LightmapName = 'floor' | 'walls' | 'ceiling' | 'fridge' | 'fridges' | 'counters' | 'outside';

/** A wall fridge, counter or freezer: centre on the floor and length along z. face: +1 looks to +x, -1 to -x. */
export interface FridgeSpec {
  id: string;
  x: number;
  z: number;
  face: 1 | -1;
  length: number;
  doors: number;
}

/** Written by blender/build_shop.py */
export interface ShopData {
  lightmapScale: Record<LightmapName, number>;
  ceilingY: number;
  pendants: number[];
  /** Inner faces of the walls. Behind z = step the left wall moves out from frontL to wallL. */
  room: { wallR: number; wallL: number; frontL: number; step: number; z0: number; z1: number };
  door: { width: number; height: number; y: number; y0: number; y1: number };
  fridges: FridgeSpec[];
  counters: Array<{ id: string; x: number; z: number; length: number; width: number }>;
  freezers: Array<{ id: string; x: number; z: number; length: number; width: number; height: number; lidHalf: number }>;
  entrance: {
    x: number;
    half: number;
    height: number;
    z: number;
    ground: number;
    /** Landing from x0 to x1, its front edge, and the depth of the one step below it */
    x0: number;
    x1: number;
    edge: number;
    step: number;
  };
  tags: Array<{ key: string; pos: [number, number, number]; face: 1 | -1 }>;
  products: Array<{
    key: string;
    /** Key of the product it is sold as: a cut wheel is the same product as the whole one */
    of: string;
    sheet: ProductSheet;
    reach: number;
    fixed?: boolean;
    pieces: PieceRow[];
  }>;
}

export interface RoomPart {
  geometry: THREE.BufferGeometry;
  /** Material name given in Blender, see PLAIN in materials.ts */
  material: string;
}

const TEXTURES = {
  wood: true,
  wood_nr: false,
  floor: true,
  floor_rough: false,
  products: true,
  products_nr: false,
  dairy: true,
  dairy_nr: false,
  cheese: true,
  cheese_nr: false,
  fresh: true,
  fresh_nr: false,
  meat: true,
  meat_nr: false,
  pavement: true,
  granite: true,
  awning: true,
  backdrop: true,
  lm_floor: true,
  lm_walls: true,
  lm_ceiling: true,
  lm_fridge: true,
  lm_fridges: true,
  lm_counters: true,
  lm_outside: true
} as const;

export type TextureName = keyof typeof TEXTURES;

export interface ShopAssets {
  data: ShopData;
  room: Map<string, RoomPart[]>;
  products: Map<string, THREE.BufferGeometry>;
  tex: Record<TextureName, THREE.Texture>;
}

/** Tiled surfaces; everything else is an atlas and must not wrap. */
const TILED: TextureName[] = ['wood', 'wood_nr', 'floor', 'floor_rough', 'pavement', 'granite', 'awning', 'backdrop'];

const BASE = './assets/';
let loaded: ShopAssets | null = null;
let pending: Promise<ShopAssets> | null = null;

/** Assets must be loaded with loadShopAssets() before any component that calls this is mounted. */
export function getShopAssets(): ShopAssets {
  if (!loaded) throw new Error('Shop assets are not loaded yet');
  return loaded;
}

export function hasShopAssets(): boolean {
  return loaded !== null;
}

/** Loads everything once. A failed load can be retried by calling it again. */
export function loadShopAssets(smallTextures: boolean): Promise<ShopAssets> {
  pending ??= load(smallTextures).then(
    (a) => (loaded = a),
    (err: unknown) => {
      pending = null;
      throw err;
    }
  );
  return pending;
}

async function load(smallTextures: boolean): Promise<ShopAssets> {
  const gltf = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const dir = BASE + (smallTextures ? 'tex-small/' : 'tex/');

  const loadTexture = async (name: TextureName): Promise<[TextureName, THREE.Texture]> => {
    const t = await texLoader.loadAsync(`${dir}${name}.webp`);
    t.flipY = false;
    t.colorSpace = TEXTURES[name] ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (name.startsWith('lm_')) {
      t.channel = 1;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
    } else {
      t.anisotropy = smallTextures ? 4 : 8;
      if (TILED.includes(name)) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    }
    return [name, t];
  };

  const [data, room, products, ...textures] = await Promise.all([
    fetch(`${BASE}shop.json`).then((r) => {
      if (!r.ok) throw new Error(`shop.json: ${r.status}`);
      return r.json() as Promise<ShopData>;
    }),
    gltf.loadAsync(`${BASE}room.glb`),
    gltf.loadAsync(`${BASE}products.glb`),
    ...(Object.keys(TEXTURES) as TextureName[]).map(loadTexture)
  ]);

  const roomParts = new Map<string, RoomPart[]>();
  for (const node of room.scene.children) {
    const parts: RoomPart[] = [];
    node.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        parts.push({
          geometry: o.geometry as THREE.BufferGeometry,
          material: (o.material as THREE.Material).name
        });
      }
    });
    roomParts.set(node.name, parts);
  }

  const productGeo = new Map<string, THREE.BufferGeometry>();
  for (const node of products.scene.children) {
    if (node instanceof THREE.Mesh) productGeo.set(node.name, node.geometry as THREE.BufferGeometry);
  }

  return {
    data,
    room: roomParts,
    products: productGeo,
    tex: Object.fromEntries(textures) as Record<TextureName, THREE.Texture>
  };
}
