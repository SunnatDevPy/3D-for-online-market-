import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MockPosProvider } from '../../src/integrations/mockPosProvider';
import { buildStoreLayoutData, CHECKOUT_ZONE_CENTER, START, topPiece } from '../../src/r3f/StoreLayoutData';
import type { ShopData } from '../../src/scene/assets';

const shop = JSON.parse(fs.readFileSync('public/assets/shop.json', 'utf8')) as ShopData;
const catalog = await new MockPosProvider().getCatalog();
const layout = buildStoreLayoutData(catalog, shop);
const pieces = layout.items.filter((i) => i.model);

describe('catalogue', () => {
  it('has unique ids, article numbers and PLU codes', () => {
    for (const key of ['id', 'sku', 'plu'] as const) {
      const all = catalog.map((p) => p[key]);
      expect(all.filter((v, i) => all.indexOf(v) !== i), key).toEqual([]);
    }
  });

  it('has a price and stock for everything', () => {
    expect(catalog.filter((p) => !(p.price > 0 && p.stock >= 1)).map((p) => p.name)).toEqual([]);
  });
});

describe('departments', () => {
  it('sells every model that Blender put in the shop', () => {
    const models = new Set(catalog.map((p) => p.visual.model));
    expect(shop.products.filter((p) => !models.has(p.of)).map((p) => p.key)).toEqual([]);
    const placed = new Set(shop.products.map((p) => p.of));
    expect([...models].filter((m) => m && !placed.has(m))).toEqual([]);
  });

  it('has a price tag for every model, facing the shopper', () => {
    const tagged = new Set(shop.tags.map((t) => t.key));
    expect(shop.products.filter((p) => !tagged.has(p.key)).map((p) => p.key)).toEqual([]);
    expect(layout.shelfTags).toHaveLength(shop.tags.length);
  });

  it('keeps every piece inside a fridge, counter or freezer', () => {
    const boxes = [
      ...shop.fridges.map((f) => ({ ...f, half: 0.5, y0: shop.door.y0, y1: shop.door.y1 })),
      ...shop.counters.map((c) => ({ ...c, half: c.width / 2, y0: 0.75, y1: 1.3 })),
      ...shop.freezers.map((c) => ({ ...c, half: c.width / 2, y0: 0.38, y1: c.height }))
    ];
    const lost = pieces.filter(
      ({ position: [x, y, z] }) =>
        !boxes.some((b) => Math.abs(x - b.x) < b.half && Math.abs(z - b.z) < b.length / 2 && y > b.y0 && y < b.y1)
    );
    expect(lost.map((i) => i.model)).toEqual([]);
  });

  it.each(['ball_kurka', 'm_minsk32', 't_viola4', 'ch_svalya', 'fz_moljaz', 'cut_lamber', 'g_bonfile'])(
    'always takes %s from the top: no piece is ever left without support',
    (model) => {
      const taken = new Set<string>();
      const pile = layout.items.filter((i) => i.model === model);
      expect(pile.length).toBeGreaterThan(3);
      for (let n = 0; n < pile.length; n++) {
        const lowest = pile.filter((i) => !taken.has(i.uid)).sort((a, b) => a.position[1] - b.position[1])[0];
        const got = topPiece(layout.items, lowest, taken);
        expect(taken.has(got.uid)).toBe(false);
        taken.add(got.uid);
        const [x, y, z] = got.position;
        const hanging = pile.filter(
          (i) =>
            !taken.has(i.uid) &&
            i.position[1] - y > 0.01 &&
            i.position[1] - y < 0.2 &&
            Math.hypot(i.position[0] - x, i.position[2] - z) < Math.min(0.08, got.reach!)
        );
        expect(hanging).toEqual([]);
      }
    }
  );

  it('leaves a hanging carcass in place', () => {
    const whole = layout.items.filter((i) => i.fixed);
    expect(new Set(whole.map((i) => i.model))).toEqual(new Set(['h_qoy', 'h_son', 'h_qol']));
    expect(topPiece(layout.items, whole[0], new Set())).toBe(whole[0]);
  });
});

describe('walking', () => {
  const { collision, gate, groundAt } = layout;

  it('keeps the shopper out of the walls and fixtures', () => {
    for (let z = -8; z <= 8; z += 0.5) {
      const left = z > shop.room.step ? shop.room.frontL : shop.room.wallL;
      for (const way of [-1, 1]) {
        let at = { x: 1.6, z };
        for (let i = 0; i < 200; i++) {
          at = collision.resolve(at.x + way * 0.1, at.z, 0.36);
          expect(at.x).toBeLessThanOrEqual(shop.room.wallR - 0.35);
          expect(at.x).toBeGreaterThanOrEqual((at.z > shop.room.step + 0.3 ? left : shop.room.wallL) + 0.35);
        }
      }
    }
    for (const f of [...shop.counters, ...shop.freezers]) {
      const p = collision.resolve(f.x + 0.1, f.z, 0.36);
      expect(Math.abs(p.x - f.x)).toBeGreaterThan(f.width / 2 + 0.3);
    }
  });

  it('lets the shopper in only through an open door', () => {
    const { x, z } = shop.entrance;
    gate.open = false;
    expect(collision.resolve(x, z + 0.2, 0.36).z).toBeGreaterThan(z + 0.35);
    gate.open = true;
    expect(collision.resolve(x, z, 0.36).z).toBeCloseTo(z);
    gate.open = false;
  });

  it('climbs from the pavement over two steps to the shop floor', () => {
    const { x, z, ground, edge, step } = shop.entrance;
    expect([START[1], edge + step / 2, edge - 0.1, z - 1].map((d) => groundAt(x, d))).toEqual([ground, ground / 2, 0, 0]);
  });

  it('finds the way to the till from the street and from behind the counters', () => {
    const goal = { x: CHECKOUT_ZONE_CENTER.x, z: CHECKOUT_ZONE_CENTER.z };
    for (const from of [{ x: START[0], z: START[1] }, { x: -5.1, z: -7 }, { x: 2.5, z: -7 }]) {
      const path = collision.findPath(from, goal);
      expect(path.at(-1)).toEqual(goal);
      gate.open = true;
      let at = from;
      for (const next of path) {
        for (let i = 1; i <= 40; i++) {
          const x = at.x + ((next.x - at.x) * i) / 40;
          const z = at.z + ((next.z - at.z) * i) / 40;
          const free = collision.resolve(x, z, 0.36);
          expect(Math.hypot(free.x - x, free.z - z)).toBeLessThan(0.05);
        }
        at = next;
      }
      gate.open = false;
    }
  });
});
