import * as THREE from 'three';
import { ProductCategory, ProductDTO, ProductShape } from '../integrations/posContract';
import { ShopData } from '../scene/assets';
import { CollisionWorld, Gate } from '../world/CollisionWorld';

export interface ItemPlacement {
  uid: string;
  product: ProductDTO;
  shape: ProductShape;
  zone: ProductCategory;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  tintHex: string;
  /** Realistic model (public/assets/products.glb) with its own pose and baked light */
  model?: string;
  quaternion?: [number, number, number, number];
  light?: [number, number, number, number];
  /** How far sideways a piece can lie and still rest on this one */
  reach?: number;
  /** Stays in place when bought: a kilo is cut off a hanging carcass */
  fixed?: boolean;
}

export interface PriceTagPlacement {
  id: string;
  product: ProductDTO;
  position: [number, number, number];
  rotationY: number;
}

export interface ZoneBoundsInfo {
  zone: ProductCategory;
  center: [number, number, number];
  cullDistance: number;
}

export interface StoreLayoutResult {
  collision: CollisionWorld;
  /** The automatic door at the entrance */
  gate: Gate;
  /** Height of the floor, landing, step or pavement */
  groundAt(x: number, z: number): number;
  items: ItemPlacement[];
  priceTags: PriceTagPlacement[];
  /** Small tags on the rails of the fridges, counters and freezers */
  shelfTags: PriceTagPlacement[];
  zones: ZoneBoundsInfo[];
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
        Math.hypot(o.position[0] - x, o.position[2] - z) < (item.reach ?? 0.115) &&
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

export const CHECKOUT_ZONE_CENTER = new THREE.Vector3(-1.1, 0, 4.9);
export const CHECKOUT_ZONE_RADIUS = 1.45;
export const CHECKOUT_CAM_ANCHOR = new THREE.Vector3(-1.0, 1.58, 4.9);
export const CHECKOUT_CAM_LOOKAT = new THREE.Vector3(-2.5, 1.15, 4.55);

/**
 * Helper: transform a local point inside a fixture (pos + rotY) into world coordinates.
 */
function toWorld(
  fx: number,
  fy: number,
  fz: number,
  fRotY: number,
  lx: number,
  ly: number,
  lz: number,
  lRotY = 0
): { pos: [number, number, number]; rotY: number } {
  const cos = Math.cos(fRotY);
  const sin = Math.sin(fRotY);
  const wx = fx + lx * cos + lz * sin;
  const wz = fz - lx * sin + lz * cos;
  return {
    pos: [wx, fy + ly, wz],
    rotY: fRotY + lRotY
  };
}

export function buildStoreLayoutData(catalog: ProductDTO[], shop: ShopData): StoreLayoutResult {
  const collision = new CollisionWorld();
  const { room, entrance: e } = shop;
  collision.setRoomBounds(-7.5, 7.5, room.z0, 14.9);

  // walls; the left one steps back behind z = room.step
  const len = room.z1 - room.z0;
  collision.addBox(room.wallR + 1.5, 0, 3, len, 0);
  collision.addBox(room.wallL - 1, 0, 2, len, 0);
  collision.addBox(room.frontL - 1, (room.step + room.z1) / 2, 2, room.z1 - room.step, 0);
  // glass front on both sides of the door
  const door0 = e.x - e.half;
  const door1 = e.x + e.half;
  collision.addBox((door0 - 8) / 2, e.z, door0 + 8, 0.14, 0);
  collision.addBox((door1 + 8) / 2, e.z, 8 - door1, 0.14, 0);
  const gate = collision.addGate(door0, door1, e.z - 0.06, e.z + 0.06);
  // railings of the steps and the bin
  for (const x of [e.x0 + 0.06, e.x1 - 0.06]) collision.addBox(x, 9.4, 0.08, 1.64, 0);
  collision.addBox(2.68, 8.87, 0.42, 0.36, 0);

  for (const c of shop.counters) collision.addBox(c.x, c.z, c.width, c.length, 0.06);
  for (const c of shop.freezers) collision.addBox(c.x, c.z, c.width, c.length, 0.06);
  collision.addBox(-2.45, 4.9, 1.05, 3.6, 0.12); // Entrance-Left Double Kassa
  collision.addBox(-4.75, 4.9, 0.75, 5.45, 0.08); // Left-Front Dry Polka behind Kassa

  const groundAt = (x: number, z: number): number => {
    if (z < e.z) return 0;
    if (x < e.x0 || x > e.x1 || z > e.edge + e.step) return e.ground;
    return z < e.edge ? 0 : e.ground / 2;
  };

  const items: ItemPlacement[] = [];
  const priceTags: PriceTagPlacement[] = [];
  const shelfTags: PriceTagPlacement[] = [];
  let uidCounter = 1;
  let tagCounter = 1;

  const byCat = (cat: ProductCategory) => catalog.filter((p) => p.category === cat);

  const pushItem = (
    product: ProductDTO,
    zone: ProductCategory,
    fx: number,
    fz: number,
    fRotY: number,
    lx: number,
    ly: number,
    lz: number,
    lRotY = 0,
    scale = 1.0
  ) => {
    const w = toWorld(fx, 0, fz, fRotY, lx, ly, lz, lRotY);
    items.push({
      uid: `item-${uidCounter++}`,
      product,
      shape: product.visual.shape,
      zone,
      position: w.pos,
      rotation: [0, w.rotY, 0],
      scale: (product.visual.scale ?? 1) * scale,
      tintHex: product.visual.primaryColor
    });
  };

  const pushPriceTag = (
    product: ProductDTO,
    fx: number,
    fz: number,
    fRotY: number,
    lx: number,
    ly: number,
    lz: number,
    lRotY = 0
  ) => {
    const w = toWorld(fx, 0, fz, fRotY, lx, ly, lz, lRotY);
    priceTags.push({
      id: `tag-${tagCounter++}`,
      product,
      position: w.pos,
      rotationY: w.rotY
    });
  };

  const pushPyramid = (
    product: ProductDTO,
    zone: ProductCategory,
    fx: number,
    fz: number,
    fRotY: number,
    centerX: number,
    baseY: number,
    baseZ: number,
    rows: number,
    stepX: number,
    stepY: number,
    lRotY = 0,
    scale = 1.0
  ) => {
    for (let r = 0; r < rows; r++) {
      const count = rows - r;
      const startX = centerX - ((count - 1) * stepX) / 2;
      for (let i = 0; i < count; i++) {
        pushItem(
          product,
          zone,
          fx,
          fz,
          fRotY,
          startX + i * stepX,
          baseY + r * stepY,
          baseZ,
          lRotY,
          scale
        );
      }
    }
  };

  // =========================================================================
  // 1. FRIDGES, COUNTERS AND FREEZERS — every piece, its pose and light come from blender/build_shop.py
  // =========================================================================
  {
    const byModel = new Map(catalog.filter((p) => p.visual.model).map((p) => [p.visual.model, p]));
    const soldAs = new Map<string, ProductDTO>();
    for (const { key, of, pieces, reach, fixed } of shop.products) {
      const product = byModel.get(of);
      if (!product) continue;
      soldAs.set(key, product);
      for (const r of pieces) {
        items.push({
          uid: `item-${uidCounter++}`,
          product,
          shape: product.visual.shape,
          zone: product.category,
          position: [r[0], r[1], r[2]],
          rotation: [0, 0, 0],
          scale: 1,
          tintHex: product.visual.primaryColor,
          model: key,
          quaternion: [r[3], r[4], r[5], r[6]],
          light: [r[7], r[8], r[9], r[10]],
          reach,
          fixed
        });
      }
    }
    for (const t of shop.tags) {
      const product = soldAs.get(t.key);
      if (product) {
        shelfTags.push({ id: `tag-${tagCounter++}`, product, position: t.pos, rotationY: (t.face * Math.PI) / 2 });
      }
    }
  }

  // =========================================================================
  // 2. LEFT-FRONT DRY POLKA BEHIND KASSA — (-4.75, 4.9), rotY = +PI/2
  // =========================================================================
  {
    const fx = -4.75;
    const fz = 4.9;
    const fRot = Math.PI / 2;
    const prods = byCat('polka');
    prods.forEach((prod, idx) => {
      const colX = -2.1 + idx * 0.84;
      pushPriceTag(prod, fx, fz, fRot, colX, 1.05, 0.3, 0);

      if (prod.visual.shape === 'tushonka') {
        pushPyramid(prod, 'polka', fx, fz, fRot, colX, 1.08, 0.05, 3, 0.12, 0.125, 0, 0.96);
        pushPyramid(prod, 'polka', fx, fz, fRot, colX, 1.56, 0.05, 3, 0.12, 0.125, 0, 0.96);
      } else if (prod.visual.shape === 'patir') {
        pushPyramid(prod, 'polka', fx, fz, fRot, colX, 1.08, 0.06, 3, 0.22, 0.048, 0, 0.98);
      } else {
        for (const sy of [0.6, 1.08, 1.56]) {
          for (const ox of [-0.22, 0, 0.22]) {
            pushItem(prod, 'polka', fx, fz, fRot, colX + ox, sy, 0.05, 0, 0.96);
          }
        }
      }
    });
  }

  const zones: ZoneBoundsInfo[] = [
    { zone: 'polka', center: [-4.75, 1.2, 4.9], cullDistance: 16.5 }
  ];

  return { collision, gate, groundAt, items, priceTags, shelfTags, zones };
}
