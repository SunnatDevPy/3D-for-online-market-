import * as THREE from 'three';
import type { CustomProduct } from '../custom/customProducts';
import { fillStand, STAND } from '../custom/stand';
import type { ProductDTO } from '../integrations/posContract';
import { ShopData } from '../scene/assets';
import { onRoad } from '../world/city';
import { CollisionWorld, Gate } from '../world/CollisionWorld';
import { Garage } from '../world/garage';

/** One model from public/assets/products.glb with its own pose and baked light */
export interface PiecePlacement {
  uid: string;
  model: string;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  light: [number, number, number, number];
}

export interface ItemPlacement extends PiecePlacement {
  product: ProductDTO;
  /** How far sideways a piece can lie and still rest on this one */
  reach: number;
  /** Stays in place when bought: a kilo is cut off a hanging carcass, eggs are taken out of their tray */
  fixed?: boolean;
}

export interface PriceTagPlacement {
  id: string;
  product: ProductDTO;
  position: [number, number, number];
  rotationY: number;
}

export interface StoreLayoutResult {
  collision: CollisionWorld;
  /** The automatic door at the entrance */
  gate: Gate;
  /** Cars of the car park, which can be driven */
  garage: Garage;
  /** Height of the floor, landing, step or pavement */
  groundAt(x: number, z: number): number;
  items: ItemPlacement[];
  /** Garlands, dried peppers and the like: not for sale */
  decor: PiecePlacement[];
  /** Price tags on the shelf edges */
  shelfTags: PriceTagPlacement[];
  /** The stand with products added in admin.html is there */
  stand: boolean;
}

/**
 * The piece that can really be taken when the shopper points at `item`: whatever of the same
 * product lies on top of it, so that nothing is left hanging in the air.
 */
export function topPiece(items: ItemPlacement[], item: ItemPlacement, taken: ReadonlySet<string>): ItemPlacement {
  let top = item;
  if (item.fixed) return item;
  for (;;) {
    const [x, y, z] = top.position;
    const above = items.find((o) => {
      const dy = o.position[1] - y;
      return (
        o.product.id === item.product.id &&
        dy > 0.01 &&
        dy < 0.2 && // more than that is the next shelf
        Math.hypot(o.position[0] - x, o.position[2] - z) < item.reach &&
        !taken.has(o.uid)
      );
    });
    if (!above) return top;
    top = above;
  }
}

/** Where the shopper starts: on the pavement, facing the sign */
export const START: [number, number] = [0.85, 13.3];
export const EYE_HEIGHT = 1.6;
/** Looks slightly up, so the sign is in the picture */
export const START_PITCH = 0.06;

export const CHECKOUT_ZONE_CENTER = new THREE.Vector3(-1.1, 0, 4.9);
export const CHECKOUT_ZONE_RADIUS = 1.45;
export const CHECKOUT_CAM_ANCHOR = new THREE.Vector3(-1.0, 1.58, 4.9);
export const CHECKOUT_CAM_LOOKAT = new THREE.Vector3(-2.5, 1.15, 4.55);

export interface SellerSpec {
  id: string;
  x: number;
  z: number;
  /** 0 looks to +z, pi/2 to +x */
  yaw: number;
  head: 'head_seller' | 'head_man' | 'head_woman';
  sleeves: string;
  height: number;
  /** Arms forward over a low till, or down behind a glass counter */
  hands: 'till' | 'down';
}

/** Behind the till, the meat counter and the cheese counter */
export const SELLERS: SellerSpec[] = [
  { id: 'kassa', x: -3.3, z: 5.35, yaw: Math.PI / 2, head: 'head_seller', sleeves: '#2c2d31', height: 1, hands: 'till' },
  { id: 'gosht', x: -4.74, z: -5.1, yaw: Math.PI / 2, head: 'head_seller', sleeves: '#8b8e94', height: 1.03, hands: 'down' },
  { id: 'sir', x: -4.74, z: -1.3, yaw: Math.PI / 2, head: 'head_woman', sleeves: '#2c2d31', height: 0.96, hands: 'down' }
];

export function buildStoreLayoutData(catalog: ProductDTO[], shop: ShopData, custom: CustomProduct[] = []): StoreLayoutResult {
  const collision = new CollisionWorld();
  const { room, entrance: e } = shop;
  const { street } = shop;
  collision.setRoomBounds(...street.limit);

  // walls; the left one steps back behind z = room.step
  const len = room.z1 - room.z0;
  collision.addBox((room.wallR + 9.2) / 2, 0, 9.2 - room.wallR, len, 0);
  collision.addBox(0, room.z0 - 3, 18.4, 6, 0);
  collision.addBox(room.wallL - 4, 0, 8, len, 0);
  collision.addBox(room.frontL - 1, (room.step + room.z1) / 2, 2, room.z1 - room.step, 0);
  // glass front on both sides of the door
  const door0 = e.x - e.half;
  const door1 = e.x + e.half;
  collision.addBox((door0 - 10) / 2, e.z, door0 + 10, 0.14, 0);
  collision.addBox((door1 + 9.2) / 2, e.z, 9.2 - door1, 0.14, 0);
  const gate = collision.addGate(door0, door1, e.z - 0.06, e.z + 0.06);
  // railings of the steps and the bin
  for (const x of [e.x0 + 0.06, e.x1 - 0.06]) collision.addBox(x, 9.4, 0.08, 1.64, 0);
  collision.addBox(2.68, 8.87, 0.42, 0.36, 0);
  for (const [x, z] of street.trees) collision.addBox(x, z, 0.26, 0.26, 0);
  for (const b of street.blocks) collision.addBox(...b, 0);
  for (const [x0, x1, z0, z1] of street.closed) collision.addBox((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0);
  const groundAt = (x: number, z: number): number => {
    if (z < e.z && x > room.wallL - 0.2 && x < room.wallR + 0.2) return 0;
    if (x < e.x0 || x > e.x1 || z > e.edge + e.step) return onRoad(x, z) ? street.road : e.ground;
    return z < e.edge ? 0 : e.ground / 2;
  };
  const garage = new Garage(collision, street.parked, street.cars, groundAt);

  for (const c of shop.counters) collision.addBox(c.x, c.z, c.width, c.length, 0.06);
  for (const c of shop.freezers) collision.addBox(c.x, c.z, c.width, c.length, 0.06);
  for (const [x, z, w, d] of shop.obstacles) collision.addBox(x, z, w, d, 0.06);

  for (const s of SELLERS) collision.addBox(s.x, s.z, 0.28, 0.4, 0);

  const items: ItemPlacement[] = [];
  const decor: PiecePlacement[] = [];
  const shelfTags: PriceTagPlacement[] = [];
  let uidCounter = 1;

  // every piece, its pose and light come from blender/build_shop.py
  const byModel = new Map(catalog.filter((p) => p.visual.model).map((p) => [p.visual.model, p]));
  const soldAs = new Map<string, ProductDTO>();
  for (const { key, of, pieces, reach, fixed } of shop.products) {
    const product = byModel.get(of);
    if (product) soldAs.set(key, product);
    for (const r of pieces) {
      const piece: PiecePlacement = {
        uid: `item-${uidCounter++}`,
        model: key,
        position: [r[0], r[1], r[2]],
        quaternion: [r[3], r[4], r[5], r[6]],
        light: [r[7], r[8], r[9], r[10]]
      };
      if (product) items.push({ ...piece, product, reach, fixed });
      else if (key.startsWith('x_')) decor.push(piece);
    }
  }
  for (const t of shop.tags) {
    const product = soldAs.get(t.key);
    if (product) {
      shelfTags.push({
        id: `tag-${shelfTags.length + 1}`,
        product,
        position: t.pos,
        rotationY: t.face === 2 ? 0 : (t.face * Math.PI) / 2
      });
    }
  }

  const stand = custom.length > 0;
  if (stand) {
    collision.addBox(STAND.x, STAND.z, STAND.width + 0.06, STAND.depth + 0.04, 0.06);
    const content = fillStand(custom);
    items.push(...content.items);
    shelfTags.push(...content.tags);
  }

  return { collision, gate, garage, groundAt, items, decor, shelfTags, stand };
}
