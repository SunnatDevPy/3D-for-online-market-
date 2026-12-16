import { insideShop, type Spot, type Stop } from './city';
import type { CollisionWorld } from './CollisionWorld';

const HALL = { minX: -6.2, maxX: 4.5, minZ: -8.6, maxZ: 8.2 };
/** Before the till, looking at the cashier */
const TILL: Stop = { x: -1.35, z: 5.1, wait: 6, yaw: -Math.PI / 2 };
const ROOM = 0.36;

/** Way of a customer through the hall: from the door to two shelves, to the till and back to the door. Empty when there is none. */
export function customerTour(
  world: CollisionWorld,
  goods: ReadonlyArray<{ position: [number, number, number] }>,
  door: Spot,
  random: () => number
): Stop[] {
  const start: Spot = { x: door.x, z: door.z - 0.9 };
  const stops: Stop[] = [];
  for (let tries = 0; tries < 30 && stops.length < 2; tries++) {
    const [x, , z] = goods[Math.floor(random() * goods.length)].position;
    for (const reach of [0.6, 0.85, 1.1]) {
      const at = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([a, b]) => ({ x: x + a * reach, z: z + b * reach, yaw: Math.atan2(-a, -b), wait: 5 + 5 * random() }))
        .find((p) => insideShop(p) && p.z < door.z - 1 && world.free(p.x, p.z, ROOM + 0.02));
      if (at) {
        stops.push(at);
        break;
      }
    }
  }
  if (world.free(TILL.x, TILL.z, ROOM)) stops.push(TILL);
  const way: Stop[] = [start];
  let here = start;
  for (const stop of [...stops, start]) {
    const path = world.findPath(here, stop, ROOM, HALL);
    if (!path.length) return [];
    way.push(...path.slice(0, -1), { ...path[path.length - 1], ...stop });
    here = stop;
  }
  return way;
}
