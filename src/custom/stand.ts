import * as THREE from 'three';
import type { ItemPlacement, PriceTagPlacement } from '../r3f/StoreLayoutData';
import type { CustomProduct } from './customProducts';

/** The stand "Yangi mahsulotlar" in the aisle, facing the entrance. Only there when it has something on it. */
export const STAND = {
  x: 0.45,
  z: 1.75,
  width: 1.44,
  depth: 0.5,
  /** Top of every shelf */
  shelves: [0.2, 0.57, 0.94],
  columns: 6,
  thickness: 0.03
};
const CELL_W = STAND.width / STAND.columns;
const CELL_H = 0.34;
const ROW_D = 0.21;
/** Light on the pieces (up, front, side, down); minus in the second: lit from both sides */
const LIGHT: ItemPlacement['light'] = [1.05, -0.6, 0.85, 0.12];

export interface StandContent {
  items: ItemPlacement[];
  tags: PriceTagPlacement[];
}

/** Makes a product small enough for its place, if it is too big. Moves its lowest point to 0. */
function fit(geometry: THREE.BufferGeometry): THREE.Vector3 {
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  const k = Math.min(1, (CELL_W * 0.9) / size.x, CELL_H / size.y, (ROW_D * 0.95) / size.z);
  geometry.scale(k, k, k);
  geometry.computeBoundingBox();
  geometry.translate(0, -geometry.boundingBox!.min.y, 0);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return size.multiplyScalar(k);
}

/** Middle shelf first: that is where people look. */
export function fillStand(list: CustomProduct[]): StandContent {
  const items: ItemPlacement[] = [];
  const tags: PriceTagPlacement[] = [];
  const places = [1, 2, 0].flatMap((shelf) => Array.from({ length: STAND.columns }, (_, column) => ({ shelf, column })));
  const shown = list.slice(0, places.length);
  // with only a few products each one gets two or three places next to each other
  const each = Math.max(1, Math.min(3, Math.floor(places.length / Math.max(1, shown.length))));
  shown.forEach((c, n) => {
    fit(c.geometry);
    for (let k = 0; k < each; k++) {
      const { shelf, column } = places[n * each + k];
      const x = STAND.x + (column + 0.5) * CELL_W - STAND.width / 2;
      const y = STAND.shelves[shelf];
      for (const row of [0, 1]) {
        items.push({
          uid: `custom-${c.model}-${k}-${row}`,
          model: c.model,
          product: c.product,
          position: [x, y + 0.001, STAND.z + STAND.depth / 2 - 0.02 - ROW_D * (row + 0.5)],
          quaternion: [0, 0, 0, 1],
          light: LIGHT,
          reach: 0.02
        });
      }
      if (k === Math.floor((each - 1) / 2)) {
        tags.push({
          id: `tag-${c.model}`,
          product: c.product,
          position: [x, y - STAND.thickness / 2 - 0.018, STAND.z + STAND.depth / 2 + 0.004],
          rotationY: 0
        });
      }
    }
  });
  return { items, tags };
}
