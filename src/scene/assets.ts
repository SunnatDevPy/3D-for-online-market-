import * as THREE from 'three';
import type { CustomProduct } from '../custom/customProducts';
import type { BoardId } from '../core/ads';
import type { CarModel } from '../world/traffic';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** [x, y, z, qx, qy, qz, qw, light from above, front, sides, below] */
export type PieceRow = number[];

export type ProductSheet = 'products' | 'dairy' | 'cheese' | 'fresh' | 'meat' | 'dry' | 'bread' | 'rulet';
export type LightmapName = 'floor' | 'walls' | 'ceiling' | 'fridge' | 'fridges' | 'counters' | 'dry' | 'bakery' | 'outside' | 'street' | 'city' | 'district';

/** Which way a piece of furniture looks: +1 to +x, -1 to -x, 2 to +z. */
export type Face = 1 | -1 | 2;

/** A wall fridge: centre on the floor and length along z */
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
  /** x, z */
  pendants: Array<[number, number]>;
  /** Things you cannot walk through: x, z, size along x, size along z */
  obstacles: Array<[number, number, number, number]>;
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
  /** The street before the shop, see blender/street.py */
  street: {
    /** Heights */
    road: number;
    pavement: number;
    parked: Array<{ model: CarModel; x: number; z: number; yaw: number; color: string }>;
    paints: Record<string, number[]>;
    /** x, z, size, turn, kind */
    trees: Array<[number, number, number, number, number]>;
    /** wheel: radius, track: half the distance between the wheels */
    cars: Record<CarModel, { length: number; width: number; wheel: number; tyre: number; track: number; axles: number[] }>;
    /** x, z, width, depth of everything that stops a walker */
    blocks: Array<[number, number, number, number]>;
    /** x, z under the street lamps */
    lamps: Array<[number, number]>;
    /** The same for the winding roads */
    lamps2: Array<[number, number]>;
    /** x0, x1, z0, z1: behind the houses, where nobody can go */
    closed: Array<[number, number, number, number]>;
    /** x, z, turn: benches and chairs with somebody on them */
    seats: Array<[number, number, number]>;
    /** x0, x1, z0, z1: the end of the map */
    limit: [number, number, number, number];
    boards: Array<{ id: BoardId; pos: [number, number, number]; w: number; h: number; yaw: number }>;
  };
  tags: Array<{ key: string; pos: [number, number, number]; face: Face }>;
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
  dry: true,
  dry_nr: false,
  bread: true,
  bread_nr: false,
  rulet: true,
  rulet_nr: false,
  people: true,
  people_nr: false,
  wicker: true,
  ornament: true,
  concrete: true,
  subway: true,
  pavement: true,
  granite: true,
  asphalt: true,
  grass: true,
  awning: true,
  facade: true,
  shopfronts: true,
  leaves: true,
  backdrop: true,
  lm_floor: true,
  lm_walls: true,
  lm_ceiling: true,
  lm_fridge: true,
  lm_fridges: true,
  lm_counters: true,
  lm_dry: true,
  lm_bakery: true,
  lm_outside: true,
  lm_street: true,
  lm_city: true,
  lm_district: true,
  tower_a: true,
  tower_b: true
} as const;

export type TextureName = keyof typeof TEXTURES;

export interface ShopAssets {
  data: ShopData;
  room: Map<string, RoomPart[]>;
  products: Map<string, THREE.BufferGeometry>;
  /** Parts of the sellers and shoppers, see blender/people.py */
  people: Map<string, THREE.BufferGeometry>;
  /** The same parts with fewer triangles, see blender/crowd.py */
  crowd: Map<string, THREE.BufferGeometry>;
  tex: Record<TextureName, THREE.Texture>;
  /** Own pictures of the products added in admin.html, by model name */
  customTex: Map<string, THREE.Texture>;
}

/** Tiled surfaces; everything else is an atlas and must not wrap. */
const TILED: TextureName[] = ['wood', 'wood_nr', 'floor', 'floor_rough', 'pavement', 'granite', 'asphalt', 'grass', 'awning', 'facade', 'tower_a', 'tower_b', 'shopfronts', 'backdrop'];
/** Room meshes have one texture unit per 2.4 m; these pictures show less and repeat more often. */
const REPEAT: Partial<Record<TextureName, number>> = { wicker: 8, ornament: 6, concrete: 1, subway: 4 };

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
      t.anisotropy = smallTextures ? 4 : 12;
      const repeat = REPEAT[name];
      if (repeat || TILED.includes(name)) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (repeat) t.repeat.setScalar(repeat);
    }
    return [name, t];
  };

  const [data, room, products, people, crowd, ...textures] = await Promise.all([
    fetch(`${BASE}shop.json`).then((r) => {
      if (!r.ok) throw new Error(`shop.json: ${r.status}`);
      return r.json() as Promise<ShopData>;
    }),
    gltf.loadAsync(`${BASE}room.glb`),
    gltf.loadAsync(`${BASE}products.glb`),
    gltf.loadAsync(`${BASE}people.glb`),
    gltf.loadAsync(`${BASE}crowd.glb`),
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

  const meshes = (scene: THREE.Object3D) =>
    new Map(scene.children.flatMap((o) => (o instanceof THREE.Mesh ? [[o.name, o.geometry as THREE.BufferGeometry]] : [])));

  return {
    data,
    room: roomParts,
    products: meshes(products.scene),
    people: meshes(people.scene),
    crowd: meshes(crowd.scene),
    tex: Object.fromEntries(textures) as Record<TextureName, THREE.Texture>,
    customTex: new Map()
  };
}

export function addCustomModels(list: CustomProduct[]): void {
  const a = getShopAssets();
  for (const c of list) {
    a.products.set(c.model, c.geometry);
    a.customTex.set(c.model, c.texture);
  }
}
